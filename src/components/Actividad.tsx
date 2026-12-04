import { Link } from 'react-router-dom'
import type { Actividad } from '../lib/types'
import { useDatos } from '../lib/datos'
import { ESTADOS, haceTiempo, primerNombre } from '../lib/formato'
import { Avatar } from './ui'

const ACCIONES_VISIBLES = new Set([
  'crear', 'editar', 'eliminar', 'restaurar', 'borrar', 'enlazar', 'desenlazar', 'votar', 'lo_veo', 'interesa',
  'comentar', 'agregar_paso', 'completar_paso', 'fusionar', 'cambiar_estado',
])
const TABLAS_OPORTUNIDAD = new Set(['oportunidades', 'votos_oportunidades', 'lo_veo'])

/** Quita acciones de "deshacer" y agrupa repeticiones (misma persona, acción y registro) */
export function filtrarActividad(lista: Actividad[]): Actividad[] {
  const vistos = new Set<string>()
  return lista.filter((a) => {
    if (!ACCIONES_VISIBLES.has(a.accion)) return false
    const clave = `${a.miembro_id}|${a.accion}|${a.tabla}|${a.registro_id}`
    if (vistos.has(clave)) return false
    vistos.add(clave)
    return true
  })
}

function Enlace({ tipo, id, texto }: { tipo: 'oportunidad' | 'idea'; id?: string | null; texto: string }) {
  const existe = useDatos((s) => (id ? (tipo === 'oportunidad' ? !!s.oportunidades[id] : !!s.ideas[id]) : false))
  const color = tipo === 'oportunidad' ? 'text-coral-fuerte dark:text-coral' : 'text-turquesa-fuerte dark:text-turquesa'
  if (!existe || !id) return <span className="font-medium">«{texto}»</span>
  return (
    <Link to={`/${tipo}/${id}`} className={`font-medium hover:underline ${color}`}>
      {texto}
    </Link>
  )
}

export function FilaActividad({ a }: { a: Actividad }) {
  const miembro = useDatos((s) => (a.miembro_id ? s.miembros[a.miembro_id] : undefined))
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const d = (a.detalle ?? {}) as Record<string, unknown>

  const esOportunidad = TABLAS_OPORTUNIDAD.has(a.tabla)
  const tipo: 'oportunidad' | 'idea' = esOportunidad ? 'oportunidad' : 'idea'
  const registro = a.registro_id ? (esOportunidad ? oportunidades[a.registro_id] : ideas[a.registro_id]) : undefined
  const titulo = registro?.titulo ?? (d.titulo as string | undefined) ?? 'un registro'
  const nombre = esOportunidad ? 'la oportunidad' : 'la idea'

  let contenido
  switch (a.accion) {
    case 'crear':
      contenido = <>creó {nombre} <Enlace tipo={tipo} id={a.registro_id} texto={titulo} /></>
      break
    case 'editar':
      contenido = a.tabla === 'vinculos'
        ? <>editó la nota de un vínculo</>
        : <>editó {nombre} <Enlace tipo={tipo} id={a.registro_id} texto={titulo} /></>
      break
    case 'eliminar':
      contenido = <>envió a la papelera {nombre} «{titulo}»</>
      break
    case 'restaurar':
      contenido = <>restauró {nombre} <Enlace tipo={tipo} id={a.registro_id} texto={titulo} /></>
      break
    case 'borrar':
      contenido = <>eliminó definitivamente {nombre} «{titulo}»</>
      break
    case 'enlazar':
    case 'desenlazar': {
      const o = oportunidades[d.oportunidad_id as string]
      const i = ideas[d.idea_id as string]
      contenido = (
        <>
          {a.accion === 'enlazar' ? 'vinculó' : 'desvinculó'} la idea <Enlace tipo="idea" id={i?.id} texto={i?.titulo ?? 'una idea'} />{' '}
          {a.accion === 'enlazar' ? 'con' : 'de'} la oportunidad <Enlace tipo="oportunidad" id={o?.id} texto={o?.titulo ?? 'una oportunidad'} />
        </>
      )
      break
    }
    case 'votar':
      contenido = <>votó {String(d.estrellas ?? '')}★ en <Enlace tipo={tipo} id={a.registro_id} texto={titulo} /></>
      break
    case 'lo_veo':
      contenido = <>también ve la oportunidad <Enlace tipo="oportunidad" id={a.registro_id} texto={titulo} /></>
      break
    case 'interesa':
      contenido = <>quiere participar en <Enlace tipo="idea" id={a.registro_id} texto={titulo} /></>
      break
    case 'comentar':
      contenido = (
        <>
          comentó en {nombre} <Enlace tipo={tipo} id={a.registro_id} texto={titulo} />
          {typeof d.extracto === 'string' && <span className="mt-0.5 line-clamp-2 block text-tenue">«{d.extracto}»</span>}
        </>
      )
      break
    case 'cambiar_estado':
      contenido = (
        <>
          movió la idea <Enlace tipo="idea" id={a.registro_id} texto={titulo} /> a{' '}
          <b className="font-semibold">{ESTADOS.find((e) => e.valor === d.estado)?.etiqueta ?? String(d.estado ?? '')}</b>
        </>
      )
      break
    case 'fusionar':
      contenido = <>fusionó el duplicado «{String(d.origen ?? '')}» en {nombre} <Enlace tipo={tipo} id={a.registro_id} texto={titulo} /></>
      break
    case 'agregar_paso':
      contenido = <>agregó un paso en la idea <Enlace tipo="idea" id={a.registro_id} texto={titulo} />: {String(d.paso ?? '')}</>
      break
    case 'completar_paso':
      contenido = <>completó un paso en la idea <Enlace tipo="idea" id={a.registro_id} texto={titulo} />: {String(d.paso ?? '')}</>
      break
    default:
      contenido = <>hizo un cambio</>
  }

  return (
    <li className="flex items-start gap-3 py-3">
      <Avatar miembro={miembro} tamano={32} />
      <div className="min-w-0 flex-1 text-sm leading-relaxed">
        <span className="font-semibold">{primerNombre(miembro)}</span> {contenido}
        <div className="text-xs text-tenue">{haceTiempo(a.creado_en)}</div>
      </div>
    </li>
  )
}
