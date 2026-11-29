export type Tema = 'claro' | 'oscuro' | 'auto'

const CLAVE = 'nexo-tema'
const medio = window.matchMedia('(prefers-color-scheme: dark)')

export function leerTema(): Tema {
  try {
    const t = localStorage.getItem(CLAVE)
    return t === 'claro' || t === 'oscuro' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

function aplicar(tema: Tema) {
  const oscuro = tema === 'oscuro' || (tema === 'auto' && medio.matches)
  document.documentElement.classList.toggle('dark', oscuro)
}

export function guardarTema(tema: Tema) {
  try {
    localStorage.setItem(CLAVE, tema)
  } catch {
    // sin almacenamiento: el tema dura solo esta visita
  }
  aplicar(tema)
}

// Si el tema es automático, sigue los cambios del sistema
medio.addEventListener('change', () => aplicar(leerTema()))
