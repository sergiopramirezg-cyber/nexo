import { useState, type FormEvent } from 'react'
import { Check, LogOut, Mail, Monitor, Moon, Send, Smartphone, Sun } from 'lucide-react'
import { useYo } from '../lib/datos'
import { actualizarPerfil, cerrarSesion, enviarCorreoPrueba } from '../lib/acciones'
import { avisar } from '../lib/avisos'
import { PALETA_MIEMBROS } from '../lib/formato'
import { guardarTema, leerTema, type Tema } from '../lib/tema'
import type { FrecuenciaResumen } from '../lib/types'
import { Avatar, Boton, Encabezado } from '../components/ui'

const FRECUENCIAS: { valor: FrecuenciaResumen; texto: string; detalle: string; aviso: string }[] = [
  { valor: 'diario', texto: 'Diario', detalle: 'Cada mañana', aviso: 'Recibirás las novedades cada mañana' },
  { valor: 'semanal', texto: 'Semanal', detalle: 'Los lunes', aviso: 'Recibirás las novedades los lunes' },
  { valor: 'ninguno', texto: 'Ninguno', detalle: 'Sin resumen', aviso: 'Ya no recibirás el resumen de novedades' },
]

export function Perfil() {
  const yo = useYo()
  const [nombre, setNombre] = useState(yo?.nombre ?? '')
  const [color, setColor] = useState(yo?.color ?? PALETA_MIEMBROS[0])
  const [tema, setTema] = useState<Tema>(leerTema())
  const [guardando, setGuardando] = useState(false)
  const [probando, setProbando] = useState(false)

  if (!yo) return null
  const cambio = nombre.trim() !== (yo.nombre ?? '') || color !== yo.color

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!nombre.trim()) return
    setGuardando(true)
    const ok = await actualizarPerfil({ nombre: nombre.trim(), color })
    setGuardando(false)
    if (ok) avisar('Perfil actualizado')
  }

  const elegirTema = (t: Tema) => {
    setTema(t)
    guardarTema(t)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-entrar">
      <Encabezado titulo="Mi perfil" />

      <form onSubmit={guardar} className="tarjeta space-y-5 p-5">
        <div className="flex items-center gap-4">
          <Avatar miembro={{ ...yo, nombre: nombre || yo.nombre, color }} tamano={64} />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{nombre || yo.email}</p>
            <p className="truncate text-sm text-tenue">{yo.email}</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Nombre visible</span>
          <input className="entrada" required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <div>
          <span className="mb-2 block text-sm font-medium">Tu color</span>
          <div className="flex flex-wrap gap-2">
            {PALETA_MIEMBROS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={`inline-flex size-9 items-center justify-center rounded-full transition hover:scale-110 ${color === c ? 'ring-2 ring-texto ring-offset-2 ring-offset-superficie' : ''}`}
                style={{ background: c }}
              >
                {color === c && <Check className="size-4 text-white" />}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <Boton type="submit" cargando={guardando} disabled={!cambio || !nombre.trim()}>
            Guardar
          </Boton>
        </div>
      </form>

      <section className="tarjeta p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-violeta/12 text-violeta">
            <Mail className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Avisos por correo</h2>
            <p className="mt-0.5 text-sm text-tenue">Cuando te asignan un paso o te mencionan, cuando un paso está por vencer y un resumen de novedades (solo cuando las hay).</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={yo.avisos_correo}
            aria-label="Avisos por correo"
            onClick={() => void actualizarPerfil({ avisos_correo: !yo.avisos_correo }).then((ok) => ok && avisar(yo.avisos_correo ? 'Avisos por correo desactivados' : 'Avisos por correo activados'))}
            className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${yo.avisos_correo ? 'bg-violeta' : 'bg-borde'}`}
          >
            <span className={`inline-block size-5 rounded-full bg-white shadow transition ${yo.avisos_correo ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>
        {yo.avisos_correo && (
          <div className="mt-5">
            <span className="mb-2 block text-sm font-medium">Resumen de novedades</span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Resumen de novedades">
              {FRECUENCIAS.map((f) => (
                <button
                  key={f.valor}
                  type="button"
                  role="radio"
                  aria-checked={yo.resumen === f.valor}
                  onClick={() => yo.resumen !== f.valor && void actualizarPerfil({ resumen: f.valor }).then((ok) => ok && avisar(f.aviso))}
                  className={`rounded-2xl border-2 px-2 py-2.5 text-center transition ${
                    yo.resumen === f.valor ? 'border-violeta bg-violeta/8' : 'border-borde hover:border-violeta/40'
                  }`}
                >
                  <span className={`block text-sm font-semibold ${yo.resumen === f.valor ? 'text-texto' : 'text-tenue'}`}>{f.texto}</span>
                  <span className="mt-0.5 block text-xs leading-tight text-tenue">{f.detalle}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {yo.avisos_correo && (
          <Boton
            variante="secundario"
            tamano="sm"
            icono={Send}
            cargando={probando}
            className="mt-4"
            onClick={async () => {
              setProbando(true)
              await enviarCorreoPrueba()
              setProbando(false)
            }}
          >
            Enviarme un correo de prueba
          </Boton>
        )}
      </section>

      <section className="tarjeta p-5">
        <h2 className="mb-3 font-semibold">Apariencia</h2>
        <div className="grid grid-cols-3 gap-2">
          {([
            { valor: 'claro', texto: 'Claro', icono: Sun },
            { valor: 'oscuro', texto: 'Oscuro', icono: Moon },
            { valor: 'auto', texto: 'Automático', icono: Monitor },
          ] as const).map(({ valor, texto, icono: Icono }) => (
            <button
              key={valor}
              type="button"
              aria-pressed={tema === valor}
              onClick={() => elegirTema(valor)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 py-3 text-sm font-medium transition ${
                tema === valor ? 'border-violeta bg-violeta/8 text-texto' : 'border-borde text-tenue hover:text-texto'
              }`}
            >
              <Icono className="size-5" />
              {texto}
            </button>
          ))}
        </div>
      </section>

      <section className="tarjeta p-5">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Smartphone className="size-5 text-violeta" /> Nexo en tu celular
        </h2>
        <p className="text-sm text-tenue">Agrégalo a tu pantalla de inicio para abrirlo como una app y no tener que volver a ingresar.</p>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="rounded-xl bg-superficie-2 px-3 py-2">
            <strong>iPhone (Safari):</strong> toca Compartir → «Agregar a pantalla de inicio».
          </li>
          <li className="rounded-xl bg-superficie-2 px-3 py-2">
            <strong>Android (Chrome):</strong> toca el menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».
          </li>
        </ul>
      </section>

      <Boton variante="secundario" icono={LogOut} className="w-full !text-peligro" onClick={() => void cerrarSesion()}>
        Cerrar sesión en este dispositivo
      </Boton>
    </div>
  )
}
