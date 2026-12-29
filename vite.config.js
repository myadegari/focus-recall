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
  build: {
    // PDF.js is intentionally lazy-loaded and is the only chunk above 500 kB.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Keep long-lived libraries in stable chunks, separately from the app
        // code and the lazily loaded pages.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('framer-motion')) return 'vendor-motion'
          if (id.includes('radix-ui')) return 'vendor-radix'
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) return 'vendor-react'
          if (id.includes('@tauri-apps')) return 'vendor-tauri'
          if (id.includes('/clsx/') || id.includes('tailwind-merge') || id.includes('class-variance-authority')) return 'vendor-ui'
          return undefined
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
