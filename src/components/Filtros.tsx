import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { nombreVisible } from '../lib/formato'

export interface OpcionOrden {
  valor: string
  texto: string
}

/** Lee y escribe los filtros en la dirección (así se pueden compartir y volver atrás) */
export function useFiltros() {
  const [params, setParams] = useSearchParams()
  const cambiar = (clave: string, valor: string | null) => {
    const p = new URLSearchParams(params)
    if (valor) p.set(clave, valor)
    else p.delete(clave)
    setParams(p, { replace: true })
  }
  return {
    q: params.get('q') ?? '',
    etiqueta: params.get('etiqueta'),
    autor: params.get('autor'),
    estado: params.get('estado'),
    tipo: params.get('tipo'),
    vista: params.get('vista'),
    orden: params.get('orden'),
    cambiar,
    // Quita los filtros pero conserva la vista (lista o tablero)
    limpiar: () => {
      const p = new URLSearchParams()
      const vista = params.get('vista')
      if (vista) p.set('vista', vista)
      setParams(p, { replace: true })
    },
  }
}

export function BarraFiltros({
  ordenes, etiquetasUsadas, placeholder,
}: {
  ordenes: OpcionOrden[]
  /** id de etiqueta → cuántos registros la usan */
  etiquetasUsadas: Map<string, number>
  placeholder: string
}) {
  const f = useFiltros()
  const etiquetas = useDatos((s) => s.etiquetas)
  const miembros = useDatos((s) => s.miembros)
  const listaEtiquetas = [...etiquetasUsadas.entries()]
    .filter(([id]) => etiquetas[id])
    .sort((a, b) => b[1] - a[1] || etiquetas[a[0]].nombre.localeCompare(etiquetas[b[0]].nombre))

  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" />
          <input
            className="entrada pl-9"
            placeholder={placeholder}
            value={f.q}
            onChange={(e) => f.cambiar('q', e.target.value)}
          />
        </label>
        <select
          className="entrada w-auto"
          aria-label="Ordenar"
          value={f.orden ?? ordenes[0].valor}
          onChange={(e) => f.cambiar('orden', e.target.value === ordenes[0].valor ? null : e.target.value)}
        >
          {ordenes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <select
          className="entrada w-auto"
          aria-label="Filtrar por autor"
          value={f.autor ?? ''}
          onChange={(e) => f.cambiar('autor', e.target.value || null)}
        >
          <option value="">Todos los autores</option>
          {Object.values(miembros)
            .sort((a, b) => nombreVisible(a).localeCompare(nombreVisible(b)))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {nombreVisible(m)}
              </option>
            ))}
        </select>
      </div>
      {listaEtiquetas.length > 0 && (
        <div className="sin-barra -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <Pildora activa={!f.etiqueta} onClick={() => f.cambiar('etiqueta', null)}>
            Todas
          </Pildora>
          {listaEtiquetas.map(([id, n]) => (
            <Pildora key={id} activa={f.etiqueta === id} onClick={() => f.cambiar('etiqueta', f.etiqueta === id ? null : id)}>
              {etiquetas[id].nombre} <span className="opacity-60">{n}</span>
            </Pildora>
          ))}
        </div>
      )}
    </div>
  )
}

export function Pildora({
  activa, onClick, children, color,
}: { activa: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
        activa ? 'border-transparent bg-texto text-fondo' : 'border-borde bg-superficie text-tenue hover:text-texto'
      }`}
      style={activa && color ? { background: color, color: '#fff' } : undefined}
    >
      {color && !activa && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  )
}

export function AvisoFiltros({ total, visibles }: { total: number; visibles: number }) {
  const f = useFiltros()
  if (total === visibles) return null
  return (
    <div className="mb-4 flex items-center justify-between rounded-xl bg-violeta/8 px-3 py-2 text-sm">
      <span className="text-tenue">
        Mostrando {visibles} de {total}
      </span>
      <button type="button" onClick={f.limpiar} className="inline-flex items-center gap-1 font-medium text-violeta">
        <X className="size-4" /> Quitar filtros
      </button>
    </div>
  )
}
