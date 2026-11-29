import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { MessageCircle, Pencil, Send, Trash2 } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { useIndices } from '../lib/indices'
import { borrarComentario, comentar, editarComentario } from '../lib/acciones'
import { haceTiempo, nombreVisible, normalizar, fechaLarga } from '../lib/formato'
import type { Comentario, Miembro, TipoRegistro } from '../lib/types'
import { Avatar, Boton } from './ui'
import { Confirmar } from './Hoja'

/** Busca "@texto" justo antes del cursor para sugerir miembros */
function mencionEnCurso(texto: string, cursor: number): { inicio: number; consulta: string } | null {
  const antes = texto.slice(0, cursor)
  const m = antes.match(/(^|\s)@([\p{L}\p{N}._-]{0,30})$/u)
  if (!m) return null
  return { inicio: cursor - m[2].length - 1, consulta: m[2] }
}

/** Qué miembros siguen mencionados en el texto final */
function mencionesEnTexto(texto: string, miembros: Miembro[]): string[] {
  return miembros.filter((m) => texto.includes(`@${nombreVisible(m)}`)).map((m) => m.id)
}

/** Muestra el texto resaltando las @menciones */
function TextoConMenciones({ texto, menciones }: { texto: string; menciones: string[] }) {
  const miembros = useDatos((s) => s.miembros)
  const yoId = useDatos((s) => s.yoId)
  const nombres = menciones.map((id) => miembros[id]).filter(Boolean)
  if (!nombres.length) return <>{texto}</>
  const patron = new RegExp(`(${nombres.map((m) => `@${nombreVisible(m)}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  const partes: ReactNode[] = texto.split(patron).map((parte, i) => {
    const m = nombres.find((x) => `@${nombreVisible(x)}` === parte)
    if (!m) return <Fragment key={i}>{parte}</Fragment>
    return (
      <span key={i} className={`rounded px-0.5 font-semibold ${m.id === yoId ? 'bg-violeta/15 text-violeta' : 'text-violeta'}`}>
        {parte}
      </span>
    )
  })
  return <>{partes}</>
}

/** Campo de texto con sugerencias de @menciones */
function CampoComentario({
  valorInicial = '', textoBoton, onEnviar, onCancelar, autoFocus,
}: {
  valorInicial?: string
  textoBoton: string
  onEnviar: (texto: string, menciones: string[]) => Promise<boolean>
  onCancelar?: () => void
  autoFocus?: boolean
}) {
  const miembrosMapa = useDatos((s) => s.miembros)
  const activos = useMemo(() => Object.values(miembrosMapa).filter((m) => m.activo), [miembrosMapa])
  const [texto, setTexto] = useState(valorInicial)
  const [sugerencia, setSugerencia] = useState<{ inicio: number; consulta: string } | null>(null)
  const [marcado, setMarcado] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  const candidatos = useMemo(() => {
    if (!sugerencia) return []
    const q = normalizar(sugerencia.consulta)
    return activos.filter((m) => normalizar(nombreVisible(m)).includes(q)).slice(0, 5)
  }, [sugerencia, activos])

  const actualizar = (valor: string, cursor: number) => {
    setTexto(valor)
    setSugerencia(mencionEnCurso(valor, cursor))
    setMarcado(0)
  }

  const elegir = (m: Miembro) => {
    if (!sugerencia) return
    const cursor = ref.current?.selectionStart ?? texto.length
    const insertado = `@${nombreVisible(m)} `
    const nuevo = texto.slice(0, sugerencia.inicio) + insertado + texto.slice(cursor)
    setTexto(nuevo)
    setSugerencia(null)
    requestAnimationFrame(() => {
      const pos = sugerencia.inicio + insertado.length
      ref.current?.focus()
      ref.current?.setSelectionRange(pos, pos)
    })
  }

  const enviar = async () => {
    if (!texto.trim() || enviando) return
    setEnviando(true)
    const ok = await onEnviar(texto, mencionesEnTexto(texto, activos))
    setEnviando(false)
    if (ok) setTexto('')
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        className="entrada min-h-20 text-sm"
        placeholder="Escribe un comentario… usa @ para mencionar a alguien"
        autoFocus={autoFocus}
        value={texto}
        maxLength={4000}
        onChange={(e) => actualizar(e.target.value, e.target.selectionStart)}
        onKeyDown={(e) => {
          if (sugerencia && candidatos.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setMarcado((i) => (i + 1) % candidatos.length); return }
            if (e.key === 'ArrowUp') { e.preventDefault(); setMarcado((i) => (i - 1 + candidatos.length) % candidatos.length); return }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); elegir(candidatos[marcado]); return }
            if (e.key === 'Escape') { setSugerencia(null); return }
          }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar() }
        }}
      />
      {sugerencia && candidatos.length > 0 && (
        <ul className="absolute left-2 top-full z-20 mt-1 w-64 overflow-hidden rounded-xl border border-borde bg-superficie py-1 shadow-elevada">
          {candidatos.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); elegir(m) }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${i === marcado ? 'bg-superficie-2' : ''}`}
              >
                <Avatar miembro={m} tamano={24} />
                {nombreVisible(m)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-end gap-2">
        {onCancelar && <Boton tamano="sm" variante="fantasma" onClick={onCancelar}>Cancelar</Boton>}
        <Boton tamano="sm" icono={Send} cargando={enviando} disabled={!texto.trim()} onClick={() => void enviar()}>
          {textoBoton}
        </Boton>
      </div>
    </div>
  )
}

function FilaComentario({ c }: { c: Comentario }) {
  const autor = useDatos((s) => (c.autor_id ? s.miembros[c.autor_id] : undefined))
  const yoId = useDatos((s) => s.yoId)
  const esAdmin = useDatos((s) => (s.yoId ? s.miembros[s.yoId]?.rol === 'admin' : false))
  const [editando, setEditando] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const propio = c.autor_id === yoId

  return (
    <li className="flex gap-3 py-3">
      <Avatar miembro={autor} tamano={32} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-semibold">{nombreVisible(autor)}</span>
          <span className="text-xs text-tenue" title={fechaLarga(c.creado_en)}>
            {haceTiempo(c.creado_en)}
            {c.editado_en && ' · editado'}
          </span>
          {(propio || esAdmin) && !editando && (
            <span className="ml-auto flex gap-0.5">
              {propio && (
                <button type="button" title="Editar" onClick={() => setEditando(true)} className="rounded-lg p-1 text-tenue hover:bg-superficie-2 hover:text-texto">
                  <Pencil className="size-3.5" />
                </button>
              )}
              <button type="button" title="Eliminar" onClick={() => setBorrar(true)} className="rounded-lg p-1 text-tenue hover:bg-peligro/10 hover:text-peligro">
                <Trash2 className="size-3.5" />
              </button>
            </span>
          )}
        </div>
        {editando ? (
          <div className="mt-2">
            <CampoComentario
              valorInicial={c.texto}
              textoBoton="Guardar"
              autoFocus
              onCancelar={() => setEditando(false)}
              onEnviar={async (texto, menciones) => {
                const ok = await editarComentario(c.id, texto, menciones)
                if (ok) setEditando(false)
                return ok
              }}
            />
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-line break-words text-[15px] leading-relaxed">
            <TextoConMenciones texto={c.texto} menciones={c.menciones} />
          </p>
        )}
      </div>
      <Confirmar
        abierta={borrar}
        titulo="¿Eliminar el comentario?"
        texto="Se eliminará para todos y no se puede deshacer."
        textoConfirmar="Eliminar"
        peligro
        onCerrar={() => setBorrar(false)}
        onConfirmar={async () => {
          setBorrar(false)
          await borrarComentario(c.id)
        }}
      />
    </li>
  )
}

/** Sección de comentarios de una oportunidad o idea */
export function SeccionComentarios({ tipo, id }: { tipo: TipoRegistro; id: string }) {
  const idx = useIndices()
  const lista = idx.comentariosDe.get(`${tipo}:${id}`) ?? []
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold">
        <MessageCircle className="size-5 text-violeta" />
        Comentarios
        <span className="text-sm font-normal text-tenue">{lista.length}</span>
      </h2>
      <div className="tarjeta px-4 py-1">
        {lista.length > 0 && (
          <ul className="divide-y divide-borde">
            {lista.map((c) => (
              <FilaComentario key={c.id} c={c} />
            ))}
          </ul>
        )}
        <div className={`py-3 ${lista.length ? 'border-t border-borde' : ''}`}>
          <CampoComentario
            textoBoton="Comentar"
            onEnviar={async (texto, menciones) => !!(await comentar(tipo, id, texto, menciones))}
          />
        </div>
      </div>
    </section>
  )
}
