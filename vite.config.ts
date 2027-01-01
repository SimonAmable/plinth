import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  base: './', plugins: [react(), tailwind()], resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }, worker: { format: 'es' },
  server: { port: 5199, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/references/**', '**/out/**'] } },
  optimizeDeps: { exclude: ['manifold-3d', '@mediabunny/prores', '@mediabunny/aac-encoder'] },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, rollupOptions: { input: { main: 'index.html' } } },
})
