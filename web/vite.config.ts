import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // usa a porta do ambiente quando definida (permite mais de um dev server ao mesmo tempo)
  server: { port: process.env.PORT ? Number(process.env.PORT) : 5173 },
})
