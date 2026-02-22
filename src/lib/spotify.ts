import { delLS, getLS, setLS } from './storage';

const LS_TOKEN = 's2y_spotify_token';
const LS_EXPIRES_AT = 's2y_spotify_expires_at';

export type SpotifyTrack = {
  name: string;
  artists: string[];
  durationMs?: number;
  isrc?: string;
};

export function spotifyIsAuthed() {
  const token = getLS(LS_TOKEN);
  const expiresAt = Number(getLS(LS_EXPIRES_AT) ?? '0');
  return Boolean(token) && Date.now() < expiresAt - 10_000;
}

export function spotifyLogout() {
  delLS(LS_TOKEN);
  delLS(LS_EXPIRES_AT);
}

export function spotifyGetAccessToken(): string {
  const token = getLS(LS_TOKEN);
  if (!token) throw new Error('Spotify not authenticated');
  return token;
}

export function spotifyStartImplicitAuth(spotifyClientId: string, redirectUri: string) {
  const scopes = [
    'playlist-read-private',
    'playlist-read-collaborative'
  ];

  const url = new URL('https://accounts.spotify.com/authorize');
  url.searchParams.set('client_id', spotifyClientId);
  url.searchParams.set('response_type', 'token');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', scopes.join(' '));
  url.searchParams.set('show_dialog', 'true');

  window.location.assign(url.toString());
}

export function spotifyHandleRedirectHash() {
  // Spotify implicit grant returns tokens in location.hash
  // #access_token=...&token_type=Bearer&expires_in=3600
  const hash = window.location.hash;
  if (!hash.startsWith('#')) return { handled: false };

  const params = new URLSearchParams(hash.slice(1));
  const token = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') ?? '0');

  if (!token || !expiresIn) return { handled: false };

  setLS(LS_TOKEN, token);
  setLS(LS_EXPIRES_AT, String(Date.now() + expiresIn * 1000));

  // cleanup URL
  window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  return { handled: true };
}

export async function fetchSpotifyPlaylistTracks(playlistIdOrUrl: string): Promise<SpotifyTrack[]> {
  const playlistId = extractSpotifyPlaylistId(playlistIdOrUrl);
  const token = spotifyGetAccessToken();

  const tracks: SpotifyTrack[] = [];
  let nextUrl: string | null = `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`;

  while (nextUrl) {
    const r = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      throw new Error(`Spotify API error (${r.status}): ${text}`);
    }
    const data: any = await r.json();
    for (const item of data.items ?? []) {
      const t: any = item.track;
      if (!t || t.type !== 'track') continue;
      tracks.push({
        name: t.name,
        artists: (t.artists ?? []).map((a: any) => a.name).filter(Boolean),
        durationMs: t.duration_ms,
        isrc: t.external_ids?.isrc
      });
    }
    nextUrl = data.next;
  }

  return tracks;
}

function extractSpotifyPlaylistId(input: string): string {
  // Accept: https://open.spotify.com/playlist/<id>?...
  // Accept: spotify:playlist:<id>
  // Accept raw <id>
  try {
    if (input.startsWith('spotify:playlist:')) return input.split(':').pop()!;
    if (input.includes('open.spotify.com/playlist/')) {
      const u = new URL(input);
      const parts = u.pathname.split('/').filter(Boolean);
      const idx = parts.indexOf('playlist');
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
    }
  } catch {
    // ignore
  }
  return input.trim();
}
