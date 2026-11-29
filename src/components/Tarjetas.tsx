import { Link, useNavigate } from 'react-router-dom'
import { Eye, Flame, Lightbulb, Radar, Rocket, Store, Wrench, type LucideIcon } from 'lucide-react'
import type { Idea, Oportunidad, TipoOportunidad } from '../lib/types'
import { useDatos } from '../lib/datos'
import { promedio, useIndices } from '../lib/indices'
import { alternarInteres, alternarLoVeo, votar } from '../lib/acciones'
import { estadoInfo, tipoIdeaEtiqueta, tipoOportunidadInfo } from '../lib/formato'
import { Estrellas } from './Estrellas'
import { ListaEtiquetas, Pastilla } from './ui'
import { BarraAvance } from './Pasos'

/** Ícono de cada tipo de oportunidad */
export const ICONO_TIPO_OPORTUNIDAD: Record<TipoOportunidad, LucideIcon> = {
  dolor: Flame,
  desarrollo: Wrench,
  comercial: Store,
}

/** Botón "Yo también lo veo" / "Me interesa participar" */
export function BotonMarca({
  tipo, activo, cantidad, onClick, grande,
}: { tipo: 'loveo' | 'interes'; activo: boolean; cantidad: number; onClick: () => void; grande?: boolean }) {
  const Icono = tipo === 'loveo' ? Eye : Rocket
  const texto = tipo === 'loveo' ? 'Yo también lo veo' : 'Me interesa participar'
  const color = tipo === 'loveo'
    ? activo ? 'bg-coral text-white border-coral' : 'border-borde text-tenue hover:border-coral/60 hover:text-coral'
    : activo ? 'bg-turquesa text-white border-turquesa' : 'border-borde text-tenue hover:border-turquesa/60 hover:text-turquesa'
  return (
    <button
      type="button"
      aria-pressed={activo}
      title={texto}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick()
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium tabular-nums transition active:scale-95 ${color} ${
        grande ? 'h-10 px-4 text-sm' : 'h-7 px-2.5 text-xs'
      }`}
    >
      <Icono className={`${grande ? 'size-4' : 'size-3.5'} ${activo ? 'animate-pop' : ''}`} />
      {grande ? texto : null}
      <span className={grande ? 'ml-0.5 rounded-full bg-black/10 px-1.5 dark:bg-white/15' : ''}>{cantidad}</span>
    </button>
  )
}

/** Etiqueta del tipo de oportunidad (Dolor, Desarrollo, Comercial) */
export function InsigniaTipoOportunidad({ tipo, larga }: { tipo: TipoOportunidad | null; larga?: boolean }) {
  const info = tipoOportunidadInfo(tipo)
  if (!info || !tipo) return null
  const Icono = ICONO_TIPO_OPORTUNIDAD[tipo]
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-coral/10 px-2 py-0.5 text-xs font-semibold text-coral-fuerte dark:text-coral">
      <Icono className="size-3" />
      {larga ? info.etiqueta : info.corta}
    </span>
  )
}

export function InsigniaEstado({ estado }: { estado: Idea['estado'] }) {
  const info = estadoInfo(estado)
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ color: info.color, background: `color-mix(in srgb, ${info.color} 14%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: info.color }} />
      {info.etiqueta}
    </span>
  )
}

const claseTarjeta =
  'group relative cursor-pointer overflow-hidden rounded-2xl border border-borde bg-superficie p-4 pl-5 shadow-suave transition duration-200 hover:-translate-y-0.5 hover:shadow-elevada animate-entrar'

export function TarjetaOportunidad({ oportunidad }: { oportunidad: Oportunidad }) {
  const navegar = useNavigate()
  const idx = useIndices()
  const votos = idx.votosOportunidad.get(oportunidad.id)
  const marcas = idx.loVeo.get(oportunidad.id)
  const ideas = idx.vinculosDeOportunidad.get(oportunidad.id)?.length ?? 0
  const ruta = `/oportunidad/${oportunidad.id}`

  return (
    <article onClick={() => navegar(ruta)} className={claseTarjeta}>
      <span className="absolute inset-y-0 left-0 w-1.5 bg-coral" />
      {oportunidad.tipo && (
        <div className="mb-2">
          <InsigniaTipoOportunidad tipo={oportunidad.tipo} />
        </div>
      )}
      <h3 className="text-[17px] font-semibold leading-snug">
        <Link to={ruta} className="outline-none focus-visible:underline" onClick={(e) => e.stopPropagation()}>
          {oportunidad.titulo}
        </Link>
      </h3>
      {oportunidad.descripcion && <p className="mt-1 line-clamp-2 text-sm text-tenue">{oportunidad.descripcion}</p>}
      <div className="mt-3">
        <ListaEtiquetas ids={oportunidad.etiquetas} base="/oportunidades" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <Estrellas
          promedio={promedio(votos)}
          votos={votos?.n ?? 0}
          miVoto={votos?.mio ?? null}
          onVotar={(n) => void votar('oportunidad', oportunidad.id, n)}
        />
        <div className="flex items-center gap-1.5">
          <BotonMarca
            tipo="loveo"
            activo={!!marcas?.yo}
            cantidad={marcas?.n ?? 0}
            onClick={() => void alternarLoVeo(oportunidad.id)}
          />
          <Pastilla icono={Lightbulb} titulo="Ideas vinculadas">{ideas}</Pastilla>
        </div>
      </div>
    </article>
  )
}

export function TarjetaIdea({ idea }: { idea: Idea }) {
  const navegar = useNavigate()
  const idx = useIndices()
  const oportunidades = useDatos((s) => s.oportunidades)
  const votos = idx.votosIdea.get(idea.id)
  const marcas = idx.interes.get(idea.id)
  const vinculos = idx.vinculosDeIdea.get(idea.id) ?? []
  const pasos = idx.pasosDeIdea.get(idea.id) ?? []
  const ruta = `/idea/${idea.id}`
  const tipo = tipoIdeaEtiqueta(idea.tipo)

  return (
    <article onClick={() => navegar(ruta)} className={claseTarjeta}>
      <span className="absolute inset-y-0 left-0 w-1.5 bg-turquesa" />
      <div className="mb-2 flex items-center gap-2">
        <InsigniaEstado estado={idea.estado} />
        {tipo && <span className="text-xs text-tenue">{tipo}</span>}
      </div>
      <h3 className="text-[17px] font-semibold leading-snug">
        <Link to={ruta} className="outline-none focus-visible:underline" onClick={(e) => e.stopPropagation()}>
          {idea.titulo}
        </Link>
      </h3>
      {idea.descripcion && <p className="mt-1 line-clamp-2 text-sm text-tenue">{idea.descripcion}</p>}
      {vinculos.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-tenue">Aprovecha:</span>
          {vinculos.slice(0, 2).map((v) => (
            <Link
              key={v.id}
              to={`/oportunidad/${v.oportunidad_id}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex max-w-[14rem] items-center gap-1 truncate rounded-full bg-coral/10 px-2 py-0.5 text-xs font-medium text-coral-fuerte hover:bg-coral/20 dark:text-coral"
            >
              <Radar className="size-3 shrink-0" />
              <span className="truncate">{oportunidades[v.oportunidad_id]?.titulo}</span>
            </Link>
          ))}
          {vinculos.length > 2 && <span className="text-xs text-tenue">+{vinculos.length - 2}</span>}
        </div>
      )}
      <div className="mt-3">
        <ListaEtiquetas ids={idea.etiquetas} base="/ideas" />
      </div>
      {pasos.length > 0 && (
        <div className="mt-3">
          <BarraAvance hechos={pasos.filter((p) => p.hecho).length} total={pasos.length} compacta />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <Estrellas
          promedio={promedio(votos)}
          votos={votos?.n ?? 0}
          miVoto={votos?.mio ?? null}
          onVotar={(n) => void votar('idea', idea.id, n)}
        />
        <BotonMarca
          tipo="interes"
          activo={!!marcas?.yo}
          cantidad={marcas?.n ?? 0}
          onClick={() => void alternarInteres(idea.id)}
        />
      </div>
    </article>
  )
}
