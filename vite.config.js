import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Tests run through Vite's server-side pipeline, where the "node" export condition wins, so
// Firebase Auth would load its Node build. That build has no browser sign-in support and the
// compat layer can't start. Point tests at the browser builds the real app uses.
function firebaseAuthBrowserAliases() {
  const resolveFirst = (candidates) => {
    const found = candidates.find((file) => existsSync(file));
    return found && fileURLToPath(new URL(found, import.meta.url));
  };
  const authDir = resolveFirst([
    'node_modules/@firebase/auth/',
    'node_modules/firebase/node_modules/@firebase/auth/',
    'node_modules/@firebase/auth-compat/node_modules/@firebase/auth/',
  ]);
  const compatEntry = resolveFirst(['node_modules/@firebase/auth-compat/dist/index.esm.js']);
  if (!authDir || !compatEntry) return [];
  return [
    { find: /^@firebase\/auth-compat$/, replacement: compatEntry },
    { find: /^@firebase\/auth\/internal$/, replacement: `${authDir}dist/esm/internal.js` },
    { find: /^@firebase\/auth$/, replacement: `${authDir}dist/esm/index.js` },
  ];
}

// The app still reads Create React App style `process.env.REACT_APP_*` variables,
// so the same `.env` file keeps working after the move from react-scripts to Vite.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  const define = {
    'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
    'process.env.PUBLIC_URL': JSON.stringify(''),
  };
  for (const [key, value] of Object.entries(env)) {
    define[`process.env.${key}`] = JSON.stringify(value);
  }

  const testAliases = mode === 'test' ? firebaseAuthBrowserAliases() : [];

  return {
    plugins: [react()],
    define,
    build: {
      outDir: 'build',
    },
    server: {
      port: 3000,
    },
    test: {
      environment: 'happy-dom',
      globals: true,
      server: { deps: { inline: [/firebase/] } },
      alias: testAliases,
      // Placeholder Firebase settings so the app can boot under test without a real `.env`.
      env: {
        REACT_APP_FIREBASE_API_KEY: 'test-api-key',
        REACT_APP_FIREBASE_AUTH_DOMAIN: 'test.firebaseapp.com',
        REACT_APP_FIREBASE_PROJECT_ID: 'test-project',
      },
    },
  };
});
