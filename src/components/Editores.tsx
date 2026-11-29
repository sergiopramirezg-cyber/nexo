import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { crearEtiqueta } from '../lib/acciones'
import type { Enlace } from '../lib/types'

/** Elegir varias etiquetas o crear una nueva */
export function SelectorEtiquetas({ seleccion, onCambio }: { seleccion: string[]; onCambio: (ids: string[]) => void }) {
  const etiquetas = useDatos((s) => s.etiquetas)
  const [nueva, setNueva] = useState('')
  const [creando, setCreando] = useState(false)
  const lista = Object.values(etiquetas).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  const alternar = (id: string) =>
    onCambio(seleccion.includes(id) ? seleccion.filter((x) => x !== id) : [...seleccion, id])

  const agregar = async () => {
    if (!nueva.trim()) return
    setCreando(true)
    const e = await crearEtiqueta(nueva)
    setCreando(false)
    if (e) {
      if (!seleccion.includes(e.id)) onCambio([...seleccion, e.id])
      setNueva('')
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {lista.map((e) => {
          const activa = seleccion.includes(e.id)
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={activa}
              onClick={() => alternar(e.id)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition ${
                activa ? 'border-violeta bg-violeta text-white' : 'border-borde text-tenue hover:border-tenue/40 hover:text-texto'
              }`}
            >
              {activa && <Check className="size-3.5" />}
              {e.nombre}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className="entrada h-9 py-1.5 text-sm"
          placeholder="Nueva etiqueta…"
          maxLength={40}
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void agregar()
            }
          }}
        />
        <button
          type="button"
          onClick={() => void agregar()}
          disabled={!nueva.trim() || creando}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-superficie-2 px-3 text-sm font-medium transition hover:bg-borde disabled:opacity-50"
        >
          <Plus className="size-4" /> Crear
        </button>
      </div>
    </div>
  )
}

/** Lista editable de enlaces (título + dirección) */
export function EditorEnlaces({ enlaces, onCambio }: { enlaces: Enlace[]; onCambio: (e: Enlace[]) => void }) {
  const cambiar = (i: number, campo: keyof Enlace, valor: string) =>
    onCambio(enlaces.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)))
  return (
    <div className="space-y-2">
      {enlaces.map((e, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-xl border border-borde p-2 sm:flex-row sm:items-center sm:border-0 sm:p-0">
          <input
            className="entrada sm:w-2/5"
            placeholder="Título (opcional)"
            value={e.titulo}
            onChange={(ev) => cambiar(i, 'titulo', ev.target.value)}
          />
          <div className="flex flex-1 gap-2">
            <input
              className="entrada"
              placeholder="https://…"
              inputMode="url"
              value={e.url}
              onChange={(ev) => cambiar(i, 'url', ev.target.value)}
            />
            <button
              type="button"
              aria-label="Quitar enlace"
              onClick={() => onCambio(enlaces.filter((_, j) => j !== i))}
              className="shrink-0 rounded-xl px-3 text-tenue transition hover:bg-peligro/10 hover:text-peligro"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onCambio([...enlaces, { titulo: '', url: '' }])}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-violeta"
      >
        <Plus className="size-4" /> Agregar enlace
      </button>
    </div>
  )
}
