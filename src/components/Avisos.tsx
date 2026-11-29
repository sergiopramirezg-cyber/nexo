import { CircleAlert, Check, Info, X } from 'lucide-react'
import { useAvisos } from '../lib/avisos'

export function Avisos() {
  const { avisos, cerrar } = useAvisos()
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+9.5rem)] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {avisos.map((a) => {
        const Icono = a.tipo === 'error' ? CircleAlert : a.tipo === 'info' ? Info : Check
        const color = a.tipo === 'error' ? 'text-peligro' : a.tipo === 'info' ? 'text-violeta' : 'text-turquesa'
        return (
          <div
            key={a.id}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-[#1C1D24] px-4 py-3 text-sm text-white shadow-elevada animate-entrar dark:bg-[#2C2D38]"
          >
            <Icono className={`size-5 shrink-0 ${color}`} />
            <span className="flex-1">{a.texto}</span>
            {a.accion && (
              <button
                type="button"
                className="font-semibold text-[#B7A8FF] hover:text-white"
                onClick={() => {
                  a.accion?.hacer()
                  cerrar(a.id)
                }}
              >
                {a.accion.texto}
              </button>
            )}
            <button type="button" aria-label="Cerrar aviso" onClick={() => cerrar(a.id)} className="text-white/50 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
