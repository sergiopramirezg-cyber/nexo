import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CopyCheck, Lightbulb, Radar } from 'lucide-react'
import { useUI } from '../lib/ui'
import { crearRegistro } from '../lib/acciones'
import { avisar } from '../lib/avisos'
import { TIPOS_OPORTUNIDAD, normalizar } from '../lib/formato'
import { useDatos } from '../lib/datos'
import type { TipoOportunidad, TipoRegistro } from '../lib/types'
import { Hoja } from './Hoja'
import { Boton } from './ui'
import { ICONO_TIPO_OPORTUNIDAD } from './Tarjetas'
import { EditorImagenes, useEditorImagenes } from './Imagenes'
import { MAX_IMAGENES_REGISTRO } from '../lib/imagenes'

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


const VACIAS = new Set(['de', 'la', 'el', 'los', 'las', 'en', 'y', 'para', 'con', 'por', 'un', 'una', 'que', 'del', 'al', 'es', 'se', 'su', 'sus', 'lo', 'sin', 'mas', 'muy', 'como', 'app'])
const palabras = (t: string) => new Set(normalizar(t).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 2 && !VACIAS.has(p)))

/** Registros con un título parecido (para evitar duplicados) */
function useParecidos(tipo: TipoRegistro, titulo: string) {
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  return useMemo(() => {
    const nuevas = palabras(titulo)
    if (normalizar(titulo).trim().length < 4 || !nuevas.size) return []
    const fuente = Object.values(tipo === 'oportunidad' ? oportunidades : ideas).filter((r) => !r.eliminado_en)
    return fuente
      .map((r) => {
        const otras = palabras(r.titulo)
        const comunes = [...nuevas].filter((p) => otras.has(p)).length
        const contiene = normalizar(r.titulo).includes(normalizar(titulo).trim()) || normalizar(titulo).includes(normalizar(r.titulo))
        return { r, puntaje: contiene ? 1 : comunes / Math.max(1, Math.min(nuevas.size, otras.size)) }
      })
      .filter((x) => x.puntaje >= 0.5)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 3)
      .map((x) => x.r)
  }, [tipo, titulo, oportunidades, ideas])
}

export function CrearRegistro() {
  const crear = useUI((s) => s.crear)
  const cerrarHoja = useUI((s) => s.cerrarCrear)
  const navegar = useNavigate()
  const [tipo, setTipo] = useState<TipoRegistro>('oportunidad')
  const [tipoOportunidad, setTipoOportunidad] = useState<TipoOportunidad | null>(null)
  const [titulo, setTitulo] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [imagenes, setImagenes] = useState<string[]>([])
  const editorImagenes = useEditorImagenes(imagenes, setImagenes, MAX_IMAGENES_REGISTRO)
  const [guardando, setGuardando] = useState(false)
  const parecidos = useParecidos(tipo, titulo)
  /** Cerrar sin crear: lo subido se borra */
  const cerrar = () => {
    editorImagenes.descartar()
    cerrarHoja()
  }

  useEffect(() => {
    if (crear) {
      setTipo(crear === 'elegir' ? 'oportunidad' : crear)
      setTipoOportunidad(null)
      setTitulo('')
      setDescripcion('')
      setImagenes([])
    }
  }, [crear])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return
    setGuardando(true)
    const nuevo = await crearRegistro(tipo, { titulo, descripcion, tipoOportunidad, imagenes })
    setGuardando(false)
    if (!nuevo) return
    editorImagenes.confirmar()
    cerrarHoja()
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
          {parecidos.length > 0 && (
            <div className="mt-2 rounded-xl bg-[#F59E0B]/12 px-3 py-2 text-sm animate-entrar">
              <p className="flex items-center gap-1.5 font-medium text-[#B45309] dark:text-[#FBBF24]">
                <CopyCheck className="size-4" /> ¿Ya existe? Hay {parecidos.length === 1 ? 'una parecida' : 'algunas parecidas'}:
              </p>
              <ul className="mt-1 space-y-0.5">
                {parecidos.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => {
                        cerrar()
                        navegar(`/${tipo}/${r.id}`)
                      }}
                      className="text-left text-texto underline decoration-borde underline-offset-2 hover:decoration-texto"
                    >
                      {r.titulo}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-tenue">Si es lo mismo, mejor complementa la existente. Si no, sigue creando.</p>
            </div>
          )}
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
            onPaste={editorImagenes.alPegar}
            onChange={(e) => setDescripcion(e.target.value)}
          />
          <div className="mt-2">
            <EditorImagenes editor={editorImagenes} ayuda={false} />
          </div>
          <p className="mt-2 text-xs text-tenue">Solo el título es obligatorio. El resto lo puede completar cualquiera después.</p>
        </div>
        <Boton
          type="submit"
          variante={tipo === 'oportunidad' ? 'coral' : 'turquesa'}
          tamano="lg"
          className="w-full"
          cargando={guardando}
          disabled={!titulo.trim() || editorImagenes.ocupado}
        >
          {editorImagenes.ocupado ? 'Subiendo imagen…' : t.boton}
        </Boton>
      </form>
    </Hoja>
  )
}
