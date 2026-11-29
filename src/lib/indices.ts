import { useDatos } from './datos'
import type { Comentario, Idea, Oportunidad, Paso, Vinculo } from './types'

export interface Conteo {
  suma: number
  n: number
  mio: number | null
}

export interface Marcas {
  n: number
  yo: boolean
  quienes: string[]
}

export interface Indices {
  votosOportunidad: Map<string, Conteo>
  votosIdea: Map<string, Conteo>
  /** "Yo también lo veo", por oportunidad */
  loVeo: Map<string, Marcas>
  /** "Me interesa participar", por idea */
  interes: Map<string, Marcas>
  /** Vínculos activos (ambos lados fuera de la papelera), por oportunidad */
  vinculosDeOportunidad: Map<string, Vinculo[]>
  /** Vínculos activos, por idea */
  vinculosDeIdea: Map<string, Vinculo[]>
  /** Pasos por idea: pendientes primero (por fecha), luego los hechos */
  pasosDeIdea: Map<string, Paso[]>
  /** Comentarios por registro ("oportunidad:id" o "idea:id"), del más antiguo al más nuevo */
  comentariosDe: Map<string, Comentario[]>
}

/** Orden de pasos: pendientes con fecha más próxima primero, luego sin fecha, luego hechos */
export function ordenarPasos(a: Paso, b: Paso) {
  if (a.hecho !== b.hecho) return a.hecho ? 1 : -1
  if (a.hecho) return (b.hecho_en ?? '').localeCompare(a.hecho_en ?? '')
  if (a.fecha_limite && b.fecha_limite) return a.fecha_limite.localeCompare(b.fecha_limite)
  if (a.fecha_limite || b.fecha_limite) return a.fecha_limite ? -1 : 1
  return a.creado_en.localeCompare(b.creado_en)
}

let cache: { deps: unknown[]; valor: Indices } | null = null

/** Totales calculados una sola vez por cambio de datos (compartidos por todas las tarjetas) */
export function useIndices(): Indices {
  const votosO = useDatos((s) => s.votos_oportunidades)
  const votosI = useDatos((s) => s.votos_ideas)
  const loVeo = useDatos((s) => s.lo_veo)
  const interesados = useDatos((s) => s.interesados)
  const vinculos = useDatos((s) => s.vinculos)
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const yoId = useDatos((s) => s.yoId)
  const pasos = useDatos((s) => s.pasos)
  const comentarios = useDatos((s) => s.comentarios)

  const deps = [votosO, votosI, loVeo, interesados, vinculos, oportunidades, ideas, yoId, pasos, comentarios]
  if (cache && cache.deps.every((d, i) => d === deps[i])) return cache.valor

  const sumar = (mapa: Map<string, Conteo>, id: string, estrellas: number, miembro: string) => {
    const c = mapa.get(id) ?? { suma: 0, n: 0, mio: null }
    c.suma += estrellas
    c.n += 1
    if (miembro === yoId) c.mio = estrellas
    mapa.set(id, c)
  }
  const marcar = (mapa: Map<string, Marcas>, id: string, miembro: string) => {
    const m = mapa.get(id) ?? { n: 0, yo: false, quienes: [] }
    m.n += 1
    m.quienes.push(miembro)
    if (miembro === yoId) m.yo = true
    mapa.set(id, m)
  }

  const valor: Indices = {
    votosOportunidad: new Map(),
    votosIdea: new Map(),
    loVeo: new Map(),
    interes: new Map(),
    vinculosDeOportunidad: new Map(),
    vinculosDeIdea: new Map(),
    pasosDeIdea: new Map(),
    comentariosDe: new Map(),
  }
  for (const p of Object.values(pasos)) {
    valor.pasosDeIdea.set(p.idea_id, [...(valor.pasosDeIdea.get(p.idea_id) ?? []), p])
  }
  for (const lista of valor.pasosDeIdea.values()) lista.sort(ordenarPasos)
  const comentariosOrdenados = Object.values(comentarios).sort((a, b) => a.creado_en.localeCompare(b.creado_en))
  for (const c of comentariosOrdenados) {
    const clave = c.oportunidad_id ? `oportunidad:${c.oportunidad_id}` : `idea:${c.idea_id}`
    valor.comentariosDe.set(clave, [...(valor.comentariosDe.get(clave) ?? []), c])
  }
  for (const v of Object.values(votosO)) sumar(valor.votosOportunidad, v.oportunidad_id, v.estrellas, v.miembro_id)
  for (const v of Object.values(votosI)) sumar(valor.votosIdea, v.idea_id, v.estrellas, v.miembro_id)
  for (const m of Object.values(loVeo)) marcar(valor.loVeo, m.oportunidad_id, m.miembro_id)
  for (const m of Object.values(interesados)) marcar(valor.interes, m.idea_id, m.miembro_id)

  const ordenados = Object.values(vinculos).sort((a, b) => a.creado_en.localeCompare(b.creado_en))
  for (const v of ordenados) {
    const o = oportunidades[v.oportunidad_id]
    const i = ideas[v.idea_id]
    if (!o || !i || o.eliminado_en || i.eliminado_en) continue
    valor.vinculosDeOportunidad.set(v.oportunidad_id, [...(valor.vinculosDeOportunidad.get(v.oportunidad_id) ?? []), v])
    valor.vinculosDeIdea.set(v.idea_id, [...(valor.vinculosDeIdea.get(v.idea_id) ?? []), v])
  }

  cache = { deps, valor }
  return valor
}

export const promedio = (c?: Conteo) => (c && c.n ? c.suma / c.n : 0)

/** Orden de ranking: mejor promedio, luego más votos */
export const compararRanking = (a?: Conteo, b?: Conteo) =>
  promedio(b) - promedio(a) || (b?.n ?? 0) - (a?.n ?? 0)

export const activos = <T extends Oportunidad | Idea>(mapa: Record<string, T>) =>
  Object.values(mapa).filter((r) => !r.eliminado_en)
