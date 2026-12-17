import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from 'lucide-react'
import { borrarImagenes, rutaMiniatura, subirImagen, useUrlsImagenes } from '../lib/imagenes'
import { avisar, mensajeError } from '../lib/avisos'

// ---------------------------------------------------------------- Visor a pantalla completa

function Visor({ rutas, inicial, onCerrar }: { rutas: string[]; inicial: number; onCerrar: () => void }) {
  const [i, setI] = useState(inicial)
  const urls = useUrlsImagenes(rutas)
  const minis = useUrlsImagenes(rutas.map(rutaMiniatura))
  const toque = useRef<{ x: number; y: number } | null>(null)
  const varias = rutas.length > 1
  const mover = useCallback((d: number) => setI((n) => (n + d + rutas.length) % rutas.length), [rutas.length])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      if (e.key === 'ArrowRight') mover(1)
      if (e.key === 'ArrowLeft') mover(-1)
    }
    document.addEventListener('keydown', alTeclear)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = overflow
    }
  }, [onCerrar, mover])

  const ruta = rutas[i]
  const boton = 'absolute top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white backdrop-blur transition hover:bg-white/20 sm:block'
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-black/95 backdrop-blur-sm animate-aparecer"
      role="dialog"
      aria-modal="true"
      aria-label="Imagen"
      onClick={onCerrar}
      onTouchStart={(e) => (toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = toque.current
        toque.current = null
        if (!t) return
        const dx = e.changedTouches[0].clientX - t.x
        const dy = e.changedTouches[0].clientY - t.y
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && varias) mover(dx < 0 ? 1 : -1)
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onCerrar()
      }}
    >
      <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-white/80">
        <span className="tabular-nums">{varias ? `${i + 1} / ${rutas.length}` : ''}</span>
        <button type="button" aria-label="Cerrar" onClick={onCerrar} className="-mr-2 rounded-full p-2 text-white transition hover:bg-white/10">
          <X className="size-6" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-8">
        {varias && (
          <button type="button" aria-label="Anterior" className={`${boton} left-4`} onClick={(e) => { e.stopPropagation(); mover(-1) }}>
            <ChevronLeft className="size-6" />
          </button>
        )}
        <img
          key={ruta}
          src={urls[ruta] ?? minis[rutaMiniatura(ruta)]}
          alt=""
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full select-none rounded-lg object-contain animate-entrar"
        />
        {varias && (
          <button type="button" aria-label="Siguiente" className={`${boton} right-4`} onClick={(e) => { e.stopPropagation(); mover(1) }}>
            <ChevronRight className="size-6" />
          </button>
        )}
      </div>
      {varias && (
        <div className="flex justify-center gap-1.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rutas.map((r, n) => (
            <span key={r} className={`size-1.5 rounded-full transition ${n === i ? 'bg-white' : 'bg-white/35'}`} />
          ))}
        </div>
      )}
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------- Galería (lectura)

function Miniatura({ url, onClick, clase }: { url?: string; onClick: () => void; clase: string }) {
  const [lista, setLista] = useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative shrink-0 overflow-hidden rounded-xl border border-borde bg-superficie-2 outline-none focus-visible:ring-2 focus-visible:ring-violeta ${clase}`}
    >
      {url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          onLoad={() => setLista(true)}
          className={`size-full object-cover transition duration-300 group-hover:scale-[1.03] ${lista ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </button>
  )
}

/** Imágenes de un registro o comentario; al tocarlas se abren en grande */
export function Galeria({ rutas, chica }: { rutas: string[]; chica?: boolean }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const unica = rutas.length === 1 && !chica
  const urls = useUrlsImagenes(unica ? rutas : [])
  const minis = useUrlsImagenes(unica ? [] : rutas.map(rutaMiniatura))
  const [lista, setLista] = useState(false)
  if (!rutas.length) return null

  return (
    <>
      {unica ? (
        <button
          type="button"
          onClick={() => setAbierta(0)}
          className="block overflow-hidden rounded-2xl border border-borde bg-superficie-2 outline-none focus-visible:ring-2 focus-visible:ring-violeta"
        >
          {urls[rutas[0]] ? (
            <img
              src={urls[rutas[0]]}
              alt=""
              onLoad={() => setLista(true)}
              className={`max-h-80 w-auto max-w-full object-contain transition duration-300 ${lista ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : (
            <span className="block h-48 w-72 max-w-full" />
          )}
        </button>
      ) : (
        <div className={chica ? 'flex flex-wrap gap-2' : 'grid max-w-xl grid-cols-3 gap-2 sm:grid-cols-4'}>
          {rutas.map((r, n) => (
            <Miniatura key={r} url={minis[rutaMiniatura(r)]} onClick={() => setAbierta(n)} clase={chica ? 'size-20 sm:size-24' : 'aspect-square'} />
          ))}
        </div>
      )}
      {abierta !== null && <Visor rutas={rutas} inicial={abierta} onCerrar={() => setAbierta(null)} />}
    </>
  )
}

// ---------------------------------------------------------------- Agregar imágenes (edición)

interface Subiendo {
  id: number
  url: string
}

let contador = 0

/**
 * Estado para agregar y quitar imágenes mientras se edita.
 * Las subidas en esta edición que no se guardan se borran al descartar.
 */
export function useEditorImagenes(rutas: string[], onCambio: (r: string[]) => void, max: number) {
  const [subiendo, setSubiendo] = useState<Subiendo[]>([])
  const nuevas = useRef<Set<string>>(new Set())
  const enCurso = useRef(0)
  const actuales = useRef(rutas)
  actuales.current = rutas

  const agregar = async (archivos: File[]) => {
    const imagenes = archivos.filter((f) => f.type.startsWith('image/'))
    if (!imagenes.length) return
    const espacio = max - actuales.current.length - enCurso.current
    if (espacio <= 0) {
      avisar(`Máximo ${max} imágenes`, 'info')
      return
    }
    if (imagenes.length > espacio) avisar(`Máximo ${max} imágenes: se agregarán ${espacio}`, 'info')
    // Se muestran todas de inmediato y se suben una tras otra, para respetar el orden elegido
    const items = imagenes.slice(0, espacio).map((f) => ({ f, id: ++contador, url: URL.createObjectURL(f) }))
    enCurso.current += items.length
    setSubiendo((s) => [...s, ...items.map(({ id, url }) => ({ id, url }))])
    for (const item of items) {
      try {
        const ruta = await subirImagen(item.f)
        nuevas.current.add(ruta)
        actuales.current = [...actuales.current, ruta]
        onCambio(actuales.current)
      } catch (e) {
        avisar(mensajeError(e), 'error')
      } finally {
        enCurso.current -= 1
        setSubiendo((s) => s.filter((x) => x.id !== item.id))
        URL.revokeObjectURL(item.url)
      }
    }
  }

  const quitar = (ruta: string) => {
    actuales.current = actuales.current.filter((r) => r !== ruta)
    onCambio(actuales.current)
    // Las que ya estaban guardadas se conservan (el historial puede volver a ellas)
    if (nuevas.current.delete(ruta)) void borrarImagenes([ruta])
  }

  /** Lo subido queda guardado: ya no se borra al salir */
  const confirmar = () => nuevas.current.clear()
  /** Se canceló: borra lo subido en esta edición */
  const descartar = () => {
    const r = [...nuevas.current]
    nuevas.current.clear()
    void borrarImagenes(r)
  }

  // Si se sale sin guardar (por ejemplo, navegando a otra página), se borra lo subido
  useEffect(() => {
    const pendientes = nuevas.current
    return () => {
      if (pendientes.size) void borrarImagenes([...pendientes])
      pendientes.clear()
    }
  }, [])

  const alPegar = (e: ClipboardEvent) => {
    const archivos = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'))
    if (!archivos.length) return
    e.preventDefault()
    void agregar(archivos)
  }

  const alSoltar = (e: DragEvent) => {
    const archivos = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
    if (!archivos.length) return
    e.preventDefault()
    void agregar(archivos)
  }

  return { rutas, subiendo, ocupado: subiendo.length > 0, max, agregar, quitar, confirmar, descartar, alPegar, alSoltar }
}

export type EditorImagenesEstado = ReturnType<typeof useEditorImagenes>

/** Miniaturas con botón para quitar, más el botón para agregar */
export function EditorImagenes({
  editor, chico, ayuda = true, sinBoton,
}: { editor: EditorImagenesEstado; chico?: boolean; ayuda?: boolean; sinBoton?: boolean }) {
  const { rutas, subiendo, max } = editor
  const input = useRef<HTMLInputElement>(null)
  const minis = useUrlsImagenes(rutas.map(rutaMiniatura))
  const [encima, setEncima] = useState(false)
  const lleno = rutas.length + subiendo.length >= max
  const tam = chico ? 'size-16' : 'size-20 sm:size-24'

  return (
    <div
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((i) => i.type.startsWith('image/'))) {
          e.preventDefault()
          setEncima(true)
        }
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        setEncima(false)
        editor.alSoltar(e)
      }}
      className={`rounded-2xl transition ${encima ? 'bg-violeta/8 ring-2 ring-violeta/50 ring-offset-4 ring-offset-superficie' : ''}`}
    >
      <div className="flex flex-wrap gap-2">
        {rutas.map((r) => (
          <div key={r} className={`relative ${tam} overflow-hidden rounded-xl border border-borde bg-superficie-2 animate-entrar`}>
            {minis[rutaMiniatura(r)] && <img src={minis[rutaMiniatura(r)]} alt="" className="size-full object-cover" />}
            <button
              type="button"
              aria-label="Quitar imagen"
              onClick={() => editor.quitar(r)}
              className="absolute right-1 top-1 rounded-full bg-black/55 p-1 text-white backdrop-blur transition hover:bg-black/75"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {subiendo.map((s) => (
          <div key={s.id} className={`relative ${tam} overflow-hidden rounded-xl border border-borde`}>
            <img src={s.url} alt="" className="size-full object-cover opacity-50" />
            <Loader2 className="absolute inset-0 m-auto size-6 animate-spin text-white drop-shadow" />
          </div>
        ))}
        {!lleno && !sinBoton && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={`${rutas.length || subiendo.length ? tam : chico ? 'h-9 px-3' : 'h-11 px-4'} inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-borde text-sm font-medium text-tenue transition hover:border-violeta/60 hover:text-violeta`}
          >
            <ImagePlus className="size-5 shrink-0" />
            {!rutas.length && !subiendo.length && 'Agregar imagen'}
          </button>
        )}
      </div>
      {ayuda && (
        <p className="mt-1.5 text-xs text-tenue">
          Hasta {max}. <span className="hidden sm:inline">También puedes pegarlas (Ctrl+V) o arrastrarlas aquí.</span>
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void editor.agregar([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
    </div>
  )
}
