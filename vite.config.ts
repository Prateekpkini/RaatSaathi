import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const uiPort = Number(process.env.RAATSAATHI_UI_PORT || '5173')

export default defineConfig({
  plugins: [react()],
  cacheDir: 'node_modules/.vite-raat-' + uiPort,
  server: {
    host: '127.0.0.1',
    port: uiPort,
    strictPort: true,
    watch: {
      ignored: ['**/.local/**', '**/docs/**', '**/test-results/**', '**/playwright-report/**'],
    },
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.RAATSAATHI_API_PORT || '8000') },
  },
})
