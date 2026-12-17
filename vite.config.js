import { defineConfig } from 'vite';

// The site is served from https://<user>.github.io/tc439/ on GitHub Pages,
// so every asset path needs the /tc439/ prefix in production builds.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/tc439/' : '/',
  build: {
    chunkSizeWarningLimit: 2000,
  },
}));
