import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Clocktower Grimoire',
        short_name: 'Grimoire',
        description: 'Self-hosted Blood on the Clocktower Role Drawer and Storyteller Grimoire',
        theme_color: '#0E0D12',
        background_color: '#0E0D12',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (
            id.includes('/src/data/tb.ts') ||
            id.includes('/src/data/bmr.ts') ||
            id.includes('/src/data/snv.ts') ||
            id.includes('/src/data/carousel.ts') ||
            id.includes('/src/data/fabledLoric.ts') ||
            id.includes('/src/data/jinxes.ts') ||
            id.includes('/src/data/scripts.ts') ||
            id.includes('/src/data/nightOrder.ts')
          ) {
            return 'botc-catalog';
          }
        },
      },
    },
  },
});
