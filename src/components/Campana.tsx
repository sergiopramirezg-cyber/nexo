import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, BellOff, CheckCheck } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { marcarLeida, marcarTodasLeidas } from '../lib/acciones'
import { ESTADOS, haceTiempo, primerNombre } from '../lib/formato'
import type { Notificacion } from '../lib/types'
import { Hoja } from './Hoja'
import { Avatar } from './ui'

const etiquetaEstado = (v?: string | null) => ESTADOS.find((e) => e.valor === v)?.etiqueta ?? v ?? ''

function textoNotificacion(n: Notificacion, actor: string) {
  const d = (n.detalle ?? {}) as Record<string, string | null>
  const titulo = d.titulo ? `«${d.titulo}»` : 'un registro'
  const cosa = n.oportunidad_id ? 'tu oportunidad' : 'tu idea'
  switch (n.tipo) {
    case 'paso_asignado':
      return { principal: <><b>{actor}</b> te asignó un paso en {titulo}</>, extra: d.paso }
    case 'mencion':
      return { principal: <><b>{actor}</b> te mencionó en {titulo}</>, extra: d.extracto }
    case 'comentario':
      return { principal: <><b>{actor}</b> comentó en {cosa} {titulo}</>, extra: d.extracto }
    case 'edicion':
      return { principal: <><b>{actor}</b> editó {cosa} {titulo}</>, extra: null }
    case 'vinculo':
      return { principal: <><b>{actor}</b> vinculó la idea «{d.idea}» a {titulo}</>, extra: null }
    case 'respuesta':
      return { principal: <><b>{actor}</b> también comentó en {titulo}</>, extra: d.extracto }
    case 'estado_idea':
      return { principal: <><b>{actor}</b> movió la idea {titulo} a <b>{etiquetaEstado(d.estado)}</b></>, extra: null }
    default:
      return { principal: <><b>{actor}</b> hizo un cambio</>, extra: null }
  }
}

/** Campana con contador y lista de notificaciones (en vivo) */
export function Campana() {
  const notificaciones = useDatos((s) => s.notificaciones)
  const miembros = useDatos((s) => s.miembros)
  const navegar = useNavigate()
  const { pathname } = useLocation()
  const [abierta, setAbierta] = useState(false)

  // Se cierra al cambiar de vista
  useEffect(() => setAbierta(false), [pathname])

  const lista = useMemo(
    () => Object.values(notificaciones).sort((a, b) => b.creado_en.localeCompare(a.creado_en)).slice(0, 60),
    [notificaciones],
  )
  const sinLeer = lista.filter((n) => !n.leida).length

  const abrir = (n: Notificacion) => {
    void marcarLeida(n.id)
    setAbierta(false)
    if (n.oportunidad_id) navegar(`/oportunidad/${n.oportunidad_id}`)
    else if (n.idea_id) navegar(`/idea/${n.idea_id}`)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        aria-label={sinLeer ? `Notificaciones: ${sinLeer} sin leer` : 'Notificaciones'}
        className="relative rounded-full p-2.5 text-tenue transition hover:bg-superficie-2 hover:text-texto"
      >
        <Bell className={`size-5 ${sinLeer ? 'animate-pop' : ''}`} key={sinLeer} />
        {sinLeer > 0 && (
          <span className="absolute right-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold leading-4 text-white">
            {sinLeer > 9 ? '9+' : sinLeer}
          </span>
        )}
      </button>

      <Hoja
        abierta={abierta}
        onCerrar={() => setAbierta(false)}
        titulo="Notificaciones"
        pie={
          sinLeer > 0 ? (
            <button type="button" onClick={() => void marcarTodasLeidas()} className="inline-flex items-center gap-1.5 text-sm font-medium text-violeta">
              <CheckCheck className="size-4" /> Marcar todas como leídas
            </button>
          ) : undefined
        }
      >
        {lista.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center text-tenue">
            <BellOff className="mb-3 size-8" />
            <p className="text-sm">Aquí te avisaremos cuando te asignen un paso, te mencionen, comenten algo tuyo o en una conversación donde participas, o avance una idea que te interesa.</p>
          </div>
        ) : (
          <ul className="-mx-2 space-y-1">
            {lista.map((n) => {
              const actor = n.actor_id ? miembros[n.actor_id] : undefined
              const { principal, extra } = textoNotificacion(n, primerNombre(actor))
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => abrir(n)}
                    className={`flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-superficie-2 ${n.leida ? '' : 'bg-violeta/6'}`}
                  >
                    <Avatar miembro={actor} tamano={34} />
                    <span className="min-w-0 flex-1 text-sm leading-snug">
                      <span className="block [&_b]:font-semibold">{principal}</span>
                      {extra && <span className="mt-0.5 line-clamp-2 block text-tenue">{extra}</span>}
                      <span className="mt-0.5 block text-xs text-tenue">{haceTiempo(n.creado_en)}</span>
                    </span>
                    {!n.leida && <span className="mt-2 size-2 shrink-0 rounded-full bg-coral" aria-label="Sin leer" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Hoja>
    </>
  )
}
