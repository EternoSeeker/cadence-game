import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so dist/ works from any static host path (itch.io, GitHub Pages subpath).
  base: './',
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/{sim,audio}/**/*.test.ts'],
    environment: 'node',
  },
});
