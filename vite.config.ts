import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.RAATSAATHI_UI_PORT || '5173'),
    strictPort: true,
    watch: {
      ignored: ['**/.local/**', '**/docs/**', '**/test-results/**', '**/playwright-report/**'],
    },
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.RAATSAATHI_API_PORT || '8000') },
  },
})
