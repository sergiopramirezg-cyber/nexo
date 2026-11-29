import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, type LucideIcon } from 'lucide-react'
import type { Miembro } from '../lib/types'
import { iniciales, nombreVisible } from '../lib/formato'
import { useDatos } from '../lib/datos'

// ---------------------------------------------------------------- Botón

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro' | 'coral' | 'turquesa'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-violeta text-white hover:bg-violeta-fuerte shadow-sm shadow-violeta/30',
  secundario: 'bg-superficie-2 text-texto hover:bg-borde',
  fantasma: 'text-tenue hover:bg-superficie-2 hover:text-texto',
  peligro: 'bg-peligro text-white hover:brightness-95',
  coral: 'bg-coral text-white hover:bg-coral-fuerte shadow-sm shadow-coral/30',
  turquesa: 'bg-turquesa text-white hover:bg-turquesa-fuerte shadow-sm shadow-turquesa/30',
}

interface PropsBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamano?: 'sm' | 'md' | 'lg'
  icono?: LucideIcon
  cargando?: boolean
}

export function Boton({
  variante = 'primario', tamano = 'md', icono: Icono, cargando, children, className = '', disabled, ...resto
}: PropsBoton) {
  const tam = tamano === 'sm' ? 'h-8 px-3 text-sm gap-1.5' : tamano === 'lg' ? 'h-12 px-5 text-base gap-2' : 'h-10 px-4 text-[15px] gap-2'
  return (
    <button
      type="button"
      disabled={disabled || cargando}
      className={`inline-flex shrink-0 items-center justify-center rounded-xl font-medium transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${tam} ${VARIANTES[variante]} ${className}`}
      {...resto}
    >
      {cargando ? <LoaderCircle className="size-4 animate-spin" /> : Icono && <Icono className="size-[1.1em]" />}
      {children}
    </button>
  )
}

// ---------------------------------------------------------------- Avatar

export function Avatar({ miembro, tamano = 32, className = '' }: { miembro?: Miembro | null; tamano?: number; className?: string }) {
  return (
    <span
      title={nombreVisible(miembro)}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{ width: tamano, height: tamano, background: miembro?.color ?? '#8B8FA3', fontSize: Math.round(tamano * 0.38) }}
    >
      {iniciales(miembro)}
    </span>
  )
}

export function GrupoAvatares({ ids, max = 4, tamano = 24 }: { ids: string[]; max?: number; tamano?: number }) {
  const miembros = useDatos((s) => s.miembros)
  if (!ids.length) return null
  const visibles = ids.slice(0, max)
  return (
    <span className="inline-flex items-center">
      {visibles.map((id, i) => (
        <Avatar key={id} miembro={miembros[id]} tamano={tamano} className={`ring-2 ring-superficie ${i ? '-ml-1.5' : ''}`} />
      ))}
      {ids.length > max && <span className="ml-1 text-xs text-tenue">+{ids.length - max}</span>}
    </span>
  )
}

// ---------------------------------------------------------------- Etiquetas

export function ChipEtiqueta({ nombre, a, activo }: { nombre: string; a?: string; activo?: boolean }) {
  const clase = `inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
    activo ? 'bg-violeta text-white' : 'bg-superficie-2 text-tenue hover:text-texto hover:bg-borde'
  }`
  if (!a) return <span className={clase}>{nombre}</span>
  return (
    <Link to={a} className={clase} onClick={(e) => e.stopPropagation()}>
      {nombre}
    </Link>
  )
}

export function ListaEtiquetas({ ids, base }: { ids: string[]; base: '/oportunidades' | '/ideas' }) {
  const etiquetas = useDatos((s) => s.etiquetas)
  const validas = ids.map((id) => etiquetas[id]).filter(Boolean)
  if (!validas.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {validas.map((e) => (
        <ChipEtiqueta key={e.id} nombre={e.nombre} a={`${base}?etiqueta=${e.id}`} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Estados vacíos y carga

export function Vacio({
  icono: Icono, titulo, texto, children, color = 'violeta',
}: { icono: LucideIcon; titulo: string; texto?: string; children?: ReactNode; color?: 'coral' | 'turquesa' | 'violeta' }) {
  const tono = { coral: 'bg-coral/12 text-coral', turquesa: 'bg-turquesa/12 text-turquesa', violeta: 'bg-violeta/12 text-violeta' }[color]
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-borde px-6 py-12 text-center animate-entrar">
      <span className={`mb-4 inline-flex size-14 items-center justify-center rounded-2xl ${tono}`}>
        <Icono className="size-7" />
      </span>
      <h3 className="text-lg font-semibold">{titulo}</h3>
      {texto && <p className="mt-1 max-w-sm text-sm text-tenue">{texto}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}

export function Cargando({ texto }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-tenue">
      <LoaderCircle className="size-5 animate-spin" />
      {texto && <span className="text-sm">{texto}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- Encabezado de página

export function Encabezado({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-tenue">{subtitulo}</p>}
      </div>
      {children}
    </div>
  )
}

/** Pastilla con ícono y número, usada en tarjetas */
export function Pastilla({ icono: Icono, children, titulo }: { icono: LucideIcon; children: ReactNode; titulo?: string }) {
  return (
    <span title={titulo} className="inline-flex items-center gap-1 rounded-full bg-superficie-2 px-2 py-1 text-xs font-medium text-tenue tabular-nums">
      <Icono className="size-3.5" />
      {children}
    </span>
  )
}
