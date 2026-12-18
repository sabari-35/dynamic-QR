import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const publicSbUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const publicSbAnon = (env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

  return {
    plugins: [react()],
    define: {
      __DQR_SB_URL__: JSON.stringify(publicSbUrl),
      __DQR_SB_ANON__: JSON.stringify(publicSbAnon)
    },
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:4100',
        '/r': 'http://localhost:4100'
      }
    },
    build: {
      outDir: 'dist',
      sourcemap: false
    }
  };
});
