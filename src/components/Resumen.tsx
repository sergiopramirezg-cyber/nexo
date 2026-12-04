import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Eye, Lightbulb, ListChecks, Radar, Rocket, Star, Tag, type LucideIcon } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { promedio, useIndices, type Conteo } from '../lib/indices'
import { ESTADOS, TIPOS_OPORTUNIDAD, decimal, estadoInfo, nombreVisible, plural, tipoOportunidadInfo } from '../lib/formato'
import type { Idea, Miembro, Oportunidad } from '../lib/types'
import { ICONO_TIPO_OPORTUNIDAD } from './Tarjetas'
import { Avatar } from './ui'

// ---------------------------------------------------------------- Preferencias guardadas en este dispositivo

/** Valor que se recuerda en este dispositivo (vista elegida, forma de agrupar) */
export function useGuardado<T extends string>(clave: string, validos: readonly T[]): [T, (v: T) => void] {
  const [valor, setValor] = useState<T>(() => {
    try {
      const v = localStorage.getItem(clave) as T | null
      return v && validos.includes(v) ? v : validos[0]
    } catch {
      return validos[0]
    }
  })
  const cambiar = (v: T) => {
    setValor(v)
    try {
      localStorage.setItem(clave, v)
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  }
  return [valor, cambiar]
}

// ---------------------------------------------------------------- Controles

export interface OpcionSegmento<T extends string> {
  valor: T
  texto: string
  icono?: LucideIcon
}

/** Botones de opción única (vista, agrupar) */
export function Segmentos<T extends string>({
  opciones, valor, onCambiar, etiqueta, chico,
}: { opciones: OpcionSegmento<T>[]; valor: T; onCambiar: (v: T) => void; etiqueta: string; chico?: boolean }) {
  return (
    <div className="flex shrink-0 rounded-xl bg-superficie-2 p-1" role="group" aria-label={etiqueta}>
      {opciones.map(({ valor: v, texto, icono: Icono }) => {
        const activa = v === valor
        return (
          <button
            key={v}
            type="button"
            aria-pressed={activa}
            onClick={() => onCambiar(v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition ${
              chico ? 'px-2.5 py-1 text-[13px]' : 'px-3 py-1.5 text-sm'
            } ${activa ? 'bg-superficie text-texto shadow-suave' : 'text-tenue hover:text-texto'}`}
          >
            {Icono && <Icono className="size-4" />} {texto}
          </button>
        )
      })}
    </div>
  )
}

export type AgruparOportunidades = 'tipo' | 'etiqueta' | 'autor' | 'nada'
export type AgruparIdeas = 'estado' | 'etiqueta' | 'autor' | 'nada'
export const AGRUPAR_OPORTUNIDADES = ['tipo', 'etiqueta', 'autor', 'nada'] as const
export const AGRUPAR_IDEAS = ['estado', 'etiqueta', 'autor', 'nada'] as const

const TEXTO_AGRUPAR: Record<string, string> = { tipo: 'Tipo', estado: 'Estado', etiqueta: 'Etiqueta', autor: 'Autor', nada: 'Nada' }

export function SelectorAgrupar<T extends string>({ opciones, valor, onCambiar }: { opciones: readonly T[]; valor: T; onCambiar: (v: T) => void }) {
  return (
    <div className="sin-barra -mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
      <span className="shrink-0 text-sm text-tenue">Agrupar por</span>
      <Segmentos chico etiqueta="Agrupar por" opciones={opciones.map((v) => ({ valor: v, texto: TEXTO_AGRUPAR[v] }))} valor={valor} onCambiar={onCambiar} />
    </div>
  )
}

// ---------------------------------------------------------------- Agrupación

interface Grupo<T> {
  clave: string
  titulo: string
  /** Ícono o punto de color que acompaña el título */
  marca?: ReactNode
  registros: T[]
}

type Registro = Oportunidad | Idea

function agruparPorEtiqueta<T extends Registro>(lista: T[], etiquetas: Record<string, { nombre: string }>): Grupo<T>[] {
  const m = new Map<string, T[]>()
  const sin: T[] = []
  for (const r of lista) {
    const ids = r.etiquetas.filter((id) => etiquetas[id])
    if (!ids.length) sin.push(r)
    for (const id of ids) m.set(id, [...(m.get(id) ?? []), r])
  }
  const grupos: Grupo<T>[] = [...m.entries()]
    .sort((a, b) => b[1].length - a[1].length || etiquetas[a[0]].nombre.localeCompare(etiquetas[b[0]].nombre))
    .map(([id, registros]) => ({ clave: id, titulo: etiquetas[id].nombre, marca: <Tag className="size-3.5 text-violeta" />, registros }))
  if (sin.length) grupos.push({ clave: 'sin', titulo: 'Sin etiqueta', marca: <Tag className="size-3.5 opacity-50" />, registros: sin })
  return grupos
}

function agruparPorAutor<T extends Registro>(lista: T[], miembros: Record<string, Miembro>): Grupo<T>[] {
  const m = new Map<string, T[]>()
  for (const r of lista) {
    const k = r.autor_id ?? ''
    m.set(k, [...(m.get(k) ?? []), r])
  }
  return [...m.entries()]
    .sort((a, b) => b[1].length - a[1].length || nombreVisible(miembros[a[0]]).localeCompare(nombreVisible(miembros[b[0]])))
    .map(([id, registros]) => ({
      clave: id || 'nadie',
      titulo: nombreVisible(miembros[id]),
      marca: <span className="size-2.5 rounded-full" style={{ background: miembros[id]?.color ?? '#8B8FA3' }} />,
      registros,
    }))
}

// ---------------------------------------------------------------- Lista agrupada

/** Si un grupo tiene más de esto, se muestran los primeros y un botón "Ver más" */
const MAX_FILAS = 10
const FILAS_INICIALES = 8

function ListaAgrupada<T extends { id: string }>({ grupos, fila }: { grupos: Grupo<T>[]; fila: (r: T) => ReactNode }) {
  const [plegados, setPlegados] = useState<Set<string>>(new Set())
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const alternar = (conjunto: Set<string>, clave: string) => {
    const n = new Set(conjunto)
    if (n.has(clave)) n.delete(clave)
    else n.add(clave)
    return n
  }
  const sinTitulo = grupos.length === 1 && grupos[0].clave === 'todos'

  return (
    <div className="space-y-4">
      {grupos.map((g) => {
        const plegado = plegados.has(g.clave)
        const recortar = g.registros.length > MAX_FILAS && !abiertos.has(g.clave)
        const visibles = recortar ? g.registros.slice(0, FILAS_INICIALES) : g.registros
        return (
          <section key={g.clave}>
            {!sinTitulo && (
              <button
                type="button"
                aria-expanded={!plegado}
                onClick={() => setPlegados((p) => alternar(p, g.clave))}
                className="mb-1.5 flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-sm font-semibold text-tenue transition hover:text-texto"
              >
                <ChevronDown className={`size-4 shrink-0 transition-transform duration-200 ${plegado ? '-rotate-90' : ''}`} />
                {g.marca}
                <span className="truncate">{g.titulo}</span>
                <span className="font-normal opacity-70">· {g.registros.length}</span>
              </button>
            )}
            {!plegado && (
              <div className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-suave">
                <ul className="divide-y divide-borde">
                  {visibles.map((r) => (
                    <li key={r.id}>{fila(r)}</li>
                  ))}
                </ul>
                {g.registros.length > MAX_FILAS && (
                  <button
                    type="button"
                    onClick={() => setAbiertos((a) => alternar(a, g.clave))}
                    className="w-full border-t border-borde py-2.5 text-center text-sm font-medium text-violeta transition hover:bg-superficie-2/60"
                  >
                    {recortar ? `Ver ${g.registros.length - FILAS_INICIALES} más` : 'Ver menos'}
                  </button>
                )}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Filas

/** Número con ícono: bajo el título en el celular, alineado a la derecha en pantallas anchas */
function Dato({ icono: Icono, children, titulo, apagado, color }: { icono: LucideIcon; children: ReactNode; titulo: string; apagado?: boolean; color?: string }) {
  return (
    <span title={titulo} className={`inline-flex items-center gap-1 sm:w-10 sm:justify-end text-xs tabular-nums ${apagado ? 'text-tenue/50' : 'text-tenue'}`}>
      <Icono className="size-3.5 shrink-0" style={color ? { color, fill: apagado ? 'transparent' : color } : undefined} />
      {children}
    </span>
  )
}

function Estrellas({ votos }: { votos?: Conteo }) {
  const n = votos?.n ?? 0
  return (
    <Dato icono={Star} color="var(--estrella)" apagado={!n} titulo={n ? `${decimal(promedio(votos))} de 5 · ${plural(n, 'voto', 'votos')}` : 'Sin votos'}>
      {n ? decimal(promedio(votos)) : '–'}
    </Dato>
  )
}

function useEsNuevo() {
  const visitaAnterior = useDatos((s) => s.visitaAnterior)
  const yoId = useDatos((s) => s.yoId)
  return (r: Registro) => !!visitaAnterior && r.creado_en > visitaAnterior && r.autor_id !== yoId
}

function Fila({ a, autor, nuevo, antes, titulo, datos }: { a: string; autor?: Miembro; nuevo: boolean; antes?: ReactNode; titulo: string; datos: ReactNode }) {
  return (
    <Link to={a} className="flex items-start gap-3 px-3.5 py-2.5 transition hover:bg-superficie-2/60 focus-visible:bg-superficie-2/60 focus-visible:outline-none sm:items-center sm:px-4">
      <span className="relative shrink-0">
        <Avatar miembro={autor} tamano={24} />
        {nuevo && <span title="Nuevo desde tu última visita" className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-coral ring-2 ring-superficie" />}
      </span>
      {antes && <span className="mt-1 flex shrink-0 sm:mt-0">{antes}</span>}
      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <span className="line-clamp-2 text-[15px] font-medium leading-snug sm:line-clamp-1 sm:flex-1">{titulo}</span>
        <span className="mt-1 flex items-center gap-3.5 sm:mt-0 sm:shrink-0 sm:gap-3">{datos}</span>
      </span>
    </Link>
  )
}

function LeyendaNuevo({ registros }: { registros: Registro[] }) {
  const esNuevo = useEsNuevo()
  const n = registros.filter(esNuevo).length
  if (!n) return null
  return (
    <p className="mb-3 flex items-center gap-2 text-xs text-tenue">
      <span className="size-2 rounded-full bg-coral" /> {plural(n, 'nueva', 'nuevas')} desde tu última visita
    </p>
  )
}

// ---------------------------------------------------------------- Oportunidades

export function ResumenOportunidades({ oportunidades, agrupar }: { oportunidades: Oportunidad[]; agrupar: AgruparOportunidades }) {
  const idx = useIndices()
  const miembros = useDatos((s) => s.miembros)
  const etiquetas = useDatos((s) => s.etiquetas)
  const esNuevo = useEsNuevo()

  const grupos = useMemo<Grupo<Oportunidad>[]>(() => {
    if (agrupar === 'etiqueta') return agruparPorEtiqueta(oportunidades, etiquetas)
    if (agrupar === 'autor') return agruparPorAutor(oportunidades, miembros)
    if (agrupar === 'tipo') {
      const grupos: Grupo<Oportunidad>[] = TIPOS_OPORTUNIDAD.map((t) => {
        const Icono = ICONO_TIPO_OPORTUNIDAD[t.valor]
        return { clave: t.valor, titulo: t.etiqueta, marca: <Icono className="size-4 text-coral" />, registros: oportunidades.filter((o) => o.tipo === t.valor) }
      })
      grupos.push({ clave: 'sin', titulo: 'Sin tipo', marca: <Radar className="size-4 opacity-50" />, registros: oportunidades.filter((o) => !o.tipo) })
      return grupos.filter((g) => g.registros.length)
    }
    return [{ clave: 'todos', titulo: '', registros: oportunidades }]
  }, [oportunidades, agrupar, etiquetas, miembros])

  return (
    <>
      <LeyendaNuevo registros={oportunidades} />
      <ListaAgrupada
        grupos={grupos}
        fila={(o) => {
          const marcas = idx.loVeo.get(o.id)?.n ?? 0
          const ideas = idx.vinculosDeOportunidad.get(o.id)?.length ?? 0
          const tipo = agrupar !== 'tipo' && o.tipo ? o.tipo : null
          const IconoTipo = tipo ? ICONO_TIPO_OPORTUNIDAD[tipo] : null
          return (
            <Fila
              a={`/oportunidad/${o.id}`}
              autor={o.autor_id ? miembros[o.autor_id] : undefined}
              nuevo={esNuevo(o)}
              titulo={o.titulo}
              antes={IconoTipo && (
                <span title={tipoOportunidadInfo(tipo)?.etiqueta} className="-mx-1 text-coral">
                  <IconoTipo className="size-4" />
                </span>
              )}
              datos={
                <>
                  <Estrellas votos={idx.votosOportunidad.get(o.id)} />
                  <Dato icono={Eye} apagado={!marcas} titulo={`${plural(marcas, 'miembro también lo ve', 'miembros también lo ven')}`}>{marcas}</Dato>
                  <Dato icono={Lightbulb} apagado={!ideas} titulo={plural(ideas, 'idea vinculada', 'ideas vinculadas')}>{ideas}</Dato>
                </>
              }
            />
          )
        }}
      />
    </>
  )
}

// ---------------------------------------------------------------- Ideas

export function ResumenIdeas({ ideas, agrupar }: { ideas: Idea[]; agrupar: AgruparIdeas }) {
  const idx = useIndices()
  const miembros = useDatos((s) => s.miembros)
  const etiquetas = useDatos((s) => s.etiquetas)
  const esNuevo = useEsNuevo()

  const grupos = useMemo<Grupo<Idea>[]>(() => {
    if (agrupar === 'etiqueta') return agruparPorEtiqueta(ideas, etiquetas)
    if (agrupar === 'autor') return agruparPorAutor(ideas, miembros)
    if (agrupar === 'estado')
      return ESTADOS.map((e) => ({
        clave: e.valor,
        titulo: e.etiqueta,
        marca: <span className="size-2.5 rounded-full" style={{ background: e.color }} />,
        registros: ideas.filter((i) => i.estado === e.valor),
      })).filter((g) => g.registros.length)
    return [{ clave: 'todos', titulo: '', registros: ideas }]
  }, [ideas, agrupar, etiquetas, miembros])

  return (
    <>
      <LeyendaNuevo registros={ideas} />
      <ListaAgrupada
        grupos={grupos}
        fila={(i) => {
          const interesados = idx.interes.get(i.id)?.n ?? 0
          const pasos = idx.pasosDeIdea.get(i.id) ?? []
          const hechos = pasos.filter((p) => p.hecho).length
          const estado = estadoInfo(i.estado)
          return (
            <Fila
              a={`/idea/${i.id}`}
              autor={i.autor_id ? miembros[i.autor_id] : undefined}
              nuevo={esNuevo(i)}
              titulo={i.titulo}
              antes={agrupar !== 'estado' && (
                <span title={estado.etiqueta} className="-mx-1 mt-[3px] size-2.5 rounded-full sm:mt-0" style={{ background: estado.color }} />
              )}
              datos={
                <>
                  <Estrellas votos={idx.votosIdea.get(i.id)} />
                  <Dato icono={Rocket} apagado={!interesados} titulo={plural(interesados, 'miembro interesado', 'miembros interesados')}>{interesados}</Dato>
                  <Dato icono={ListChecks} apagado={!pasos.length} titulo={pasos.length ? `${hechos} de ${pasos.length} pasos hechos` : 'Sin pasos'}>
                    {pasos.length ? `${hechos}/${pasos.length}` : '–'}
                  </Dato>
                </>
              }
            />
          )
        }}
      />
    </>
  )
}
