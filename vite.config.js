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
  transformIndexHtml: html => html.replace("script-src 'self' 'wasm-unsafe-eval'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'"),
}
// The FSRS optimizer is WASM that uses a shared memory buffer, and browsers only allow
// that in a cross-origin isolated page. The desktop app gets these headers from
// src-tauri/tauri.conf.json; the dev server needs its own copy.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  base: './',
  plugins: [devCsp, react(), tailwind()],
  // `tauri dev` runs this server and expects it on the configured devUrl, and the Rust build
  // output must stay out of the watcher: watching it locks `target/**` artifacts (EBUSY) and
  // takes the dev server down with it.
  server: { port: 5173, strictPort: true, headers: isolationHeaders, watch: { ignored: ['**/src-tauri/**'] } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
