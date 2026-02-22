# spotify2yt-web

A small web app that copies a Spotify playlist into a YouTube playlist.

- Frontend-only (React + Vite)
- Hosting: **GitHub Pages**
- Auth:
  - **Spotify**: *Implicit Grant* (access token only, no refresh)
  - **YouTube**: Google Identity Services (OAuth access token)

## Why Spotify implicit?
Spotify’s PKCE token exchange is not CORS-friendly for pure static hosting. Implicit works in a static SPA, but tokens expire (reconnect when needed).

## 1) Create OAuth apps

### Spotify
Create an app: https://developer.spotify.com/dashboard
- Add redirect URI:
  - Local: `http://localhost:5173/`
  - GitHub Pages: `https://<USER>.github.io/<REPO>/`

Copy **Client ID**.

### Google / YouTube
Google Cloud Console: https://console.cloud.google.com/apis/credentials
- Enable **YouTube Data API v3**
- Create **OAuth Client ID** (Web application)
- Add Authorized JavaScript origins:
  - `http://localhost:5173`
  - `https://<USER>.github.io`
- Add Authorized redirect URIs (GIS token flow doesn’t strictly need redirect, but keep origins correct)

Copy **Client ID**.

## 2) Configure env

```bash
cp .env.example .env
```

Fill:
- `VITE_SPOTIFY_CLIENT_ID`
- `VITE_GOOGLE_CLIENT_ID`
- `VITE_BASE_PATH`
  - Local dev: `/`
  - GitHub Pages: `/<REPO>/`

## 3) Run locally

```bash
npm install
npm run dev
```

## 4) Deploy to GitHub Pages

This repo includes a GitHub Actions workflow that builds and deploys to Pages.

Steps:
1. Push this folder to a GitHub repo.
2. In GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**
3. Add repository secrets (Settings → Secrets and variables → Actions):
   - `VITE_SPOTIFY_CLIENT_ID`
   - `VITE_GOOGLE_CLIENT_ID`
   - `VITE_BASE_PATH` (example: `/spotify2yt-web/`)
4. Run the workflow.

After deploy, update OAuth redirect/origins in Spotify + Google with the final URL.

## Notes / Limitations
- Matching uses YouTube search `"artist - track"` and picks first result.
- YouTube quotas apply.
- Some tracks may not match (covers, lyric videos, etc.).
