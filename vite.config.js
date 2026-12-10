import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
// Vite's dev client and React refresh are inline scripts, which the production CSP in
// index.html forbids (the packaged app never ships them). Only the dev server's copy of that
// meta tag is relaxed, so the built app keeps `script-src 'self'`.
const devCsp = {
  name: 'dev-csp',
  apply: 'serve',
  transformIndexHtml: html => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
}

export default defineConfig({
  base: './',
  plugins: [devCsp, react(), tailwind()],
  // `tauri dev` runs this server and expects it on the configured devUrl, and the Rust build
  // output must stay out of the watcher: watching it locks `target/**` artifacts (EBUSY) and
  // takes the dev server down with it.
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
