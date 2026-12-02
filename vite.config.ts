import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/naka-180.png'],
      manifest: {
        id: '/',
        name: 'NAKA · Naka na ba?',
        short_name: 'NAKA',
        description: 'Track household bills, supplies, and recurring responsibilities.',
        lang: 'en-PH',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#244c3a',
        background_color: '#f8f5ed',
        icons: [
          { src: 'icons/naka-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/naka-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        navigateFallback: 'index.html',
        importScripts: ['notification-actions.js'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
