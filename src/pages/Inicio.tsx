import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Lightbulb, Link2, ListChecks, Radar, Sparkles, Star } from 'lucide-react'
import { useDatos, useYo } from '../lib/datos'
import { activos, compararRanking, ordenarPasos, promedio, useIndices } from '../lib/indices'
import { usePasosActivos } from './Pendientes'
import { FilaPaso } from '../components/Pasos'
import { useUI } from '../lib/ui'
import { decimal, primerNombre } from '../lib/formato'
import type { Idea, Oportunidad } from '../lib/types'
import { FilaActividad, filtrarActividad } from '../components/Actividad'
import { Logo } from '../components/Logo'
import { Boton } from '../components/ui'
import { InsigniaEstado, InsigniaTipoOportunidad } from '../components/Tarjetas'

type VistaActividad = 'nuevo' | 'todo' | 'demas'
const POR_PAGINA = 15

function saludo() {
  const h = new Date().getHours()
  return h < 6 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'
}

export function Inicio() {
  const yo = useYo()
  const oportunidadesMapa = useDatos((s) => s.oportunidades)
  const ideasMapa = useDatos((s) => s.ideas)
  const actividad = useDatos((s) => s.actividad)
  const visitaAnterior = useDatos((s) => s.visitaAnterior)
  const yoId = useDatos((s) => s.yoId)
  const abrirCrear = useUI((s) => s.abrirCrear)
  const idx = useIndices()
  const [vista, setVista] = useState<VistaActividad | null>(null)
  const [cuantas, setCuantas] = useState(POR_PAGINA)

  const oportunidades = useMemo(() => activos(oportunidadesMapa), [oportunidadesMapa])
  const ideas = useMemo(() => activos(ideasMapa), [ideasMapa])
  const nVinculos = useMemo(
    () => [...idx.vinculosDeOportunidad.values()].reduce((t, l) => t + l.length, 0),
    [idx],
  )

  const novedades = useMemo(() => {
    const desde = visitaAnterior ?? ''
    return filtrarActividad(actividad.filter((a) => a.miembro_id !== yoId && a.creado_en > desde))
  }, [actividad, visitaAnterior, yoId])
  const todas = useMemo(() => filtrarActividad(actividad), [actividad])
  const deLosDemas = useMemo(() => todas.filter((a) => a.miembro_id !== yoId), [todas, yoId])

  const topOportunidades = useMemo(
    () => [...oportunidades].sort((a, b) => compararRanking(idx.votosOportunidad.get(a.id), idx.votosOportunidad.get(b.id)) || b.creado_en.localeCompare(a.creado_en)).slice(0, 3),
    [oportunidades, idx],
  )
  const topIdeas = useMemo(
    () => [...ideas].sort((a, b) => compararRanking(idx.votosIdea.get(a.id), idx.votosIdea.get(b.id)) || b.creado_en.localeCompare(a.creado_en)).slice(0, 3),
    [ideas, idx],
  )

  // Bienvenida cuando todavía no hay nada
  if (!oportunidades.length && !ideas.length) {
    return (
      <div className="animate-entrar">
        <div className="tarjeta relative overflow-hidden p-8 text-center md:p-12">
          <div className="pointer-events-none absolute -left-16 -top-16 size-56 rounded-full bg-coral/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -right-16 size-56 rounded-full bg-turquesa/15 blur-3xl" />
          <div className="relative">
            <Logo tamano={72} className="mx-auto" />
            <h1 className="mt-5 text-3xl font-bold md:text-4xl">Hola, {primerNombre(yo)}</h1>
            <p className="mx-auto mt-3 max-w-md text-tenue">
              Nexo conecta las oportunidades que detectamos con las ideas que podríamos crear. Todo empieza con una oportunidad bien descrita: un dolor, una necesidad o un negocio posible.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Boton variante="coral" tamano="lg" icono={Radar} onClick={() => abrirCrear('oportunidad')}>
                Registrar la primera oportunidad
              </Boton>
              <Boton variante="secundario" tamano="lg" icono={Lightbulb} onClick={() => abrirCrear('idea')}>
                Proponer una idea
              </Boton>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Por defecto: lo nuevo desde tu última visita, si hay; si no, toda la actividad
  const vistaActual: VistaActividad = vista ?? (novedades.length ? 'nuevo' : 'todo')
  const listaCompleta = vistaActual === 'nuevo' ? novedades : vistaActual === 'demas' ? deLosDemas : todas
  const lista = listaCompleta.slice(0, cuantas)
  const elegirVista = (v: VistaActividad) => {
    setVista(v)
    setCuantas(POR_PAGINA)
  }

  return (
    <div className="space-y-6 animate-entrar">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">
          {saludo()}, {primerNombre(yo)}
        </h1>
        <p className="mt-1 text-sm text-tenue">
          {novedades.length
            ? `Hay ${novedades.length} ${novedades.length === 1 ? 'novedad' : 'novedades'} desde tu última visita.`
            : 'Estás al día con lo que ha hecho el grupo.'}
        </p>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-3 gap-3">
        <Total a="/oportunidades" icono={Radar} numero={oportunidades.length} texto={oportunidades.length === 1 ? 'Oportunidad' : 'Oportunidades'} color="coral" />
        <Total a="/ideas" icono={Lightbulb} numero={ideas.length} texto={ideas.length === 1 ? 'Idea' : 'Ideas'} color="turquesa" />
        <Total a="/ideas" icono={Link2} numero={nVinculos} texto={nVinculos === 1 ? 'Vínculo' : 'Vínculos'} color="violeta" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Actividad del grupo */}
        <section className="tarjeta p-5 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles className="size-5 text-violeta" />
              Actividad
            </h2>
            <div className="flex gap-1 rounded-full bg-superficie-2 p-1 text-xs font-medium" role="tablist" aria-label="Filtrar actividad">
              {([
                ...(novedades.length ? [{ valor: 'nuevo', texto: `Nuevo · ${novedades.length}` }] : []),
                { valor: 'todo', texto: 'Todo' },
                { valor: 'demas', texto: 'De los demás' },
              ] as { valor: VistaActividad; texto: string }[]).map((o) => (
                <button
                  key={o.valor}
                  type="button"
                  role="tab"
                  aria-selected={vistaActual === o.valor}
                  onClick={() => elegirVista(o.valor)}
                  className={`rounded-full px-3 py-1.5 transition ${
                    vistaActual === o.valor ? 'bg-superficie text-texto shadow-suave' : 'text-tenue hover:text-texto'
                  }`}
                >
                  {o.texto}
                </button>
              ))}
            </div>
          </div>
          {vistaActual === 'nuevo' && <p className="mt-1 text-xs text-tenue">Lo que hicieron los demás desde tu última visita.</p>}
          {lista.length ? (
            <ul className="mt-2 divide-y divide-borde">
              {lista.map((a) => (
                <FilaActividad key={a.id} a={a} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-tenue">
              {vistaActual === 'demas' ? 'Los demás todavía no han registrado actividad.' : 'Todavía no hay actividad.'}
            </p>
          )}
          {listaCompleta.length > cuantas && (
            <button type="button" onClick={() => setCuantas(cuantas + POR_PAGINA)} className="mt-2 text-sm font-medium text-violeta">
              Ver más ({listaCompleta.length - cuantas})
            </button>
          )}
        </section>

        {/* Pendientes y mejor rankeadas */}
        <div className="space-y-6 lg:col-span-2">
          <TusPendientes />
          <Ranking titulo="Oportunidades más relevantes" a="/oportunidades" tipo="oportunidad" lista={topOportunidades} />
          <Ranking titulo="Ideas con más potencial" a="/ideas" tipo="idea" lista={topIdeas} />
        </div>
      </div>
    </div>
  )
}

function TusPendientes() {
  const yoId = useDatos((s) => s.yoId)
  const activosP = usePasosActivos()
  const mios = useMemo(
    () => activosP.filter((p) => !p.hecho && p.responsable_id === yoId).sort(ordenarPasos),
    [activosP, yoId],
  )
  if (!mios.length) return null
  return (
    <section className="tarjeta p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ListChecks className="size-5 text-turquesa" /> Tus pendientes
          <span className="text-sm font-normal text-tenue">{mios.length}</span>
        </h2>
        <Link to="/pendientes" className="inline-flex items-center gap-1 text-sm text-tenue hover:text-texto">
          Ver todos <ArrowRight className="size-4" />
        </Link>
      </div>
      <ul className="mt-1 divide-y divide-borde">
        {mios.slice(0, 3).map((p) => (
          <FilaPaso key={p.id} paso={p} mostrarIdea bloqueado />
        ))}
      </ul>
    </section>
  )
}

function Total({ a, icono: Icono, numero, texto, color }: {
  a: string; icono: typeof Radar; numero: number; texto: string; color: 'coral' | 'turquesa' | 'violeta'
}) {
  const tono = { coral: 'bg-coral/12 text-coral', turquesa: 'bg-turquesa/12 text-turquesa', violeta: 'bg-violeta/12 text-violeta' }[color]
  return (
    <Link to={a} className="tarjeta flex min-w-0 flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:shadow-elevada md:flex-row md:items-center md:gap-3">
      <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${tono}`}>
        <Icono className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-2xl font-bold leading-none tabular-nums">{numero}</span>
        <span className="block truncate text-xs text-tenue">{texto}</span>
      </span>
    </Link>
  )
}

function Ranking({ titulo, a, tipo, lista }: {
  titulo: string; a: string; tipo: 'oportunidad' | 'idea'; lista: (Oportunidad | Idea)[]
}) {
  const idx = useIndices()
  const color = tipo === 'oportunidad' ? '#FF6B5B' : '#14B8A6'
  return (
    <section className="tarjeta p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{titulo}</h2>
        <Link to={a} className="inline-flex items-center gap-1 text-sm text-tenue hover:text-texto">
          Ver todo <ArrowRight className="size-4" />
        </Link>
      </div>
      {lista.length ? (
        <ol className="mt-3 space-y-1">
          {lista.map((r, i) => {
            const votos = tipo === 'oportunidad' ? idx.votosOportunidad.get(r.id) : idx.votosIdea.get(r.id)
            return (
              <li key={r.id}>
                <Link to={`/${tipo}/${r.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-superficie-2">
                  <span className="w-5 text-center font-display text-lg font-bold" style={{ color }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.titulo}</span>
                    <span className="mt-0.5 block empty:hidden">
                      {tipo === 'idea'
                        ? <InsigniaEstado estado={(r as Idea).estado} />
                        : <InsigniaTipoOportunidad tipo={(r as Oportunidad).tipo} />}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm tabular-nums text-tenue">
                    <Star className="size-4" style={{ color: 'var(--estrella)', fill: votos?.n ? 'var(--estrella)' : 'transparent' }} />
                    {votos?.n ? decimal(promedio(votos)) : '–'}
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-tenue">Todavía no hay registros.</p>
      )}
    </section>
  )
}
