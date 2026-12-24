import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    mode === 'production' && VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'inline',
      manifest: {
        name: 'Backspace spray wall', short_name: 'Backspace', description: 'Climbs on the Backspace spray wall.',
        start_url: './', scope: './', display: 'standalone', background_color: '#000000', theme_color: '#000000',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Without these a new version waits until every open tab is closed, which on a phone is never.
        skipWaiting: true,
        clientsClaim: true,
        // Climbers never need the hold finder, so it is left out of what every phone downloads.
        globPatterns: ['**/*.{html,js,css,svg,webp,woff2}', 'icon-192.png'],
        globIgnores: ['**/ort*', '**/worker*', 'models/**', 'google*.html'],
        navigateFallback: 'index.html',
        runtimeCaching: [{
          // A wall photo never changes once it is up.
          urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/public/walls/'),
          handler: 'CacheFirst',
          // Asked for openly, or a kept photo could be shown but not read into a backup or the hold finder.
          options: { cacheName: 'wall-photos', fetchOptions: { mode: 'cors', credentials: 'omit' }, expiration: { maxEntries: 40 }, cacheableResponse: { statuses: [200] } },
        }],
      },
    }),
  ],
  build: { rollupOptions: { input: ['index.html', 'privacy.html'] } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'onnxruntime-web'] },
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], env: { TZ: 'Asia/Kuala_Lumpur' } },
}));
