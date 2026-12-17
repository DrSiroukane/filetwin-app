import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';

// Everything is bundled, so the installed app contains no node_modules folder.
const bundled = { externalizeDeps: false } as const;

/** Only in builds, because live reload needs inline scripts and a connection. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'",
      },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  main: { build: { ...bundled, rollupOptions: { external: ['electron'] } } },
  preload: {
    build: {
      ...bundled,
      // A sandboxed preload script can't be an ES module.
      rollupOptions: {
        external: ['electron'],
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: { plugins: [react(), contentSecurityPolicy] },
});
