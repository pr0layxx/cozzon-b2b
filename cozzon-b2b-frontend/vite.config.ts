import { defineConfig } from 'vite'
const proxy = {
  '/api': { target: process.env.COZZON_API_TARGET || 'http://127.0.0.1:3000' },
  '/health': { target: process.env.COZZON_API_TARGET || 'http://127.0.0.1:3000' },
}
const config = { host: '127.0.0.1', port: 5175, strictPort: true, proxy }
export default defineConfig({ server: { ...config, fs: { allow: ['.', '../cozzon-theme'] } }, preview: config })
