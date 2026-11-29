import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lightbulb, Radar } from 'lucide-react'
import { useUI } from '../lib/ui'
import { crearRegistro } from '../lib/acciones'
import { avisar } from '../lib/avisos'
import { TIPOS_OPORTUNIDAD } from '../lib/formato'
import type { TipoOportunidad, TipoRegistro } from '../lib/types'
import { Hoja } from './Hoja'
import { Boton } from './ui'
import { ICONO_TIPO_OPORTUNIDAD } from './Tarjetas'

const TEXTOS = {
  oportunidad: {
    ejemplo: 'Ej: Coordinar turnos en el trabajo es un caos',
    descripcion: 'Qué se detectó y por qué importa (opcional)',
    boton: 'Crear oportunidad',
    listo: 'Oportunidad creada. Puedes completarla cuando quieras.',
  },
  idea: {
    ejemplo: 'Ej: App para intercambiar turnos entre compañeros',
    descripcion: 'Qué es y cómo funciona (opcional)',
    boton: 'Crear idea',
    listo: 'Idea creada. Puedes completarla cuando quieras.',
  },
} as const

export function CrearRegistro() {
  const crear = useUI((s) => s.crear)
  const cerrar = useUI((s) => s.cerrarCrear)
  const navegar = useNavigate()
  const [tipo, setTipo] = useState<TipoRegistro>('oportunidad')
  const [tipoOportunidad, setTipoOportunidad] = useState<TipoOportunidad | null>(null)
  const [titulo, setTitulo] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (crear) {
      setTipo(crear === 'elegir' ? 'oportunidad' : crear)
      setTipoOportunidad(null)
      setTitulo('')
      setDescripcion('')
    }
  }, [crear])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return
    setGuardando(true)
    const nuevo = await crearRegistro(tipo, { titulo, descripcion, tipoOportunidad })
    setGuardando(false)
    if (!nuevo) return
    cerrar()
    avisar(TEXTOS[tipo].listo)
    navegar(`/${tipo}/${nuevo.id}`)
  }

  const t = TEXTOS[tipo]
  return (
    <Hoja abierta={!!crear} onCerrar={cerrar} titulo="Crear">
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(['oportunidad', 'idea'] as const).map((op) => {
            const activo = tipo === op
            const Icono = op === 'oportunidad' ? Radar : Lightbulb
            const coral = op === 'oportunidad'
            return (
              <button
                key={op}
                type="button"
                onClick={() => setTipo(op)}
                aria-pressed={activo}
                className={`flex flex-col items-start gap-2 rounded-2xl border-2 p-3 text-left transition sm:flex-row sm:items-center sm:gap-3 ${
                  activo
                    ? coral ? 'border-coral bg-coral/8' : 'border-turquesa bg-turquesa/8'
                    : 'border-borde hover:border-tenue/40'
                }`}
              >
                <span
                  className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${
                    coral ? 'bg-coral/15 text-coral' : 'bg-turquesa/15 text-turquesa'
                  }`}
                >
                  <Icono className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold">{coral ? 'Oportunidad' : 'Idea'}</span>
                  <span className="block text-xs leading-tight text-tenue">
                    {coral ? 'Un dolor, necesidad o negocio posible' : 'App, sistema, negocio o proyecto'}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        {tipo === 'oportunidad' && (
          <div>
            <span className="mb-1.5 block text-sm font-medium">
              Tipo <span className="font-normal text-tenue">(opcional)</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TIPOS_OPORTUNIDAD.map((op) => {
                const Icono = ICONO_TIPO_OPORTUNIDAD[op.valor]
                const activo = tipoOportunidad === op.valor
                return (
                  <button
                    key={op.valor}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setTipoOportunidad(activo ? null : op.valor)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                      activo ? 'border-coral bg-coral text-white' : 'border-borde text-tenue hover:border-coral/50 hover:text-texto'
                    }`}
                  >
                    <Icono className="size-4" />
                    {op.etiqueta}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="nuevo-titulo" className="mb-1.5 block text-sm font-medium">
            Título
          </label>
          <input
            id="nuevo-titulo"
            className="entrada"
            autoFocus
            required
            maxLength={200}
            placeholder={t.ejemplo}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="nuevo-desc" className="mb-1.5 block text-sm font-medium">
            Descripción
          </label>
          <textarea
            id="nuevo-desc"
            className="entrada"
            placeholder={t.descripcion}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-tenue">Solo el título es obligatorio. El resto lo puede completar cualquiera después.</p>
        </div>
        <Boton
          type="submit"
          variante={tipo === 'oportunidad' ? 'coral' : 'turquesa'}
          tamano="lg"
          className="w-full"
          cargando={guardando}
          disabled={!titulo.trim()}
        >
          {t.boton}
        </Boton>
      </form>
    </Hoja>
  )
}
