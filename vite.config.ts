import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // loadEnv reads from .env files; in GitHub Actions we pass env vars directly,
  // so also fallback to process.env.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const base = env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/';
  return {
    plugins: [react()],
    base
  };
});
