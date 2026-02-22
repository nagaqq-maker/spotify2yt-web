import { delLS, getLS, setLS } from './storage';

declare global {
  interface Window {
    google?: any;
  }
}

const LS_GOOGLE_TOKEN = 's2y_google_access_token';
const LS_GOOGLE_EXPIRES_AT = 's2y_google_expires_at';

export type YtAuthState = {
  ready: boolean;
  authed: boolean;
};

export function youtubeLogout() {
  delLS(LS_GOOGLE_TOKEN);
  delLS(LS_GOOGLE_EXPIRES_AT);
}

export function youtubeGetAccessToken(): string {
  const token = getLS(LS_GOOGLE_TOKEN);
  const expiresAt = Number(getLS(LS_GOOGLE_EXPIRES_AT) ?? '0');
  if (!token || Date.now() > expiresAt - 10_000) throw new Error('YouTube not authenticated');
  return token;
}

export function loadGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[data-gis="1"]')) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.dataset.gis = '1';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google Identity Services'));
    document.head.appendChild(s);
  });
}

export async function youtubeAuthPopup(googleClientId: string): Promise<void> {
  await loadGoogleIdentityScript();

  const tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: googleClientId,
    scope: [
      'https://www.googleapis.com/auth/youtube',
      'https://www.googleapis.com/auth/youtube.force-ssl'
    ].join(' '),
    prompt: 'consent',
    callback: (resp: any) => {
      if (resp?.error) throw new Error(resp.error);
      const token = resp?.access_token;
      const expiresIn = Number(resp?.expires_in ?? '3600');
      if (!token) throw new Error('No Google access_token');
      setLS(LS_GOOGLE_TOKEN, token);
      setLS(LS_GOOGLE_EXPIRES_AT, String(Date.now() + expiresIn * 1000));
    }
  });

  // Wrap callback-style API
  await new Promise<void>((resolve, reject) => {
    const orig = tokenClient.callback;
    tokenClient.callback = (resp: any) => {
      try {
        orig(resp);
        resolve();
      } catch (e) {
        reject(e);
      }
    };
    tokenClient.requestAccessToken();
  });
}

async function ytFetch(path: string, init?: RequestInit) {
  const token = youtubeGetAccessToken();
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new Error(`YouTube API error (${r.status}): ${text}`);
  }
  return r.json();
}

export async function ytCreatePlaylist(title: string, description?: string, privacyStatus: 'private' | 'unlisted' | 'public' = 'private') {
  const data = await ytFetch('playlists?part=snippet,status', {
    method: 'POST',
    body: JSON.stringify({
      snippet: { title, description },
      status: { privacyStatus }
    })
  });
  const id = data?.id;
  if (!id) throw new Error('Failed to create playlist');
  return id as string;
}

export async function ytSearchVideoId(query: string): Promise<string | null> {
  const data = await ytFetch(`search?part=snippet&type=video&maxResults=5&q=${encodeURIComponent(query)}&safeSearch=none`);
  const items: any[] = data?.items ?? [];
  for (const it of items) {
    const vid = it?.id?.videoId;
    if (vid) return vid;
  }
  return null;
}

export async function ytAddToPlaylist(playlistId: string, videoId: string) {
  await ytFetch('playlistItems?part=snippet', {
    method: 'POST',
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: { kind: 'youtube#video', videoId }
      }
    })
  });
}
