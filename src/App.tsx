import { useEffect, useMemo, useState } from 'react';
import './app.css';
import {
  fetchSpotifyPlaylistTracks,
  spotifyHandleRedirectHash,
  spotifyIsAuthed,
  spotifyLogout,
  spotifyStartImplicitAuth
} from './lib/spotify';
import {
  loadGoogleIdentityScript,
  youtubeAuthPopup,
  youtubeLogout,
  ytAddToPlaylist,
  ytCreatePlaylist,
  ytSearchVideoId
} from './lib/youtube';

const BASE_PATH = import.meta.env.VITE_BASE_PATH ?? '/';

function joinBase(path: string) {
  const base = BASE_PATH.endsWith('/') ? BASE_PATH : `${BASE_PATH}/`;
  return new URL(path.replace(/^\//, ''), window.location.origin + base).toString();
}

export default function App() {
  const spotifyClientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined;
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  const spotifyRedirectUri = useMemo(() => joinBase(''), []);

  const [spotifyAuthed, setSpotifyAuthed] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('Copied from Spotify');
  const [privacy, setPrivacy] = useState<'private' | 'unlisted' | 'public'>('unlisted');
  const [dryRun, setDryRun] = useState(true);
  const [concurrency, setConcurrency] = useState(3);

  useEffect(() => {
    // Handle Spotify implicit redirect on load
    spotifyHandleRedirectHash();
    setSpotifyAuthed(spotifyIsAuthed());
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    loadGoogleIdentityScript()
      .then(() => setGoogleReady(true))
      .catch((e) => setStatus(String(e)));
  }, [googleClientId]);

  async function onSpotifyLogin() {
    if (!spotifyClientId) {
      setStatus('Missing VITE_SPOTIFY_CLIENT_ID');
      return;
    }
    spotifyStartImplicitAuth(spotifyClientId, spotifyRedirectUri);
  }

  async function onGoogleLogin() {
    if (!googleClientId) {
      setStatus('Missing VITE_GOOGLE_CLIENT_ID');
      return;
    }
    setStatus('Opening Google consent…');
    await youtubeAuthPopup(googleClientId);
    setStatus('Google authenticated.');
  }

  async function onCopy() {
    setStatus('Fetching Spotify playlist…');
    const tracks = await fetchSpotifyPlaylistTracks(playlistUrl);
    setStatus(`Fetched ${tracks.length} tracks. Creating YouTube playlist…`);

    const ytPlaylistId = await ytCreatePlaylist(
      ytTitle,
      `Source Spotify playlist: ${playlistUrl}`,
      privacy
    );

    setStatus(`YouTube playlist created: ${ytPlaylistId}. Matching tracks…`);

    let matched = 0;
    let missing = 0;
    let added = 0;

    const workers: Promise<void>[] = [];
    let idx = 0;

    const runOne = async () => {
      while (true) {
        const i = idx++;
        const t = tracks[i];
        if (!t) return;

        const query = `${t.artists?.[0] ?? ''} - ${t.name}`.trim();
        const videoId = await ytSearchVideoId(query);
        if (!videoId) {
          missing++;
          setStatus(`MISS (${i + 1}/${tracks.length}): ${query}`);
          continue;
        }
        matched++;
        if (!dryRun) {
          await ytAddToPlaylist(ytPlaylistId, videoId);
          added++;
          setStatus(`ADD (${i + 1}/${tracks.length}): ${query}`);
        } else {
          setStatus(`DRY (${i + 1}/${tracks.length}): ${query} -> ${videoId}`);
        }
      }
    };

    for (let c = 0; c < Math.max(1, concurrency); c++) workers.push(runOne());
    await Promise.all(workers);

    setStatus(`Done. total=${tracks.length} matched=${matched} missing=${missing} added=${added} | playlistId=${ytPlaylistId}`);
  }

  return (
    <div className="page">
      <div className="card">
        <header className="header">
          <div>
            <h1>Spotify → YouTube</h1>
            <p className="sub">Copy a Spotify playlist into a YouTube playlist.</p>
          </div>
        </header>

        <section className="section">
          <h2>1) Connect</h2>
          <div className="row">
            <button className="btn" onClick={onSpotifyLogin} disabled={!spotifyClientId}>
              {spotifyAuthed ? 'Spotify connected' : 'Connect Spotify'}
            </button>
            <button className="btn" onClick={() => { spotifyLogout(); setSpotifyAuthed(false); }}>
              Disconnect Spotify
            </button>
          </div>
          <div className="row">
            <button className="btn" onClick={onGoogleLogin} disabled={!googleClientId || !googleReady}>
              Connect YouTube
            </button>
            <button className="btn" onClick={() => { youtubeLogout(); }}>
              Disconnect YouTube
            </button>
          </div>
          <p className="hint">Redirect URI (Spotify): <code>{spotifyRedirectUri}</code></p>
        </section>

        <section className="section">
          <h2>2) Copy</h2>
          <label className="label">Spotify Playlist URL or ID</label>
          <input className="input" value={playlistUrl} onChange={(e) => setPlaylistUrl(e.target.value)} placeholder="https://open.spotify.com/playlist/..." />

          <div className="grid">
            <div>
              <label className="label">YouTube playlist title</label>
              <input className="input" value={ytTitle} onChange={(e) => setYtTitle(e.target.value)} />
            </div>
            <div>
              <label className="label">Privacy</label>
              <select className="input" value={privacy} onChange={(e) => setPrivacy(e.target.value as any)}>
                <option value="private">private</option>
                <option value="unlisted">unlisted</option>
                <option value="public">public</option>
              </select>
            </div>
          </div>

          <div className="grid">
            <div>
              <label className="label">Concurrency</label>
              <input className="input" type="number" min={1} max={8} value={concurrency} onChange={(e) => setConcurrency(Number(e.target.value))} />
            </div>
            <div className="toggle">
              <input id="dry" type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
              <label htmlFor="dry">Dry-run (don’t add videos)</label>
            </div>
          </div>

          <button
            className="btn primary"
            onClick={() => onCopy().catch((e) => setStatus(e?.message || String(e)))}
            disabled={!spotifyAuthed || !playlistUrl || !googleClientId}
          >
            Copy now
          </button>
        </section>

        <section className="section">
          <h2>Status</h2>
          <pre className="status">{status || '—'}</pre>
          <p className="hint">Note: Spotify auth is using the implicit flow (no refresh token). If it expires, reconnect.</p>
        </section>
      </div>
    </div>
  );
}
