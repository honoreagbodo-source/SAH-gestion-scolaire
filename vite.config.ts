import { resolve } from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://zvrhylsllyeuoxgzvpoo.supabase.co';
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp2cmh5bHNsbHlldW94Z3p2cG9vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzNjA2ODcsImV4cCI6MjEwMzkzNjY4N30._hwYKSKgGVB8xKhpRsh-JF6TDR7TSmV6nWBUodPlfsY';

  return {
    define: {
      'window.ENV_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'window.ENV_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnonKey),
    },
    plugins: [
      {
        name: 'inject-supabase-env',
        transformIndexHtml(html) {
          const envScript = `\n    <script id="sah-env-vars">\n      window.ENV_SUPABASE_URL = ${JSON.stringify(supabaseUrl)};\n      window.ENV_SUPABASE_ANON_KEY = ${JSON.stringify(supabaseAnonKey)};\n    </script>`;
          if (html.includes('</head>')) {
            return html.replace('</head>', `${envScript}\n</head>`);
          }
          return html;
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'SAH - Gestion Scolaire',
          short_name: 'SAH École',
          description: 'Maternelle, Primaire, Collège, Lycées généraux et techniques, Établissements professionnels et Centres de formation — notes, classements, bulletins, attestations et certificats PDF.',
          lang: 'fr',
          theme_color: '#0A192F',
          background_color: '#FAF8F4',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{css,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/aistudio/**'],
          navigateFallback: null,
          ignoreURLParametersMatching: [/.*/],
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' ||
                url.pathname.endsWith('.html') ||
                url.pathname === '/',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sah-pages-html',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/js/') || url.pathname.endsWith('.js'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sah-scripts-js',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/[a-z0-9-]+\.supabase\.co\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|cdn\.tailwindcss\.com)\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'cdn-assets-cache',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          admin: resolve(__dirname, 'admin.html'),
          bulletin: resolve(__dirname, 'bulletin.html'),
          connexion: resolve(__dirname, 'connexion.html'),
          eleves: resolve(__dirname, 'eleves.html'),
          inscriptionEleve: resolve(__dirname, 'inscription-eleve.html'),
          inscription: resolve(__dirname, 'inscription.html'),
          login: resolve(__dirname, 'login.html'),
          notes: resolve(__dirname, 'notes.html'),
          rapport: resolve(__dirname, 'rapport.html'),
          resultats: resolve(__dirname, 'resultats.html'),
          bulletins: resolve(__dirname, 'bulletins.html'),
          imprimer: resolve(__dirname, 'imprimer.html'),
          renseignementsEcole: resolve(__dirname, 'renseignements-ecole.html'),
          etablissementPro: resolve(__dirname, 'etablissement-pro.html'),
        },
      },
    },
  };
});
