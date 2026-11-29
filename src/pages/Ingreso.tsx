import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ClipboardPaste, Mail } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Logo } from '../components/Logo'
import { Boton } from '../components/ui'

const LARGO_CODIGO = 6
const ESPERA_REENVIO = 60

function traducirError(e: { message?: string; status?: number } | null): string {
  const msg = e?.message ?? ''
  // El filtro de la base de datos rechaza crear usuarios con correos no autorizados
  if (/no autorizado|database error saving new user/i.test(msg)) return 'Este correo no tiene acceso a Nexo. Pídele al administrador que te agregue.'
  if (e?.status === 429 || /rate limit|security purposes|seconds/i.test(msg))
    return 'Pediste muchos códigos seguidos. Espera un minuto y vuelve a intentarlo.'
  if (/expired|invalid|token/i.test(msg)) return 'El código no es correcto o ya venció. Revísalo o pide uno nuevo.'
  if (/fetch|network/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'
  if (/email/i.test(msg)) return 'Revisa que el correo esté bien escrito.'
  return 'Algo salió mal. Inténtalo de nuevo en un momento.'
}

export function Ingreso() {
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo')
  const [correo, setCorreo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [espera, setEspera] = useState(0)
  const verificando = useRef(false)

  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setEspera((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])

  const pedirCodigo = async (e?: FormEvent) => {
    e?.preventDefault()
    const email = correo.trim().toLowerCase()
    if (!email) return
    setCargando(true)
    setError('')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
    setCargando(false)
    if (error) {
      setError(traducirError(error))
      return
    }
    setCorreo(email)
    setCodigo('')
    setPaso('codigo')
    setEspera(ESPERA_REENVIO)
  }

  const verificar = async (token: string) => {
    if (verificando.current) return
    verificando.current = true
    setCargando(true)
    setError('')
    const { error } = await supabase.auth.verifyOtp({ email: correo, token, type: 'email' })
    verificando.current = false
    setCargando(false)
    if (error) {
      setError(traducirError(error))
      setCodigo('')
    }
    // Si funciona, la app detecta la sesión y entra sola
  }

  // Acepta el código escrito, pegado o sugerido por el teclado; ignora espacios y otros caracteres
  const alEscribirCodigo = (valor: string) => {
    const limpio = valor.replace(/\D/g, '').slice(0, LARGO_CODIGO)
    setCodigo(limpio)
    if (limpio.length === LARGO_CODIGO) void verificar(limpio)
  }

  const puedePegar = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText
  const pegarCodigo = async () => {
    try {
      const texto = await navigator.clipboard.readText()
      const digitos = texto.replace(/\D/g, '')
      if (digitos.length >= LARGO_CODIGO) alEscribirCodigo(digitos)
      else setError('No encontramos un código en lo que copiaste. Copia los 6 dígitos del correo e inténtalo de nuevo.')
    } catch {
      setError('No pudimos leer lo copiado. Mantén presionado el campo del código y elige «Pegar».')
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      {/* Fondo decorativo */}
      <div className="pointer-events-none absolute -left-24 -top-24 size-80 rounded-full bg-coral/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 size-96 rounded-full bg-turquesa/20 blur-3xl" />

      <div className="relative w-full max-w-sm animate-entrar">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo tamano={64} />
          <h1 className="mt-4 text-4xl font-bold tracking-tight">Nexo</h1>
          <p className="mt-2 text-tenue">Oportunidades e ideas del grupo, en un solo lugar.</p>
        </div>

        <div className="tarjeta p-6 shadow-elevada">
          {paso === 'correo' ? (
            <form onSubmit={pedirCodigo} className="space-y-4">
              <div>
                <label htmlFor="correo" className="mb-1.5 block text-sm font-medium">
                  Tu correo
                </label>
                <input
                  id="correo"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  required
                  className="entrada"
                  placeholder="nombre@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                />
              </div>
              {error && <p className="rounded-xl bg-peligro/10 px-3 py-2 text-sm text-peligro">{error}</p>}
              <Boton type="submit" tamano="lg" className="w-full" icono={Mail} cargando={cargando}>
                Recibir código
              </Boton>
              <p className="text-center text-xs text-tenue">Te enviaremos un código de {LARGO_CODIGO} dígitos. Solo pueden entrar los correos autorizados.</p>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (codigo.length >= LARGO_CODIGO) void verificar(codigo)
              }}
              className="space-y-4"
            >
              <button
                type="button"
                onClick={() => {
                  setPaso('correo')
                  setError('')
                }}
                className="-ml-1 inline-flex items-center gap-1 text-sm text-tenue hover:text-texto"
              >
                <ArrowLeft className="size-4" /> Usar otro correo
              </button>
              <div>
                <p className="text-sm text-tenue">
                  Enviamos un código de {LARGO_CODIGO} dígitos a <strong className="text-texto">{correo}</strong>. También
                  aparece en el asunto del correo, así lo ves en la notificación sin abrirlo. Si no llega en un minuto, revisa spam.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="Código de acceso"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  autoFocus
                  className="entrada min-w-0 flex-1 text-center font-display text-3xl font-semibold tracking-[0.35em]"
                  placeholder={'•'.repeat(LARGO_CODIGO)}
                  value={codigo}
                  onChange={(e) => alEscribirCodigo(e.target.value)}
                />
                {puedePegar && (
                  <button
                    type="button"
                    onClick={() => void pegarCodigo()}
                    className="inline-flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-superficie-2 px-3 text-xs font-medium text-tenue transition hover:bg-borde hover:text-texto"
                  >
                    <ClipboardPaste className="size-5" />
                    Pegar
                  </button>
                )}
              </div>
              <p className="-mt-2 text-xs text-tenue">Si lo copias desde el correo, se ingresa solo al pegarlo.</p>
              {error && <p className="rounded-xl bg-peligro/10 px-3 py-2 text-sm text-peligro">{error}</p>}
              <Boton type="submit" tamano="lg" className="w-full" cargando={cargando} disabled={codigo.length < LARGO_CODIGO}>
                Entrar
              </Boton>
              <button
                type="button"
                disabled={espera > 0 || cargando}
                onClick={() => void pedirCodigo()}
                className="w-full text-center text-sm font-medium text-violeta disabled:text-tenue"
              >
                {espera > 0 ? `Reenviar código en ${espera} s` : 'Reenviar código'}
              </button>
            </form>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-tenue">Ingresas una sola vez en cada dispositivo.</p>
      </div>
    </div>
  )
}
