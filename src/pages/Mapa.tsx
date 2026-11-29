import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as d3 from 'd3'
import { ExternalLink, LayoutGrid, Lightbulb, Maximize2, Network, Radar, Target, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { activos, promedio, useIndices } from '../lib/indices'
import { useUI } from '../lib/ui'
import { decimal } from '../lib/formato'
import type { TipoRegistro } from '../lib/types'
import { Boton, Vacio } from '../components/ui'

type Modo = 'red' | 'cat' | 'pri'

interface Nodo {
  clave: string
  tipo: TipoRegistro
  id: string
  titulo: string
  cat: string
  estrellas: number
  votos: number
  apoyo: number
}
interface Arista { a: string; b: string }
interface Grupo { nombre: string; x: number; y: number; r: number; n: number }
type Posiciones = Map<string, [number, number]>

const COLOR: Record<TipoRegistro, string> = { oportunidad: '#FF6B5B', idea: '#14B8A6' }
const SIN_ETIQUETA = 'Sin etiqueta'
const radio = (n: Nodo) => 9 + Math.min(n.votos, 8) * 2.5

const MODOS: { valor: Modo; texto: string; corto: string; icono: LucideIcon; ayuda: string }[] = [
  { valor: 'red', texto: 'Red de vínculos', corto: 'Red', icono: Network, ayuda: 'Las líneas unen cada oportunidad con las ideas que la aprovechan. Los puntos sueltos aún no tienen vínculos.' },
  { valor: 'cat', texto: 'Por categoría', corto: 'Categorías', icono: LayoutGrid, ayuda: 'Agrupa todo por su primera etiqueta. Toca el nombre de una categoría para resaltarla.' },
  { valor: 'pri', texto: 'Prioridades', corto: 'Prioridades', icono: Target, ayuda: 'Más a la derecha: mejores estrellas. Más arriba: más apoyo ("lo veo" o interesados).' },
]

// ---------------------------------------------------------------- Cálculo de posiciones

/** Escalas del modo Prioridades (compartidas por el cálculo y el dibujo) */
function escalasPrioridad(w: number, h: number, maxApoyo: number) {
  return {
    x: d3.scaleLinear([1, 5], [100, w - 36]),
    y: d3.scaleLinear([0, maxApoyo], [h - 40, 56]),
  }
}

function simular(
  nodos: Nodo[], aristas: Arista[], w: number, h: number, modo: Modo, previas: Posiciones,
): { pos: Posiciones; grupos: Grupo[] } {
  const sim = nodos.map((n) => {
    const p = previas.get(n.clave)
    return { clave: n.clave, r: radio(n), x: p?.[0] ?? w / 2 + (Math.random() - 0.5) * 80, y: p?.[1] ?? h / 2 + (Math.random() - 0.5) * 80 }
  })
  const porClave = new Map(nodos.map((n) => [n.clave, n]))
  const f = d3.forceSimulation(sim).stop().force('choque', d3.forceCollide<(typeof sim)[number]>((d) => d.r + 4))
  let grupos: Grupo[] = []

  if (modo === 'red') {
    f.force('vinculos', d3.forceLink<(typeof sim)[number], { source: string; target: string }>(aristas.map((a) => ({ source: a.a, target: a.b }))).id((d) => d.clave).distance(62).strength(0.8))
      .force('carga', d3.forceManyBody().strength(-110))
      .force('x', d3.forceX(w / 2).strength(0.06))
      .force('y', d3.forceY(h / 2).strength(0.08))
  } else if (modo === 'cat') {
    const conteo = d3.rollup(nodos, (v) => v.length, (n) => n.cat)
    const cats = [...conteo.keys()].sort((a, b) => (conteo.get(b) ?? 0) - (conteo.get(a) ?? 0) || a.localeCompare(b, 'es'))
    const cols = Math.max(1, Math.round(Math.sqrt((cats.length * w) / h)))
    const filas = Math.ceil(cats.length / cols)
    const centro = new Map(cats.map((c, i) => [c, [((i % cols) + 0.5) * (w / cols), (Math.floor(i / cols) + 0.5) * (h / filas) + 12] as [number, number]]))
    f.force('x', d3.forceX<(typeof sim)[number]>((d) => centro.get(porClave.get(d.clave)!.cat)![0]).strength(0.35))
      .force('y', d3.forceY<(typeof sim)[number]>((d) => centro.get(porClave.get(d.clave)!.cat)![1]).strength(0.35))
    grupos = cats.map((c) => ({ nombre: c, x: centro.get(c)![0], y: centro.get(c)![1], r: 0, n: conteo.get(c) ?? 0 }))
  } else {
    const { x, y } = escalasPrioridad(w, h, Math.max(4, ...nodos.map((n) => n.apoyo)))
    f.force('x', d3.forceX<(typeof sim)[number]>((d) => { const n = porClave.get(d.clave)!; return n.votos ? x(n.estrellas) : 48 }).strength(0.7))
      .force('y', d3.forceY<(typeof sim)[number]>((d) => y(porClave.get(d.clave)!.apoyo)).strength(0.7))
  }

  f.tick(320)

  // En la red, estira el dibujo para que ocupe todo el espacio disponible
  if (modo === 'red' && sim.length > 1) {
    const margen = 44
    const minX = d3.min(sim, (d) => (d.x ?? 0) - d.r)!, maxX = d3.max(sim, (d) => (d.x ?? 0) + d.r)!
    const minY = d3.min(sim, (d) => (d.y ?? 0) - d.r)!, maxY = d3.max(sim, (d) => (d.y ?? 0) + d.r)!
    const escala = Math.min((w - margen * 2) / Math.max(1, maxX - minX), (h - margen * 2) / Math.max(1, maxY - minY), 2.6)
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
    for (const d of sim) {
      d.x = w / 2 + ((d.x ?? cx) - cx) * escala
      d.y = h / 2 + ((d.y ?? cy) - cy) * escala
    }
  }

  const pos: Posiciones = new Map()
  for (const d of sim) {
    pos.set(d.clave, [Math.max(d.r + 6, Math.min(w - d.r - 6, d.x ?? w / 2)), Math.max(d.r + 6, Math.min(h - d.r - 6, d.y ?? h / 2))])
  }
  // Radio de cada grupo según dónde quedaron sus puntos
  grupos = grupos.map((g) => {
    let r = 34
    for (const n of nodos) if (n.cat === g.nombre) {
      const [px, py] = pos.get(n.clave)!
      r = Math.max(r, Math.hypot(px - g.x, py - g.y) + radio(n) + 10)
    }
    return { ...g, r }
  })
  return { pos, grupos }
}

// ---------------------------------------------------------------- Vista

export function Mapa() {
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const etiquetas = useDatos((s) => s.etiquetas)
  const idx = useIndices()
  const navegar = useNavigate()
  const abrirCrear = useUI((s) => s.abrirCrear)

  const [modo, setModo] = useState<Modo>('red')
  const [sel, setSel] = useState<string | null>(null)
  const [catSel, setCatSel] = useState<string | null>(null)
  const [tam, setTam] = useState({ w: 800, h: 500 })
  const contRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const previas = useRef<Record<Modo, Posiciones>>({ red: new Map(), cat: new Map(), pri: new Map() })

  // Tamaño según el ancho disponible (más alto en el celular)
  useEffect(() => {
    const el = contRef.current
    if (!el) return
    const medir = () => {
      const w = Math.round(el.clientWidth)
      const h = w < 640 ? Math.round(w * 1.25) : Math.round(Math.max(440, Math.min(640, w * 0.6)))
      setTam((t) => (t.w === w && t.h === h ? t : { w, h }))
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { nodos, aristas } = useMemo(() => {
    const categoria = (ids: string[]) => ids.map((i) => etiquetas[i]?.nombre).find(Boolean) ?? SIN_ETIQUETA
    const ns: Nodo[] = [
      ...activos(oportunidades).map((o) => {
        const v = idx.votosOportunidad.get(o.id)
        return { clave: `oportunidad:${o.id}`, tipo: 'oportunidad' as const, id: o.id, titulo: o.titulo, cat: categoria(o.etiquetas), estrellas: promedio(v), votos: v?.n ?? 0, apoyo: idx.loVeo.get(o.id)?.n ?? 0 }
      }),
      ...activos(ideas).map((i) => {
        const v = idx.votosIdea.get(i.id)
        return { clave: `idea:${i.id}`, tipo: 'idea' as const, id: i.id, titulo: i.titulo, cat: categoria(i.etiquetas), estrellas: promedio(v), votos: v?.n ?? 0, apoyo: idx.interes.get(i.id)?.n ?? 0 }
      }),
    ]
    const as: Arista[] = []
    for (const lista of idx.vinculosDeOportunidad.values()) for (const v of lista) as.push({ a: `oportunidad:${v.oportunidad_id}`, b: `idea:${v.idea_id}` })
    return { nodos: ns, aristas: as }
  }, [oportunidades, ideas, etiquetas, idx])

  const porClave = useMemo(() => new Map(nodos.map((n) => [n.clave, n])), [nodos])
  const vecinos = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const a of aristas) {
      m.set(a.a, [...(m.get(a.a) ?? []), a.b])
      m.set(a.b, [...(m.get(a.b) ?? []), a.a])
    }
    return m
  }, [aristas])

  const disposicion = useMemo(() => {
    const r = simular(nodos, aristas, tam.w, tam.h, modo, previas.current[modo])
    previas.current[modo] = r.pos
    return r
  }, [nodos, aristas, tam, modo])

  // Si lo seleccionado desaparece (papelera), limpiar
  useEffect(() => {
    if (sel && !porClave.has(sel)) setSel(null)
  }, [sel, porClave])

  // Zoom: botones, rueda con Ctrl y pellizco con dos dedos (un dedo sigue desplazando la página)
  useEffect(() => {
    if (!svgRef.current) return
    const svg = d3.select(svgRef.current)
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.6, 4])
      .filter((e: Event) => {
        if (e.type === 'wheel') return (e as WheelEvent).ctrlKey || (e as WheelEvent).metaKey
        if (e.type.startsWith('touch')) return (e as TouchEvent).touches.length >= 2
        return !(e as MouseEvent).button
      })
      .on('zoom', (e) => svg.select('#vista').attr('transform', e.transform.toString()))
    svg.call(zoom).on('dblclick.zoom', null).style('touch-action', 'pan-y')
    zoomRef.current = zoom
  }, [])

  // Dibujo y animación
  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return
    const svg = d3.select(svgEl)
    const { pos, grupos } = disposicion
    const dur = 850
    const ease = d3.easeCubicInOut
    const activos_ = sel ? new Set([sel, ...(vecinos.get(sel) ?? [])]) : catSel ? new Set(nodos.filter((n) => n.cat === catSel).map((n) => n.clave)) : null

    // Fondo según el modo
    const fondo = svg.select<SVGGElement>('#fondo')
    fondo.selectAll('*').remove()
    if (modo === 'cat') {
      for (const g of grupos) {
        const activo = catSel === g.nombre
        const grupo = fondo.append('g').style('cursor', 'pointer').on('click', (e) => {
          e.stopPropagation()
          setSel(null)
          setCatSel((c) => (c === g.nombre ? null : g.nombre))
        })
        grupo.append('circle').attr('cx', g.x).attr('cy', g.y).attr('r', g.r)
          .attr('fill', activo ? 'rgba(124,92,255,0.08)' : 'transparent')
          .attr('stroke', activo ? '#7C5CFF' : '#9A9CAB').attr('stroke-opacity', activo ? 0.9 : 0.4)
          .attr('stroke-width', activo ? 2 : 1).attr('stroke-dasharray', activo ? null : '4 5')
          .style('opacity', 0).transition().delay(dur * 0.5).duration(400).style('opacity', 1)
        grupo.append('text').attr('x', g.x).attr('y', g.y - g.r - 6).attr('text-anchor', 'middle')
          .attr('font-size', 13).attr('font-weight', activo ? 700 : 500).style('fill', 'var(--texto)')
          .text(`${g.nombre} · ${g.n}`)
          .style('opacity', 0).transition().delay(dur * 0.5).duration(400).style('opacity', 1)
      }
    } else if (modo === 'pri') {
      const maxApoyo = Math.max(4, ...nodos.map((n) => n.apoyo))
      const { x, y } = escalasPrioridad(tam.w, tam.h, maxApoyo)
      const linea = (x1: number, y1: number, x2: number, y2: number) =>
        fondo.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', '#9A9CAB').attr('stroke-opacity', 0.45).attr('stroke-dasharray', '4 5')
      const texto = (t: string, px: number, py: number, anchor: string, opts: { size?: number; peso?: number; opacidad?: number; rot?: boolean } = {}) =>
        fondo.append('text').attr('x', px).attr('y', py).attr('text-anchor', anchor).attr('font-size', opts.size ?? 12)
          .attr('font-weight', opts.peso ?? 500).attr('transform', opts.rot ? `rotate(-90 ${px} ${py})` : null)
          .style('fill', 'var(--tenue)').style('opacity', opts.opacidad ?? 1).text(t)
      const medio = y(maxApoyo / 2)
      const derecha = tam.w - 60 // deja libre la esquina de los botones de zoom
      linea(x(3.5), 18, x(3.5), tam.h - 22)
      linea(76, medio, tam.w - 16, medio)
      linea(76, 18, 76, tam.h - 22)
      texto('Sin votos', 40, 34, 'middle', { size: 11 })
      texto('Prioridad alta', derecha, 34, 'end', { peso: 700, size: 13 })
      texto('Mucho apoyo, pocas estrellas', 88, 34, 'start', { opacidad: 0.8 })
      texto('Buenas estrellas, poco apoyo', derecha, medio + 20, 'end', { opacidad: 0.8 })
      texto('Por explorar', 88, medio + 20, 'start', { opacidad: 0.8 })
      texto('Estrellas →', (tam.w + 100) / 2, tam.h - 8, 'middle', { size: 11 })
      texto('Apoyo →', 14, (tam.h + 40) / 2, 'middle', { size: 11, rot: true })
    }

    // Líneas de vínculos
    const lineas = svg.select<SVGGElement>('#aristas').selectAll<SVGLineElement, Arista>('line')
      .data(aristas, (a) => `${a.a}|${a.b}`)
      .join(
        (enter) => enter.append('line').attr('stroke', '#8B8FA3').attr('stroke-width', 1.6).attr('stroke-linecap', 'round')
          .attr('x1', (a) => pos.get(a.a)?.[0] ?? 0).attr('y1', (a) => pos.get(a.a)?.[1] ?? 0)
          .attr('x2', (a) => pos.get(a.b)?.[0] ?? 0).attr('y2', (a) => pos.get(a.b)?.[1] ?? 0)
          .style('opacity', 0),
      )
    lineas.transition().duration(dur).ease(ease)
      .attr('x1', (a) => pos.get(a.a)?.[0] ?? 0).attr('y1', (a) => pos.get(a.a)?.[1] ?? 0)
      .attr('x2', (a) => pos.get(a.b)?.[0] ?? 0).attr('y2', (a) => pos.get(a.b)?.[1] ?? 0)
      .style('opacity', (a) => {
        const base = modo === 'red' ? 0.5 : modo === 'cat' ? 0.18 : 0
        if (sel) return a.a === sel || a.b === sel ? 0.95 : base * 0.25
        if (catSel) return porClave.get(a.a)?.cat === catSel || porClave.get(a.b)?.cat === catSel ? 0.55 : base * 0.25
        return base
      })

    // Puntos
    const puntos = svg.select<SVGGElement>('#nodos').selectAll<SVGGElement, Nodo>('g.punto')
      .data(nodos, (n) => n.clave)
      .join(
        (enter) => {
          const g = enter.append('g').attr('class', 'punto').style('cursor', 'pointer')
            .attr('transform', (n) => `translate(${pos.get(n.clave)?.join(',')})`)
          g.append('circle').attr('r', 0).attr('stroke', 'var(--superficie)').attr('stroke-width', 2)
          g.append('title')
          return g
        },
      )
      .on('click', (e, n) => {
        e.stopPropagation()
        setCatSel(null)
        setSel((s) => (s === n.clave ? null : n.clave))
      })
    puntos.select('title').text((n) => n.titulo)
    puntos.transition().duration(dur).ease(ease).attr('transform', (n) => `translate(${pos.get(n.clave)?.join(',')})`)
    puntos.select('circle')
      .attr('fill', (n) => COLOR[n.tipo])
      .transition().duration(400)
      .attr('r', (n) => radio(n))
      .attr('stroke', (n) => (n.clave === sel ? 'var(--texto)' : 'var(--superficie)'))
      .attr('stroke-width', (n) => (n.clave === sel ? 3 : 2))
      .style('opacity', (n) => (!activos_ || activos_.has(n.clave) ? 1 : 0.15))

    // Nombres de lo seleccionado
    const etiquetasG = svg.select<SVGGElement>('#etiquetas')
    etiquetasG.selectAll('*').remove()
    if (activos_) {
      for (const clave of activos_) {
        const n = porClave.get(clave)
        const p = pos.get(clave)
        if (!n || !p) continue
        etiquetasG.append('text').attr('x', p[0]).attr('y', p[1] + radio(n) + 14).attr('text-anchor', 'middle')
          .attr('font-size', 12).attr('font-weight', clave === sel ? 700 : 500)
          .style('fill', 'var(--texto)').style('paint-order', 'stroke').style('stroke', 'var(--superficie)').style('stroke-width', 4)
          .style('pointer-events', 'none')
          .text(n.titulo.length > 28 ? `${n.titulo.slice(0, 27)}…` : n.titulo)
          .style('opacity', 0).transition().delay(dur * 0.7).duration(300).style('opacity', 1)
      }
    }
  }, [disposicion, aristas, nodos, sel, catSel, modo, vecinos, porClave, tam])

  const zoomPor = (k: number) => {
    if (svgRef.current && zoomRef.current) d3.select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy, k)
  }
  const zoomInicial = () => {
    if (svgRef.current && zoomRef.current) d3.select(svgRef.current).transition().duration(400).call(zoomRef.current.transform, d3.zoomIdentity)
  }

  if (!nodos.length) {
    return (
      <Vacio icono={Network} titulo="El mapa se llena con sus aportes" texto="Cuando haya oportunidades e ideas, aquí verás cómo se conectan, en qué categorías se concentran y cuáles priorizar.">
        <Boton variante="coral" icono={Radar} onClick={() => abrirCrear('oportunidad')}>Registrar una oportunidad</Boton>
      </Vacio>
    )
  }

  const seleccionado = sel ? porClave.get(sel) : undefined
  const ayuda = MODOS.find((m) => m.valor === modo)!.ayuda

  return (
    <div className="animate-entrar">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Mapa</h1>
          <p className="mt-1 text-sm text-tenue">{ayuda}</p>
        </div>
        <div className="flex items-center gap-3 text-xs text-tenue">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-coral" />Oportunidad</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-turquesa" />Idea</span>
          <span>Tamaño = votos</span>
        </div>
      </div>

      <div className="mb-3 flex gap-1 rounded-2xl bg-superficie-2 p-1">
        {MODOS.map(({ valor, texto, corto, icono: Icono }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={modo === valor}
            onClick={() => { setModo(valor); setCatSel(null) }}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-medium transition ${
              modo === valor ? 'bg-superficie text-texto shadow-suave' : 'text-tenue hover:text-texto'
            }`}
          >
            <Icono className="hidden size-4 shrink-0 sm:block" />
            <span className="truncate sm:hidden">{corto}</span>
            <span className="hidden truncate sm:inline">{texto}</span>
          </button>
        ))}
      </div>

      <div ref={contRef} className="relative">
        <svg
          ref={svgRef}
          width={tam.w}
          height={tam.h}
          viewBox={`0 0 ${tam.w} ${tam.h}`}
          className="block w-full select-none rounded-2xl border border-borde bg-superficie shadow-suave"
          onClick={() => { setSel(null); setCatSel(null) }}
          role="img"
          aria-label="Mapa de oportunidades e ideas"
        >
          <g id="vista">
            <g id="fondo" />
            <g id="aristas" />
            <g id="nodos" />
            <g id="etiquetas" />
          </g>
        </svg>
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-borde bg-superficie shadow-suave">
          <button type="button" aria-label="Acercar" onClick={() => zoomPor(1.4)} className="p-2 text-tenue hover:bg-superficie-2 hover:text-texto"><ZoomIn className="size-4" /></button>
          <button type="button" aria-label="Alejar" onClick={() => zoomPor(1 / 1.4)} className="border-t border-borde p-2 text-tenue hover:bg-superficie-2 hover:text-texto"><ZoomOut className="size-4" /></button>
          <button type="button" aria-label="Ver todo" onClick={zoomInicial} className="border-t border-borde p-2 text-tenue hover:bg-superficie-2 hover:text-texto"><Maximize2 className="size-4" /></button>
        </div>
      </div>

      {/* Panel de detalle */}
      <div className="tarjeta mt-3 min-h-24 p-4">
        {seleccionado ? (
          <PanelNodo nodo={seleccionado} vecinos={(vecinos.get(seleccionado.clave) ?? []).map((c) => porClave.get(c)!).filter(Boolean)} onElegir={setSel} onAbrir={() => navegar(`/${seleccionado.tipo}/${seleccionado.id}`)} />
        ) : catSel ? (
          <PanelCategoria nombre={catSel} nodos={nodos.filter((n) => n.cat === catSel)} onElegir={(c) => { setCatSel(null); setSel(c) }} />
        ) : (
          <p className="text-sm text-tenue">
            Toca un punto para ver sus vínculos{modo === 'cat' ? ', o el nombre de una categoría para resaltarla' : ''}. Para acercar, usa los botones, Ctrl + rueda o dos dedos.
          </p>
        )}
      </div>
    </div>
  )
}

function Chip({ nodo }: { nodo: Nodo }) {
  const esO = nodo.tipo === 'oportunidad'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${esO ? 'bg-coral/12 text-coral-fuerte dark:text-coral' : 'bg-turquesa/12 text-turquesa-fuerte dark:text-turquesa'}`}>
      {esO ? <Radar className="size-3" /> : <Lightbulb className="size-3" />}
      {esO ? 'Oportunidad' : 'Idea'}
    </span>
  )
}

function PanelNodo({ nodo, vecinos, onElegir, onAbrir }: { nodo: Nodo; vecinos: Nodo[]; onElegir: (c: string) => void; onAbrir: () => void }) {
  const esO = nodo.tipo === 'oportunidad'
  return (
    <div className="animate-entrar">
      <div className="flex flex-wrap items-center gap-2 text-xs text-tenue">
        <Chip nodo={nodo} />
        <span className="rounded-full bg-superficie-2 px-2 py-0.5">{nodo.cat}</span>
        <span className="tabular-nums">
          ★ {nodo.votos ? decimal(nodo.estrellas) : '–'} · {nodo.votos} {nodo.votos === 1 ? 'voto' : 'votos'} · {nodo.apoyo} {esO ? 'lo ven' : 'interesados'}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold leading-snug">{nodo.titulo}</h2>
        <Boton tamano="sm" icono={ExternalLink} onClick={onAbrir}>Abrir ficha</Boton>
      </div>
      <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wide text-tenue">
        {esO ? 'Ideas para aprovecharla' : 'Oportunidades que aprovecha'}
      </p>
      {vecinos.length ? (
        <div className="flex flex-wrap gap-1.5">
          {vecinos.map((v) => (
            <button key={v.clave} type="button" onClick={() => onElegir(v.clave)} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-borde px-2.5 py-1 text-sm transition hover:bg-superficie-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: COLOR[v.tipo] }} />
              <span className="truncate">{v.titulo}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-tenue">Todavía ninguna. Ábrela para vincular.</p>
      )}
    </div>
  )
}

function PanelCategoria({ nombre, nodos, onElegir }: { nombre: string; nodos: Nodo[]; onElegir: (c: string) => void }) {
  const o = nodos.filter((n) => n.tipo === 'oportunidad').length
  const i = nodos.length - o
  return (
    <div className="animate-entrar">
      <h2 className="text-lg font-semibold">{nombre}</h2>
      <p className="mt-0.5 text-sm text-tenue">
        {o} {o === 1 ? 'oportunidad' : 'oportunidades'} y {i} {i === 1 ? 'idea' : 'ideas'}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {nodos.map((v) => (
          <button key={v.clave} type="button" onClick={() => onElegir(v.clave)} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-borde px-2.5 py-1 text-sm transition hover:bg-superficie-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: COLOR[v.tipo] }} />
            <span className="truncate">{v.titulo}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
