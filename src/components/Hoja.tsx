import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { Boton } from './ui'

/** Ventana: hoja que sube desde abajo en el celular y diálogo centrado en PC */
export function Hoja({
  abierta, onCerrar, titulo, children, ancho = 'sm:max-w-lg', pie,
}: {
  abierta: boolean
  onCerrar: () => void
  titulo?: ReactNode
  children: ReactNode
  ancho?: string
  pie?: ReactNode
}) {
  useEffect(() => {
    if (!abierta) return
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', alTeclear)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = overflow
    }
  }, [abierta, onCerrar])

  if (!abierta) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-aparecer" onClick={onCerrar} />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-superficie shadow-elevada animate-subir sm:rounded-3xl sm:animate-entrar ${ancho}`}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-borde sm:hidden" />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-5">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="-mr-2 rounded-full p-2 text-tenue transition hover:bg-superficie-2 hover:text-texto"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
        {pie && (
          <div className="flex justify-end gap-2 border-t border-borde px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {pie}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function Confirmar({
  abierta, titulo, texto, textoConfirmar = 'Confirmar', peligro, cargando, onConfirmar, onCerrar,
}: {
  abierta: boolean
  titulo: string
  texto: ReactNode
  textoConfirmar?: string
  peligro?: boolean
  cargando?: boolean
  onConfirmar: () => void
  onCerrar: () => void
}) {
  return (
    <Hoja
      abierta={abierta}
      onCerrar={onCerrar}
      titulo={titulo}
      ancho="sm:max-w-md"
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton variante={peligro ? 'peligro' : 'primario'} cargando={cargando} onClick={onConfirmar}>
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      <div className="text-[15px] leading-relaxed text-tenue">{texto}</div>
    </Hoja>
  )
}
