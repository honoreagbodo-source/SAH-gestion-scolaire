import { resolve } from 'path';
import { defineConfig, loadEnv } from 'vite';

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
        },
      },
    },
  };
});
