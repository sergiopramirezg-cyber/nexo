import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base relativa: la app funciona en cualquier ruta de GitHub Pages (usuario.github.io/repositorio/)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
