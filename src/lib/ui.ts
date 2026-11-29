import { create } from 'zustand'
import type { TipoRegistro } from './types'

interface EstadoUI {
  /** null = cerrado; 'elegir' = el usuario elige el tipo */
  crear: TipoRegistro | 'elegir' | null
  buscar: boolean
  /** true mientras se edita una ficha (se oculta el botón "+" para no tapar "Guardar") */
  editando: boolean
  setEditando: (v: boolean) => void
  abrirCrear: (tipo?: TipoRegistro) => void
  cerrarCrear: () => void
  abrirBuscar: () => void
  cerrarBuscar: () => void
}

export const useUI = create<EstadoUI>((set) => ({
  crear: null,
  buscar: false,
  editando: false,
  setEditando: (v) => set({ editando: v }),
  abrirCrear: (tipo) => set({ crear: tipo ?? 'elegir' }),
  cerrarCrear: () => set({ crear: null }),
  abrirBuscar: () => set({ buscar: true }),
  cerrarBuscar: () => set({ buscar: false }),
}))
