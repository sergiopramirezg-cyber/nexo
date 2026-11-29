// Genera los íconos de la app (favicon, pantalla de inicio del celular) a partir del logo.
// Uso: npm run iconos
import sharp from 'sharp'
import { writeFile, mkdir } from 'node:fs/promises'

const logo = (x = 0, y = 0, escala = 1) => `
  <g transform="translate(${x} ${y}) scale(${escala})">
    <line x1="18" y1="46" x2="46" y2="18" stroke="url(#g)" stroke-width="7" stroke-linecap="round"/>
    <circle cx="18" cy="46" r="10" fill="#FF6B5B"/>
    <circle cx="46" cy="18" r="10" fill="#14B8A6"/>
  </g>`

const defs = `<defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0" gradientUnits="objectBoundingBox">
  <stop offset="0" stop-color="#FF6B5B"/><stop offset="1" stop-color="#14B8A6"/></linearGradient></defs>`

// Favicon: logo sin fondo
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}${logo()}</svg>`

// Ícono con fondo grafito; `margen` = fracción libre alrededor del logo
const icono = (redondeado, margen) => {
  const lado = 64 * (1 - 2 * margen)
  const escala = lado / 64
  const desp = 64 * margen
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}
    <rect width="64" height="64" rx="${redondeado ? 14 : 0}" fill="#1C1D24"/>
    ${logo(desp, desp, escala)}</svg>`
}

await mkdir('public', { recursive: true })
await writeFile('public/favicon.svg', favicon)

const generar = (svg, tam, archivo) =>
  sharp(Buffer.from(svg), { density: 1200 }).resize(tam, tam).png().toFile(`public/${archivo}`)

await generar(icono(false, 0.16), 180, 'apple-touch-icon.png')
await generar(icono(true, 0.14), 192, 'icono-192.png')
await generar(icono(true, 0.14), 512, 'icono-512.png')
await generar(icono(false, 0.24), 512, 'icono-maskable-512.png')
console.log('Íconos generados en public/')
