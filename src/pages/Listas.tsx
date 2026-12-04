import { useMemo } from 'react'
import { Columns3, LayoutGrid, Lightbulb, Radar, Rows3, SearchX } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { activos, compararRanking, useIndices } from '../lib/indices'
import { useUI } from '../lib/ui'
import { ESTADOS, TIPOS_OPORTUNIDAD, normalizar } from '../lib/formato'
import type { Idea, Oportunidad } from '../lib/types'
import { AvisoFiltros, BarraFiltros, Pildora, useFiltros } from '../components/Filtros'
import { ICONO_TIPO_OPORTUNIDAD, TarjetaIdea, TarjetaOportunidad } from '../components/Tarjetas'
import { Boton, Encabezado, Vacio } from '../components/ui'
import { Tablero } from '../components/Tablero'
import {
  AGRUPAR_IDEAS, AGRUPAR_OPORTUNIDADES, ResumenIdeas, ResumenOportunidades, Segmentos, SelectorAgrupar, useGuardado,
  type OpcionSegmento,
} from '../components/Resumen'

/** Vista elegida: la de la dirección (si viene en un enlace) o la última que usó en este dispositivo */
function useVista<T extends string>(clave: string, validas: readonly T[]): [T, (v: T) => void] {
  const f = useFiltros()
  const [guardada, guardar] = useGuardado(clave, validas)
  const vista = validas.find((v) => v === f.vista) ?? guardada
  const cambiar = (v: T) => {
    guardar(v)
    f.cambiar('vista', v === validas[0] ? null : v)
  }
  return [vista, cambiar]
}

const VISTA_TARJETAS = { valor: 'tarjetas', texto: 'Tarjetas', icono: LayoutGrid } as const
const VISTA_RESUMEN = { valor: 'resumen', texto: 'Resumen', icono: Rows3 } as const

function contarEtiquetas(registros: (Oportunidad | Idea)[]) {
  const m = new Map<string, number>()
  for (const r of registros) for (const id of r.etiquetas) m.set(id, (m.get(id) ?? 0) + 1)
  return m
}

function useCoincideTexto() {
  const etiquetas = useDatos((s) => s.etiquetas)
  return (r: Oportunidad | Idea, q: string) => {
    const terminos = normalizar(q).split(/\s+/).filter(Boolean)
    if (!terminos.length) return true
    const texto = normalizar(
      [r.titulo, r.descripcion, ...r.etiquetas.map((id) => etiquetas[id]?.nombre),
        'a_quien_afecta' in r ? r.a_quien_afecta : '', 'ejemplo' in r ? r.ejemplo : ''].join(' '),
    )
    return terminos.every((t) => texto.includes(t))
  }
}

// ---------------------------------------------------------------- Oportunidades

const ORDEN_OPORTUNIDADES = [
  { valor: 'ranking', texto: 'Más relevantes' },
  { valor: 'loveo', texto: 'Más "lo veo"' },
  { valor: 'recientes', texto: 'Más recientes' },
  { valor: 'ideas', texto: 'Más ideas' },
  { valor: 'sin-ideas', texto: 'Sin ideas aún' },
]

export function ListaOportunidades() {
  const mapa = useDatos((s) => s.oportunidades)
  const idx = useIndices()
  const f = useFiltros()
  const abrirCrear = useUI((s) => s.abrirCrear)
  const coincide = useCoincideTexto()
  const [vista, cambiarVista] = useVista('nexo-vista-oportunidades', ['tarjetas', 'resumen'] as const)
  const [agrupar, cambiarAgrupar] = useGuardado('nexo-agrupar-oportunidades', AGRUPAR_OPORTUNIDADES)

  const todas = useMemo(() => activos(mapa), [mapa])
  const porTipo = useMemo(() => {
    const m = new Map<string, number>()
    for (const o of todas) if (o.tipo) m.set(o.tipo, (m.get(o.tipo) ?? 0) + 1)
    return m
  }, [todas])

  const visibles = useMemo(() => {
    const nIdeas = (o: Oportunidad) => idx.vinculosDeOportunidad.get(o.id)?.length ?? 0
    let lista = todas.filter(
      (o) =>
        (!f.etiqueta || o.etiquetas.includes(f.etiqueta)) &&
        (!f.autor || o.autor_id === f.autor) &&
        (!f.tipo || o.tipo === f.tipo) &&
        coincide(o, f.q),
    )
    const orden = f.orden ?? 'ranking'
    if (orden === 'sin-ideas') lista = lista.filter((o) => nIdeas(o) === 0)
    const recientes = (a: Oportunidad, b: Oportunidad) => b.creado_en.localeCompare(a.creado_en)
    return lista.sort((a, b) => {
      if (orden === 'recientes') return recientes(a, b)
      if (orden === 'loveo') return (idx.loVeo.get(b.id)?.n ?? 0) - (idx.loVeo.get(a.id)?.n ?? 0) || recientes(a, b)
      if (orden === 'ideas') return nIdeas(b) - nIdeas(a) || recientes(a, b)
      return compararRanking(idx.votosOportunidad.get(a.id), idx.votosOportunidad.get(b.id)) || recientes(a, b)
    })
  }, [todas, idx, f.etiqueta, f.autor, f.tipo, f.q, f.orden, coincide])

  return (
    <div className="animate-entrar">
      <Encabezado titulo="Oportunidades" subtitulo="Dolores, necesidades y oportunidades de negocio que detectamos.">
        <div className="flex items-center gap-2">
          {todas.length > 0 && (
            <Segmentos etiqueta="Vista" opciones={[VISTA_TARJETAS, VISTA_RESUMEN]} valor={vista} onCambiar={cambiarVista} />
          )}
          <span className="hidden sm:block">
            <Boton variante="coral" icono={Radar} onClick={() => abrirCrear('oportunidad')}>
              Nueva oportunidad
            </Boton>
          </span>
        </div>
      </Encabezado>
      {todas.length === 0 ? (
        <Vacio icono={Radar} color="coral" titulo="Aún no hay oportunidades" texto="Registra algo que te complique la vida, una necesidad que veas en otros o un negocio posible.">
          <Boton variante="coral" icono={Radar} onClick={() => abrirCrear('oportunidad')}>
            Registra la primera oportunidad
          </Boton>
        </Vacio>
      ) : (
        <>
          {porTipo.size > 0 && (
            <div className="sin-barra -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
              <Pildora activa={!f.tipo} onClick={() => f.cambiar('tipo', null)}>
                Todos los tipos
              </Pildora>
              {TIPOS_OPORTUNIDAD.filter((t) => porTipo.get(t.valor)).map((t) => {
                const Icono = ICONO_TIPO_OPORTUNIDAD[t.valor]
                return (
                  <Pildora key={t.valor} activa={f.tipo === t.valor} onClick={() => f.cambiar('tipo', f.tipo === t.valor ? null : t.valor)}>
                    <Icono className="size-3.5" /> {t.etiqueta} <span className="opacity-60">{porTipo.get(t.valor)}</span>
                  </Pildora>
                )
              })}
            </div>
          )}
          <BarraFiltros ordenes={ORDEN_OPORTUNIDADES} etiquetasUsadas={contarEtiquetas(todas)} placeholder="Filtrar oportunidades…" />
          <AvisoFiltros total={todas.length} visibles={visibles.length} />
          {vista === 'resumen' && visibles.length > 0 && (
            <SelectorAgrupar opciones={AGRUPAR_OPORTUNIDADES} valor={agrupar} onCambiar={cambiarAgrupar} />
          )}
          {!visibles.length ? (
            <Vacio icono={SearchX} titulo="Nada coincide con estos filtros" texto="Prueba con otra palabra o quita los filtros." />
          ) : vista === 'resumen' ? (
            <ResumenOportunidades oportunidades={visibles} agrupar={agrupar} />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibles.map((o) => (
                <TarjetaOportunidad key={o.id} oportunidad={o} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Ideas

const ORDEN_IDEAS = [
  { valor: 'ranking', texto: 'Más potencial' },
  { valor: 'interes', texto: 'Más interesados' },
  { valor: 'recientes', texto: 'Más recientes' },
  { valor: 'oportunidades', texto: 'Aprovechan más oportunidades' },
]

const VISTAS_IDEAS: OpcionSegmento<'tarjetas' | 'tablero' | 'resumen'>[] = [
  VISTA_TARJETAS,
  { valor: 'tablero', texto: 'Tablero', icono: Columns3 },
  VISTA_RESUMEN,
]

export function ListaIdeas() {
  const mapa = useDatos((s) => s.ideas)
  const idx = useIndices()
  const f = useFiltros()
  const [vista, cambiarVista] = useVista('nexo-vista-ideas', ['tarjetas', 'tablero', 'resumen'] as const)
  const [agrupar, cambiarAgrupar] = useGuardado('nexo-agrupar-ideas', AGRUPAR_IDEAS)
  const tablero = vista === 'tablero'
  const abrirCrear = useUI((s) => s.abrirCrear)
  const coincide = useCoincideTexto()

  const todas = useMemo(() => activos(mapa), [mapa])
  const porEstado = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of todas) m.set(i.estado, (m.get(i.estado) ?? 0) + 1)
    return m
  }, [todas])

  const visibles = useMemo(() => {
    const nOport = (i: Idea) => idx.vinculosDeIdea.get(i.id)?.length ?? 0
    const lista = todas.filter(
      (i) =>
        (!f.etiqueta || i.etiquetas.includes(f.etiqueta)) &&
        (!f.autor || i.autor_id === f.autor) &&
        (tablero || !f.estado || i.estado === f.estado) &&
        coincide(i, f.q),
    )
    const orden = f.orden ?? 'ranking'
    const recientes = (a: Idea, b: Idea) => b.creado_en.localeCompare(a.creado_en)
    return lista.sort((a, b) => {
      if (orden === 'recientes') return recientes(a, b)
      if (orden === 'interes') return (idx.interes.get(b.id)?.n ?? 0) - (idx.interes.get(a.id)?.n ?? 0) || recientes(a, b)
      if (orden === 'oportunidades') return nOport(b) - nOport(a) || recientes(a, b)
      return compararRanking(idx.votosIdea.get(a.id), idx.votosIdea.get(b.id)) || recientes(a, b)
    })
  }, [todas, idx, f.etiqueta, f.autor, f.estado, f.q, f.orden, coincide, tablero])

  return (
    <div className="animate-entrar">
      <Encabezado titulo="Ideas" subtitulo="Apps, sistemas, servicios, negocios y proyectos para aprovechar esas oportunidades.">
        <div className="flex items-center gap-2">
          {todas.length > 0 && (
            <Segmentos etiqueta="Vista" opciones={VISTAS_IDEAS} valor={vista} onCambiar={cambiarVista} />
          )}
          <span className="hidden sm:block">
            <Boton variante="turquesa" icono={Lightbulb} onClick={() => abrirCrear('idea')}>
              Nueva idea
            </Boton>
          </span>
        </div>
      </Encabezado>
      {todas.length === 0 ? (
        <Vacio icono={Lightbulb} color="turquesa" titulo="Aún no hay ideas" texto="¿Se te ocurre una app, sistema, negocio o proyecto para aprovechar alguna oportunidad?">
          <Boton variante="turquesa" icono={Lightbulb} onClick={() => abrirCrear('idea')}>
            Propón la primera idea
          </Boton>
        </Vacio>
      ) : (
        <>
          {!tablero && <div className="sin-barra -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
            <Pildora activa={!f.estado} onClick={() => f.cambiar('estado', null)}>
              Todos los estados
            </Pildora>
            {ESTADOS.filter((e) => porEstado.get(e.valor)).map((e) => (
              <Pildora
                key={e.valor}
                activa={f.estado === e.valor}
                color={e.color}
                onClick={() => f.cambiar('estado', f.estado === e.valor ? null : e.valor)}
              >
                {e.etiqueta} <span className="opacity-70">{porEstado.get(e.valor)}</span>
              </Pildora>
            ))}
          </div>}
          <BarraFiltros ordenes={ORDEN_IDEAS} etiquetasUsadas={contarEtiquetas(todas)} placeholder="Filtrar ideas…" />
          <AvisoFiltros total={todas.length} visibles={visibles.length} />
          {vista === 'resumen' && visibles.length > 0 && (
            <SelectorAgrupar opciones={AGRUPAR_IDEAS} valor={agrupar} onCambiar={cambiarAgrupar} />
          )}
          {tablero ? (
            <Tablero ideas={visibles} />
          ) : vista === 'resumen' && visibles.length ? (
            <ResumenIdeas ideas={visibles} agrupar={agrupar} />
          ) : visibles.length ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibles.map((i) => (
                <TarjetaIdea key={i.id} idea={i} />
              ))}
            </div>
          ) : (
            <Vacio icono={SearchX} titulo="Nada coincide con estos filtros" texto="Prueba con otra palabra o quita los filtros." />
          )}
        </>
      )}
    </div>
  )
}
