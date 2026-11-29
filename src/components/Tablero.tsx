import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, KeyboardSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { GripVertical, Star } from 'lucide-react'
import { ESTADOS, decimal, tipoIdeaEtiqueta } from '../lib/formato'
import { promedio, useIndices } from '../lib/indices'
import { cambiarEstadoIdea } from '../lib/acciones'
import type { EstadoIdea, Idea } from '../lib/types'
import { BarraAvance } from './Pasos'

/** La tarjeta cae en la columna donde está el puntero o el dedo (si no, en la que más se superpone) */
const deteccion: CollisionDetection = (args) => {
  const bajoPuntero = pointerWithin(args)
  return bajoPuntero.length ? bajoPuntero : rectIntersection(args)
}

function TarjetaTablero({ idea, flotando }: { idea: Idea; flotando?: boolean }) {
  const idx = useIndices()
  const navegar = useNavigate()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: idea.id })
  const votos = idx.votosIdea.get(idea.id)
  const pasos = idx.pasosDeIdea.get(idea.id) ?? []
  const tipo = tipoIdeaEtiqueta(idea.tipo)

  return (
    <div
      ref={flotando ? undefined : setNodeRef}
      {...(flotando ? {} : attributes)}
      {...(flotando ? {} : listeners)}
      onClick={() => !flotando && navegar(`/idea/${idea.id}`)}
      className={`group cursor-grab touch-manipulation select-none rounded-xl border border-borde bg-superficie p-3 shadow-suave transition active:cursor-grabbing ${
        isDragging && !flotando ? 'opacity-30' : ''
      } ${flotando ? 'rotate-2 cursor-grabbing shadow-elevada ring-2 ring-violeta/40' : 'hover:shadow-elevada'}`}
    >
      <div className="flex items-start gap-1.5">
        <p className="flex-1 text-sm font-semibold leading-snug">{idea.titulo}</p>
        <GripVertical className="size-4 shrink-0 text-tenue opacity-50" />
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-tenue">
        {tipo && <span>{tipo}</span>}
        <span className="ml-auto inline-flex items-center gap-0.5 tabular-nums">
          <Star className="size-3.5" style={{ color: 'var(--estrella)', fill: votos?.n ? 'var(--estrella)' : 'transparent' }} />
          {votos?.n ? decimal(promedio(votos)) : '–'}
        </span>
      </div>
      {pasos.length > 0 && (
        <div className="mt-2">
          <BarraAvance hechos={pasos.filter((p) => p.hecho).length} total={pasos.length} compacta />
        </div>
      )}
    </div>
  )
}

function Columna({ estado, ideas }: { estado: (typeof ESTADOS)[number]; ideas: Idea[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: estado.valor })
  return (
    <div className="flex w-[78vw] max-w-72 shrink-0 snap-start flex-col sm:w-72 lg:w-auto lg:min-w-0 lg:max-w-none lg:flex-1 lg:shrink">
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className="size-2.5 rounded-full" style={{ background: estado.color }} />
        <h3 className="text-sm font-semibold">{estado.etiqueta}</h3>
        <span className="text-xs text-tenue">{ideas.length}</span>
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-40 flex-1 flex-col gap-2 rounded-2xl border-2 border-dashed p-2 transition ${
          isOver ? 'border-violeta bg-violeta/8' : 'border-transparent bg-superficie-2/60'
        }`}
      >
        {ideas.map((i) => (
          <TarjetaTablero key={i.id} idea={i} />
        ))}
        {!ideas.length && <p className="px-2 py-6 text-center text-xs text-tenue">Arrastra una idea aquí</p>}
      </div>
    </div>
  )
}

/** Ideas en columnas por estado; se mueven arrastrándolas (en el celular: mantener presionado y arrastrar) */
export function Tablero({ ideas }: { ideas: Idea[] }) {
  const [moviendo, setMoviendo] = useState<Idea | null>(null)
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const alEmpezar = (e: DragStartEvent) => setMoviendo(ideas.find((i) => i.id === e.active.id) ?? null)
  const alSoltar = (e: DragEndEvent) => {
    setMoviendo(null)
    const destino = e.over?.id as EstadoIdea | undefined
    if (destino) void cambiarEstadoIdea(String(e.active.id), destino)
  }

  return (
    <DndContext sensors={sensores} collisionDetection={deteccion} onDragStart={alEmpezar} onDragEnd={alSoltar} onDragCancel={() => setMoviendo(null)}>
      <p className="mb-3 text-xs text-tenue">
        <span className="hidden md:inline">Arrastra una tarjeta a otra columna para cambiar su estado.</span>
        <span className="md:hidden">Mantén presionada una tarjeta y arrástrala a otra columna para cambiar su estado.</span>
      </p>
      <div className="sin-barra -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4">
        {ESTADOS.map((e) => (
          <Columna key={e.valor} estado={e} ideas={ideas.filter((i) => i.estado === e.valor)} />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }}>
        {moviendo ? <TarjetaTablero idea={moviendo} flotando /> : null}
      </DragOverlay>
    </DndContext>
  )
}
