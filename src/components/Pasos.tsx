import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Check, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { useIndices } from '../lib/indices'
import { actualizarPaso, borrarPaso, crearPaso } from '../lib/acciones'
import { nombreVisible, textoFechaLimite } from '../lib/formato'
import type { Paso } from '../lib/types'
import { Avatar, Boton } from './ui'

/** Barra de avance de los pasos de una idea */
export function BarraAvance({ hechos, total, compacta }: { hechos: number; total: number; compacta?: boolean }) {
  if (!total) return null
  const pct = Math.round((hechos / total) * 100)
  return (
    <div className="flex items-center gap-2" title={`${hechos} de ${total} pasos hechos`}>
      <div className={`flex-1 overflow-hidden rounded-full bg-superficie-2 ${compacta ? 'h-1.5' : 'h-2'}`}>
        <div className="h-full rounded-full bg-turquesa transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-tenue">
        {hechos}/{total}
      </span>
    </div>
  )
}

/** Fecha límite con color según urgencia */
export function InsigniaFecha({ fecha, hecho }: { fecha: string | null; hecho?: boolean }) {
  if (!fecha) return null
  const { texto, estado } = textoFechaLimite(fecha)
  const color = hecho
    ? 'text-tenue'
    : estado === 'vencido' ? 'bg-peligro/10 text-peligro' : estado === 'pronto' ? 'bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24]' : 'text-tenue'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>
      <CalendarDays className="size-3" />
      {texto}
    </span>
  )
}

/** Casilla redonda para marcar un paso como hecho */
export function CasillaPaso({ paso }: { paso: Paso }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={paso.hecho}
      aria-label={paso.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}
      onClick={(e) => {
        e.stopPropagation()
        void actualizarPaso(paso.id, { hecho: !paso.hecho })
      }}
      className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
        paso.hecho ? 'border-turquesa bg-turquesa text-white' : 'border-borde hover:border-turquesa'
      }`}
    >
      {paso.hecho && <Check className="size-4 animate-pop" strokeWidth={3} />}
    </button>
  )
}

function FormularioPaso({
  inicial, onGuardar, onCancelar, textoBoton,
}: {
  inicial?: Paso
  onGuardar: (c: { descripcion: string; responsable_id: string | null; fecha_limite: string | null }) => Promise<boolean>
  onCancelar?: () => void
  textoBoton: string
}) {
  const miembrosMapa = useDatos((s) => s.miembros)
  const activos = useMemo(
    () => Object.values(miembrosMapa).filter((m) => m.activo).sort((a, b) => nombreVisible(a).localeCompare(nombreVisible(b), 'es')),
    [miembrosMapa],
  )
  const [descripcion, setDescripcion] = useState(inicial?.descripcion ?? '')
  const [responsable, setResponsable] = useState(inicial?.responsable_id ?? '')
  const [fecha, setFecha] = useState(inicial?.fecha_limite ?? '')
  const [guardando, setGuardando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!descripcion.trim()) return
    setGuardando(true)
    const ok = await onGuardar({ descripcion, responsable_id: responsable || null, fecha_limite: fecha || null })
    setGuardando(false)
    if (ok && !inicial) {
      setDescripcion('')
      setFecha('')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-2">
      <input
        className="entrada text-sm"
        placeholder="¿Qué hay que hacer? Ej: Conversar con 3 posibles usuarios"
        maxLength={300}
        autoFocus={!!inicial}
        value={descripcion}
        onChange={(e) => setDescripcion(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <select className="entrada h-9 w-auto flex-1 py-1.5 text-sm" aria-label="Responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)}>
          <option value="">Sin responsable</option>
          {activos.map((m) => (
            <option key={m.id} value={m.id}>{nombreVisible(m)}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Fecha límite"
          className="entrada h-9 w-auto py-1.5 text-sm"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
        <div className="flex gap-2">
          {onCancelar && <Boton tamano="sm" variante="fantasma" onClick={onCancelar} className="h-9">Cancelar</Boton>}
          <Boton type="submit" tamano="sm" icono={inicial ? Check : Plus} cargando={guardando} disabled={!descripcion.trim()} className="h-9">
            {textoBoton}
          </Boton>
        </div>
      </div>
    </form>
  )
}

/** Fila de un paso; muestra la idea si se usa fuera de la ficha (Mis pendientes) */
export function FilaPaso({
  paso, mostrarIdea, bloqueado, accion,
}: { paso: Paso; mostrarIdea?: boolean; bloqueado?: boolean; accion?: ReactNode }) {
  const responsable = useDatos((s) => (paso.responsable_id ? s.miembros[paso.responsable_id] : undefined))
  const idea = useDatos((s) => s.ideas[paso.idea_id])
  const [editando, setEditando] = useState(false)

  if (editando) {
    return (
      <li className="py-3">
        <FormularioPaso
          inicial={paso}
          textoBoton="Guardar"
          onCancelar={() => setEditando(false)}
          onGuardar={async (c) => {
            const ok = await actualizarPaso(paso.id, c)
            if (ok) setEditando(false)
            return ok
          }}
        />
      </li>
    )
  }

  return (
    <li className="group flex items-start gap-3 py-3">
      <CasillaPaso paso={paso} />
      <div className="min-w-0 flex-1">
        <p className={`text-[15px] leading-snug ${paso.hecho ? 'text-tenue line-through' : ''}`}>{paso.descripcion}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tenue">
          {mostrarIdea && idea && (
            <Link to={`/idea/${idea.id}`} className="font-medium text-turquesa-fuerte hover:underline dark:text-turquesa">
              {idea.titulo}
            </Link>
          )}
          {responsable ? (
            <span className="inline-flex items-center gap-1">
              <Avatar miembro={responsable} tamano={18} /> {nombreVisible(responsable)}
            </span>
          ) : (
            !mostrarIdea && <span>Sin responsable</span>
          )}
          <InsigniaFecha fecha={paso.fecha_limite} hecho={paso.hecho} />
        </div>
        {accion && <div className="mt-2">{accion}</div>}
      </div>
      {!bloqueado && (
        <div className="flex shrink-0 gap-0.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
          <button type="button" title="Editar" onClick={() => setEditando(true)} className="rounded-lg p-1.5 text-tenue hover:bg-superficie-2 hover:text-texto">
            <Pencil className="size-4" />
          </button>
          <button type="button" title="Eliminar" onClick={() => void borrarPaso(paso.id)} className="rounded-lg p-1.5 text-tenue hover:bg-peligro/10 hover:text-peligro">
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </li>
  )
}

/** Sección "Próximos pasos" de la ficha de una idea */
export function SeccionPasos({ ideaId, bloqueado }: { ideaId: string; bloqueado?: boolean }) {
  const idx = useIndices()
  const pasos = idx.pasosDeIdea.get(ideaId) ?? []
  const hechos = pasos.filter((p) => p.hecho).length
  const [agregando, setAgregando] = useState(false)

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ListChecks className="size-5 text-turquesa" />
          Próximos pasos
        </h2>
        {!bloqueado && !agregando && pasos.length > 0 && (
          <Boton variante="secundario" tamano="sm" icono={Plus} onClick={() => setAgregando(true)}>
            Agregar
          </Boton>
        )}
      </div>
      <div className="tarjeta px-4 py-1">
        {pasos.length > 0 && (
          <div className="pt-3">
            <BarraAvance hechos={hechos} total={pasos.length} />
          </div>
        )}
        {pasos.length > 0 && (
          <ul className="divide-y divide-borde">
            {pasos.map((p) => (
              <FilaPaso key={p.id} paso={p} bloqueado={bloqueado} />
            ))}
          </ul>
        )}
        {!bloqueado && (agregando || pasos.length === 0) && (
          <div className={`py-3 ${pasos.length ? 'border-t border-borde' : ''}`}>
            {pasos.length === 0 && (
              <p className="mb-2 text-sm text-tenue">Define el primer paso para avanzar con esta idea: qué, quién y para cuándo.</p>
            )}
            <FormularioPaso
              textoBoton="Agregar paso"
              onCancelar={pasos.length ? () => setAgregando(false) : undefined}
              onGuardar={async (c) => !!(await crearPaso(ideaId, c))}
            />
          </div>
        )}
      </div>
    </section>
  )
}
