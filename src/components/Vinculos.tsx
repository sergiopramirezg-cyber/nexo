import { enlazar } from './TextoEnlazado'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb, Link2, Pencil, Plus, Radar, Search, Unlink } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { activos, promedio, useIndices } from '../lib/indices'
import { crearRegistro, desvincular, editarNotaVinculo, vincular } from '../lib/acciones'
import { decimal, normalizar } from '../lib/formato'
import type { Idea, Oportunidad, TipoRegistro, Vinculo } from '../lib/types'
import { Hoja } from './Hoja'
import { Boton } from './ui'
import { InsigniaEstado, InsigniaTipoOportunidad } from './Tarjetas'

/** Sección de la ficha con los registros vinculados del otro tipo */
export function SeccionVinculos({ tipo, id, bloqueado }: { tipo: TipoRegistro; id: string; bloqueado?: boolean }) {
  const idx = useIndices()
  const [eligiendo, setEligiendo] = useState(false)
  const lista = (tipo === 'oportunidad' ? idx.vinculosDeOportunidad.get(id) : idx.vinculosDeIdea.get(id)) ?? []
  const otro: TipoRegistro = tipo === 'oportunidad' ? 'idea' : 'oportunidad'

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Link2 className="size-5 text-violeta" />
          {tipo === 'oportunidad' ? 'Ideas para aprovecharla' : 'Oportunidades que aprovecha'}
          <span className="text-sm font-normal text-tenue">{lista.length}</span>
        </h2>
        {!bloqueado && (
          <Boton variante="secundario" tamano="sm" icono={Plus} onClick={() => setEligiendo(true)}>
            Vincular
          </Boton>
        )}
      </div>
      {lista.length ? (
        <ul className="space-y-2">
          {lista.map((v) => (
            <FilaVinculo key={v.id} vinculo={v} otro={otro} bloqueado={bloqueado} />
          ))}
        </ul>
      ) : (
        <button
          type="button"
          disabled={bloqueado}
          onClick={() => setEligiendo(true)}
          className="w-full rounded-2xl border border-dashed border-borde px-4 py-6 text-center text-sm text-tenue transition hover:border-violeta/50 hover:text-texto"
        >
          {tipo === 'oportunidad'
            ? 'Aún no hay ideas vinculadas. ¿Se te ocurre alguna para aprovecharla?'
            : '¿Qué oportunidades aprovecha esta idea? Vincúlalas aquí.'}
        </button>
      )}
      <ElegirVinculo abierto={eligiendo} onCerrar={() => setEligiendo(false)} tipo={tipo} id={id} yaVinculados={lista} />
    </section>
  )
}

function FilaVinculo({ vinculo, otro, bloqueado }: { vinculo: Vinculo; otro: TipoRegistro; bloqueado?: boolean }) {
  const idx = useIndices()
  const registro = useDatos((s) => (otro === 'oportunidad' ? s.oportunidades[vinculo.oportunidad_id] : s.ideas[vinculo.idea_id]))
  const [editando, setEditando] = useState(false)
  const [nota, setNota] = useState(vinculo.nota ?? '')
  if (!registro) return null
  const esOportunidad = otro === 'oportunidad'
  const votos = esOportunidad ? idx.votosOportunidad.get(registro.id) : idx.votosIdea.get(registro.id)
  const Icono = esOportunidad ? Radar : Lightbulb

  const guardar = async () => {
    if (await editarNotaVinculo(vinculo.id, nota)) setEditando(false)
  }

  return (
    <li className="rounded-2xl border border-borde bg-superficie p-3">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${esOportunidad ? 'bg-coral/12 text-coral' : 'bg-turquesa/12 text-turquesa'}`}
        >
          <Icono className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <Link to={`/${otro}/${registro.id}`} className="font-medium hover:underline">
            {registro.titulo}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tenue">
            {esOportunidad
              ? <InsigniaTipoOportunidad tipo={(registro as Oportunidad).tipo} />
              : <InsigniaEstado estado={(registro as Idea).estado} />}
            <span>★ {votos?.n ? decimal(promedio(votos)) : '–'}</span>
          </div>
          {editando ? (
            <div className="mt-2 space-y-2">
              <textarea
                className="entrada min-h-16 text-sm"
                autoFocus
                placeholder="¿Cómo la idea aprovecha esta oportunidad?"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
              <div className="flex gap-2">
                <Boton tamano="sm" onClick={() => void guardar()}>Guardar nota</Boton>
                <Boton tamano="sm" variante="fantasma" onClick={() => { setNota(vinculo.nota ?? ''); setEditando(false) }}>
                  Cancelar
                </Boton>
              </div>
            </div>
          ) : vinculo.nota ? (
            <p className="mt-2 whitespace-pre-line rounded-xl bg-superficie-2 px-3 py-2 text-sm break-words">{enlazar(vinculo.nota)}</p>
          ) : (
            !bloqueado && (
              <button type="button" onClick={() => setEditando(true)} className="mt-1.5 text-sm text-violeta">
                + Agregar nota de cómo la aprovecha
              </button>
            )
          )}
        </div>
        {!bloqueado && (
          <div className="flex shrink-0 gap-0.5">
            {vinculo.nota && !editando && (
              <button type="button" title="Editar nota" onClick={() => setEditando(true)} className="rounded-lg p-1.5 text-tenue hover:bg-superficie-2 hover:text-texto">
                <Pencil className="size-4" />
              </button>
            )}
            <button type="button" title="Quitar vínculo" onClick={() => void desvincular(vinculo.id)} className="rounded-lg p-1.5 text-tenue hover:bg-peligro/10 hover:text-peligro">
              <Unlink className="size-4" />
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

function ElegirVinculo({
  abierto, onCerrar, tipo, id, yaVinculados,
}: { abierto: boolean; onCerrar: () => void; tipo: TipoRegistro; id: string; yaVinculados: Vinculo[] }) {
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const [q, setQ] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const otro: TipoRegistro = tipo === 'oportunidad' ? 'idea' : 'oportunidad'
  const textoOtro = otro === 'oportunidad' ? 'oportunidad' : 'idea'

  const candidatos = useMemo(() => {
    const usados = new Set(yaVinculados.map((v) => (otro === 'oportunidad' ? v.oportunidad_id : v.idea_id)))
    const n = normalizar(q).trim()
    const fuente: Record<string, Oportunidad | Idea> = otro === 'oportunidad' ? oportunidades : ideas
    return activos(fuente)
      .filter((r) => !usados.has(r.id) && (!n || normalizar(r.titulo).includes(n)))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))
  }, [q, oportunidades, ideas, otro, yaVinculados])

  const cerrar = () => {
    setQ('')
    setElegido(null)
    setNota('')
    onCerrar()
  }

  const confirmar = async (otroId: string) => {
    setGuardando(true)
    const oportunidadId = tipo === 'oportunidad' ? id : otroId
    const ideaId = tipo === 'oportunidad' ? otroId : id
    const ok = await vincular(oportunidadId, ideaId, nota)
    setGuardando(false)
    if (ok) cerrar()
  }

  const crearYVincular = async () => {
    setGuardando(true)
    const nuevo = await crearRegistro(otro, { titulo: q })
    if (nuevo) await confirmar(nuevo.id)
    setGuardando(false)
  }

  const registroElegido = elegido ? (otro === 'oportunidad' ? oportunidades[elegido] : ideas[elegido]) : null

  return (
    <Hoja abierta={abierto} onCerrar={cerrar} titulo={`Vincular ${textoOtro}`}>
      {registroElegido ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-superficie-2 p-3">
            <p className="text-xs text-tenue">{otro === 'oportunidad' ? 'Oportunidad' : 'Idea'}</p>
            <p className="font-medium">{registroElegido.titulo}</p>
          </div>
          <div>
            <label htmlFor="nota-vinculo" className="mb-1.5 block text-sm font-medium">
              ¿Cómo la idea aprovecha la oportunidad? <span className="font-normal text-tenue">(opcional)</span>
            </label>
            <textarea id="nota-vinculo" className="entrada" autoFocus value={nota} onChange={(e) => setNota(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setElegido(null)}>Volver</Boton>
            <Boton cargando={guardando} icono={Link2} onClick={() => void confirmar(registroElegido.id)}>
              Vincular
            </Boton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" />
            <input
              className="entrada pl-9"
              autoFocus
              placeholder={`Buscar ${textoOtro}…`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <ul className="max-h-[45vh] space-y-1 overflow-y-auto">
            {candidatos.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setElegido(r.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-superficie-2"
                >
                  {otro === 'oportunidad' ? <Radar className="size-4 shrink-0 text-coral" /> : <Lightbulb className="size-4 shrink-0 text-turquesa" />}
                  <span className="truncate">{r.titulo}</span>
                </button>
              </li>
            ))}
            {!candidatos.length && !q.trim() && (
              <li className="px-3 py-4 text-center text-sm text-tenue">No hay más registros para vincular. Escribe un título para crear uno nuevo.</li>
            )}
          </ul>
          {q.trim() && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => void crearYVincular()}
              className="flex w-full items-center gap-3 rounded-xl border border-dashed border-borde px-3 py-3 text-left text-sm transition hover:border-violeta/50"
            >
              <Plus className="size-4 shrink-0 text-violeta" />
              <span>
                Crear la {textoOtro} <strong>«{q.trim()}»</strong> y vincular
              </span>
            </button>
          )}
        </div>
      )}
    </Hoja>
  )
}
