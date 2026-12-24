import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Transpile for older mobile browsers so the app does not end up on a black screen.
  build: { target: ['es2019', 'chrome80', 'safari13', 'firefox78'] },
})
