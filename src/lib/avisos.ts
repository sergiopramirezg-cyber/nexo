import { create } from 'zustand'

export interface Aviso {
  id: number
  texto: string
  tipo: 'ok' | 'error' | 'info'
  accion?: { texto: string; hacer: () => void }
}

interface EstadoAvisos {
  avisos: Aviso[]
  mostrar: (texto: string, tipo?: Aviso['tipo'], accion?: Aviso['accion']) => void
  cerrar: (id: number) => void
}

let siguiente = 1

export const useAvisos = create<EstadoAvisos>((set, get) => ({
  avisos: [],
  mostrar: (texto, tipo = 'ok', accion) => {
    const id = siguiente++
    set({ avisos: [...get().avisos.slice(-2), { id, texto, tipo, accion }] })
    setTimeout(() => get().cerrar(id), accion ? 6000 : 3500)
  },
  cerrar: (id) => set({ avisos: get().avisos.filter((a) => a.id !== id) }),
}))

export const avisar = (texto: string, tipo?: Aviso['tipo'], accion?: Aviso['accion']) =>
  useAvisos.getState().mostrar(texto, tipo, accion)

/** Traduce errores técnicos a un mensaje claro en español */
export function mensajeError(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number } | null
  const msg = err?.message ?? String(e)
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'
  if (err?.code === '42501' || /row-level security|permission denied/i.test(msg))
    return 'No tienes permiso para hacer esto.'
  if (err?.code === '23505') return 'Eso ya existe.'
  if (/JWT|token/i.test(msg)) return 'Tu sesión expiró. Vuelve a ingresar.'
  return msg
}
