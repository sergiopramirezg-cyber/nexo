import type { EstadoIdea, Miembro, TipoIdea, TipoOportunidad } from './types'

// ---------------------------------------------------------------- Oportunidades

export const TIPOS_OPORTUNIDAD: { valor: TipoOportunidad; etiqueta: string; corta: string }[] = [
  { valor: 'dolor', etiqueta: 'Problema o dolor', corta: 'Dolor' },
  { valor: 'desarrollo', etiqueta: 'Oportunidad de desarrollo', corta: 'Desarrollo' },
  { valor: 'comercial', etiqueta: 'Oportunidad comercial', corta: 'Comercial' },
]

export const tipoOportunidadInfo = (t: TipoOportunidad | null) => TIPOS_OPORTUNIDAD.find((x) => x.valor === t) ?? null

// ---------------------------------------------------------------- Ideas

export const ESTADOS: { valor: EstadoIdea; etiqueta: string; color: string }[] = [
  { valor: 'propuesta', etiqueta: 'Propuesta', color: '#8B8FA3' },
  { valor: 'evaluacion', etiqueta: 'En evaluación', color: '#F59E0B' },
  { valor: 'desarrollo', etiqueta: 'En desarrollo', color: '#3B82F6' },
  { valor: 'lanzada', etiqueta: 'Lanzada', color: '#14B8A6' },
  { valor: 'descartada', etiqueta: 'Descartada', color: '#C2410C' },
]

export const estadoInfo = (e: EstadoIdea) => ESTADOS.find((x) => x.valor === e) ?? ESTADOS[0]

export const TIPOS_IDEA: { valor: TipoIdea; etiqueta: string }[] = [
  { valor: 'app', etiqueta: 'App' },
  { valor: 'sistema', etiqueta: 'Sistema' },
  { valor: 'servicio', etiqueta: 'Servicio' },
  { valor: 'negocio', etiqueta: 'Negocio' },
  { valor: 'proyecto', etiqueta: 'Proyecto' },
  { valor: 'otro', etiqueta: 'Otro' },
]

export const tipoIdeaEtiqueta = (t: TipoIdea | null) => TIPOS_IDEA.find((x) => x.valor === t)?.etiqueta ?? null

// ---------------------------------------------------------------- Miembros y formato general

export const PALETA_MIEMBROS = [
  '#F59E0B', '#3B82F6', '#EC4899', '#22C55E', '#A855F7',
  '#0EA5E9', '#F97316', '#84CC16', '#E11D48', '#6366F1',
]

export function nombreVisible(m: Miembro | undefined | null): string {
  if (!m) return 'Alguien'
  return m.nombre?.trim() || m.email.split('@')[0]
}

export function primerNombre(m: Miembro | undefined | null): string {
  return nombreVisible(m).split(/\s+/)[0]
}

export function iniciales(m: Miembro | undefined | null): string {
  // Primera letra del primer y del último nombre (ej: "María de la Luz Soto" → MS)
  const partes = nombreVisible(m).split(/\s+/).filter(Boolean)
  const letras = partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : partes[0]?.slice(0, 2) ?? '?'
  return letras.toUpperCase()
}

const relativo = new Intl.RelativeTimeFormat('es-CL', { numeric: 'auto' })

export function haceTiempo(fecha: string | null | undefined): string {
  if (!fecha) return ''
  const seg = (new Date(fecha).getTime() - Date.now()) / 1000
  const abs = Math.abs(seg)
  if (abs < 45) return 'recién'
  if (abs < 3600) return relativo.format(Math.round(seg / 60), 'minute')
  if (abs < 86400) return relativo.format(Math.round(seg / 3600), 'hour')
  if (abs < 86400 * 7) return relativo.format(Math.round(seg / 86400), 'day')
  return fechaCorta(fecha)
}

export function fechaCorta(fecha: string): string {
  const d = new Date(fecha)
  const mismoAnio = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', ...(mismoAnio ? {} : { year: 'numeric' }) })
}

export function fechaLarga(fecha: string): string {
  return new Date(fecha).toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' })
}

/** Fecha de hoy en formato AAAA-MM-DD, según la hora local */
export function hoyISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Días entre hoy y una fecha AAAA-MM-DD (negativo si ya pasó) */
export function diasHasta(fecha: string): number {
  const [a, m, d] = fecha.split('-').map(Number)
  const objetivo = new Date(a, m - 1, d).getTime()
  const h = new Date()
  const hoy = new Date(h.getFullYear(), h.getMonth(), h.getDate()).getTime()
  return Math.round((objetivo - hoy) / 86400000)
}

/** Texto amigable para una fecha límite */
export function textoFechaLimite(fecha: string): { texto: string; estado: 'vencido' | 'pronto' | 'normal' } {
  const dias = diasHasta(fecha)
  if (dias < 0) return { texto: dias === -1 ? 'Venció ayer' : `Venció hace ${-dias} días`, estado: 'vencido' }
  if (dias === 0) return { texto: 'Vence hoy', estado: 'pronto' }
  if (dias === 1) return { texto: 'Vence mañana', estado: 'pronto' }
  if (dias <= 7) return { texto: `Vence en ${dias} días`, estado: 'pronto' }
  const [a, m, d] = fecha.split('-').map(Number)
  return { texto: new Date(a, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }), estado: 'normal' }
}

export function decimal(n: number): string {
  return n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Normaliza para buscar sin importar mayúsculas ni tildes */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export function urlSegura(url: string): string {
  const u = url.trim()
  if (!u) return ''
  return /^https?:\/\//i.test(u) ? u : `https://${u}`
}

export function dominio(url: string): string {
  try {
    return new URL(urlSegura(url)).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
