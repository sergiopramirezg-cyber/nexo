import { create } from 'zustand'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { mensajeError } from './avisos'
import type {
  Actividad, Comentario, Etiqueta, Idea, Interesado, LoVeo, Miembro, Notificacion, Oportunidad,
  Paso, Vinculo, VotoIdea, VotoOportunidad,
} from './types'

type Mapa<T> = Record<string, T>

export interface Colecciones {
  miembros: Mapa<Miembro>
  etiquetas: Mapa<Etiqueta>
  oportunidades: Mapa<Oportunidad>
  ideas: Mapa<Idea>
  vinculos: Mapa<Vinculo>
  votos_oportunidades: Mapa<VotoOportunidad>
  votos_ideas: Mapa<VotoIdea>
  lo_veo: Mapa<LoVeo>
  interesados: Mapa<Interesado>
  comentarios: Mapa<Comentario>
  pasos: Mapa<Paso>
  /** Solo las del miembro con sesión (la base de datos no entrega las de otros) */
  notificaciones: Mapa<Notificacion>
}

export type Tabla = keyof Colecciones

// Cómo se identifica cada fila de cada tabla en la memoria local
export const CLAVE: Record<Tabla, (fila: any) => string> = {
  miembros: (f) => f.id,
  etiquetas: (f) => f.id,
  oportunidades: (f) => f.id,
  ideas: (f) => f.id,
  vinculos: (f) => f.id,
  votos_oportunidades: (f) => `${f.oportunidad_id}:${f.miembro_id}`,
  votos_ideas: (f) => `${f.idea_id}:${f.miembro_id}`,
  lo_veo: (f) => `${f.oportunidad_id}:${f.miembro_id}`,
  interesados: (f) => `${f.idea_id}:${f.miembro_id}`,
  comentarios: (f) => f.id,
  pasos: (f) => f.id,
  notificaciones: (f) => String(f.id),
}

const TABLAS = Object.keys(CLAVE) as Tabla[]
const MAX_ACTIVIDAD = 300

const vacias = (): Colecciones => ({
  miembros: {}, etiquetas: {}, oportunidades: {}, ideas: {}, vinculos: {},
  votos_oportunidades: {}, votos_ideas: {}, lo_veo: {}, interesados: {},
  comentarios: {}, pasos: {}, notificaciones: {},
})

export interface EstadoDatos extends Colecciones {
  fase: 'cargando' | 'listo' | 'error' | 'sin-acceso'
  error: string | null
  userId: string | null
  yoId: string | null
  visitaAnterior: string | null
  actividad: Actividad[]
  iniciar: (userId: string) => Promise<void>
  recargar: () => Promise<void>
  detener: () => void
  aplicar: (tabla: string, evento: string, nueva: any, vieja: any) => void
  guardarLocal: (tabla: Tabla, fila: any) => void
  quitarLocal: (tabla: Tabla, clave: string) => void
}

async function traerTabla(tabla: string): Promise<any[]> {
  const filas: any[] = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select('*').range(desde, desde + 999)
    if (error) throw error
    filas.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return filas
}

async function traerColecciones(): Promise<Colecciones> {
  const resultados = await Promise.all(TABLAS.map(traerTabla))
  const col = vacias() as any
  TABLAS.forEach((t, i) => {
    const mapa: Mapa<unknown> = {}
    for (const fila of resultados[i]) mapa[CLAVE[t](fila)] = fila
    col[t] = mapa
  })
  return col as Colecciones
}

async function traerActividad(): Promise<Actividad[]> {
  const { data, error } = await supabase
    .from('actividad').select('*').order('creado_en', { ascending: false }).limit(MAX_ACTIVIDAD)
  if (error) throw error
  return (data ?? []) as Actividad[]
}

let canal: RealtimeChannel | null = null

function conectarTiempoReal() {
  if (canal) return
  let primeraVez = true
  let c = supabase.channel('nexo-cambios')
  for (const tabla of [...TABLAS, 'actividad']) {
    c = c.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, (p) =>
      useDatos.getState().aplicar(tabla, p.eventType, p.new, p.old),
    )
  }
  canal = c.subscribe((estado) => {
    if (estado === 'SUBSCRIBED') {
      // Si se reconecta después de un corte, recarga todo para no perder cambios
      if (!primeraVez) void useDatos.getState().recargar()
      primeraVez = false
    }
  })
}

export const useDatos = create<EstadoDatos>((set, get) => ({
  ...vacias(),
  fase: 'cargando',
  error: null,
  userId: null,
  yoId: null,
  visitaAnterior: null,
  actividad: [],

  iniciar: async (userId) => {
    set({ fase: 'cargando', error: null, userId })
    try {
      const colecciones = await traerColecciones()
      const yo = Object.values(colecciones.miembros).find((m) => m.user_id === userId && m.activo)
      if (!yo) {
        set({ fase: 'sin-acceso' })
        return
      }
      const [actividad, visita] = await Promise.all([traerActividad(), supabase.rpc('marcar_visita')])
      colecciones.miembros[yo.id] = { ...yo, ultima_visita: new Date().toISOString() }
      set({
        ...colecciones,
        actividad,
        yoId: yo.id,
        visitaAnterior: (visita.data as string | null) ?? null,
        fase: 'listo',
      })
      conectarTiempoReal()
    } catch (e) {
      set({ fase: 'error', error: mensajeError(e) })
    }
  },

  recargar: async () => {
    if (!get().userId) return
    try {
      const [colecciones, actividad] = await Promise.all([traerColecciones(), traerActividad()])
      set({ ...colecciones, actividad })
    } catch {
      // Silencioso: se reintentará en la próxima reconexión
    }
  },

  detener: () => {
    if (canal) void supabase.removeChannel(canal)
    canal = null
    set({ ...vacias(), actividad: [], fase: 'cargando', userId: null, yoId: null, visitaAnterior: null })
  },

  aplicar: (tabla, evento, nueva, vieja) => {
    if (tabla === 'actividad') {
      if (evento === 'INSERT') {
        set((s) => ({
          actividad: [nueva as Actividad, ...s.actividad.filter((a) => a.id !== nueva.id)].slice(0, MAX_ACTIVIDAD),
        }))
      }
      return
    }
    if (!(tabla in CLAVE)) return
    const t = tabla as Tabla
    if (evento === 'DELETE') get().quitarLocal(t, CLAVE[t](vieja))
    else get().guardarLocal(t, nueva)
  },

  guardarLocal: (tabla, fila) =>
    set((s) => ({ [tabla]: { ...(s[tabla] as Mapa<unknown>), [CLAVE[tabla](fila)]: fila } }) as Partial<EstadoDatos>),

  quitarLocal: (tabla, clave) =>
    set((s) => {
      const mapa = { ...(s[tabla] as Mapa<unknown>) }
      delete mapa[clave]
      return { [tabla]: mapa } as Partial<EstadoDatos>
    }),
}))

/** El miembro con sesión iniciada */
export const useYo = () => useDatos((s) => (s.yoId ? s.miembros[s.yoId] : undefined))
export const useEsAdmin = () => useDatos((s) => (s.yoId ? s.miembros[s.yoId]?.rol === 'admin' : false))
