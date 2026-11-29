import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Lightbulb, Radar, Search, Tag, X } from 'lucide-react'
import { useUI } from '../lib/ui'
import { useDatos } from '../lib/datos'
import { activos } from '../lib/indices'
import { normalizar } from '../lib/formato'
import type { Etiqueta, Idea, Oportunidad } from '../lib/types'

type Resultado =
  | { tipo: 'oportunidad'; r: Oportunidad }
  | { tipo: 'idea'; r: Idea }
  | { tipo: 'etiqueta'; e: Etiqueta }

/** Búsqueda global (Ctrl+K o la lupa de arriba) */
export function Buscador() {
  const abierto = useUI((s) => s.buscar)
  const cerrar = useUI((s) => s.cerrarBuscar)
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const etiquetas = useDatos((s) => s.etiquetas)
  const navegar = useNavigate()
  const [q, setQ] = useState('')
  const [marcado, setMarcado] = useState(0)

  useEffect(() => {
    if (abierto) {
      setQ('')
      setMarcado(0)
    }
  }, [abierto])

  const resultados = useMemo<Resultado[]>(() => {
    const terminos = normalizar(q).split(/\s+/).filter(Boolean)
    if (!terminos.length) return []
    const coincide = (texto: string) => {
      const n = normalizar(texto)
      return terminos.every((t) => n.includes(t))
    }
    const textoDe = (r: Oportunidad | Idea) =>
      [r.titulo, r.descripcion, ...r.etiquetas.map((id) => etiquetas[id]?.nombre)].join(' ')
    const porTitulo = (a: { titulo: string }, b: { titulo: string }) =>
      Number(coincide(b.titulo)) - Number(coincide(a.titulo))
    const os = activos(oportunidades).filter((r) => coincide(textoDe(r))).sort(porTitulo).slice(0, 6)
    const is = activos(ideas).filter((r) => coincide(textoDe(r))).sort(porTitulo).slice(0, 6)
    const es = Object.values(etiquetas).filter((e) => coincide(e.nombre)).slice(0, 4)
    return [
      ...os.map((r) => ({ tipo: 'oportunidad' as const, r })),
      ...is.map((r) => ({ tipo: 'idea' as const, r })),
      ...es.map((e) => ({ tipo: 'etiqueta' as const, e })),
    ]
  }, [q, oportunidades, ideas, etiquetas])

  const ir = (res: Resultado) => {
    cerrar()
    if (res.tipo === 'etiqueta') navegar(`/oportunidades?etiqueta=${res.e.id}`)
    else navegar(`/${res.tipo}/${res.r.id}`)
  }

  useEffect(() => {
    if (!abierto) return
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierto, cerrar])

  if (!abierto) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center sm:items-start sm:p-4 sm:pt-[12vh]">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-aparecer" onClick={cerrar} />
      <div className="relative flex h-full w-full flex-col bg-superficie shadow-elevada animate-entrar sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-borde px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:pt-3">
          <Search className="size-5 shrink-0 text-tenue" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setMarcado(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setMarcado((m) => Math.min(m + 1, resultados.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setMarcado((m) => Math.max(m - 1, 0))
              } else if (e.key === 'Enter' && resultados[marcado]) {
                ir(resultados[marcado])
              }
            }}
            placeholder="Buscar oportunidades, ideas o etiquetas…"
            className="h-10 flex-1 bg-transparent text-base outline-none placeholder:text-tenue"
          />
          <button type="button" onClick={cerrar} aria-label="Cerrar búsqueda" className="rounded-full p-2 text-tenue hover:bg-superficie-2">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-2">
          {!q.trim() && (
            <p className="px-3 py-8 text-center text-sm text-tenue">Escribe para buscar en todo Nexo.</p>
          )}
          {q.trim() && !resultados.length && (
            <p className="px-3 py-8 text-center text-sm text-tenue">No encontramos nada con «{q}».</p>
          )}
          {resultados.map((res, i) => {
            const Icono = res.tipo === 'oportunidad' ? Radar : res.tipo === 'idea' ? Lightbulb : Tag
            const color = res.tipo === 'oportunidad' ? 'bg-coral/12 text-coral' : res.tipo === 'idea' ? 'bg-turquesa/12 text-turquesa' : 'bg-violeta/12 text-violeta'
            const titulo = res.tipo === 'etiqueta' ? res.e.nombre : res.r.titulo
            const sub = res.tipo === 'oportunidad' ? 'Oportunidad' : res.tipo === 'idea' ? 'Idea' : 'Etiqueta'
            return (
              <button
                key={`${res.tipo}-${res.tipo === 'etiqueta' ? res.e.id : res.r.id}`}
                type="button"
                onMouseEnter={() => setMarcado(i)}
                onClick={() => ir(res)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${i === marcado ? 'bg-superficie-2' : ''}`}
              >
                <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${color}`}>
                  <Icono className="size-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{titulo}</span>
                  <span className="block text-xs text-tenue">{sub}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
