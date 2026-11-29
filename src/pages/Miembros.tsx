import { useMemo, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Shield, UserCheck, UserPlus, UserX } from 'lucide-react'
import { useDatos, useEsAdmin } from '../lib/datos'
import { agregarMiembro, quitarMiembro } from '../lib/acciones'
import { avisar } from '../lib/avisos'
import { haceTiempo, nombreVisible } from '../lib/formato'
import type { Miembro } from '../lib/types'
import { Confirmar } from '../components/Hoja'
import { Avatar, Boton, Encabezado } from '../components/ui'

export function Miembros() {
  const esAdmin = useEsAdmin()
  const miembros = useDatos((s) => s.miembros)
  const yoId = useDatos((s) => s.yoId)
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [quitar, setQuitar] = useState<Miembro | null>(null)

  const lista = useMemo(
    () => Object.values(miembros).sort((a, b) => Number(b.activo) - Number(a.activo) || nombreVisible(a).localeCompare(nombreVisible(b), 'es')),
    [miembros],
  )

  if (!esAdmin) return <Navigate to="/" replace />

  const agregar = async (e: FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    const m = await agregarMiembro(email, nombre)
    setGuardando(false)
    if (m) {
      avisar(`${nombreVisible(m)} ya puede entrar con ${m.email}`)
      setEmail('')
      setNombre('')
    }
  }

  const activos = lista.filter((m) => m.activo).length

  return (
    <div className="animate-entrar">
      <Encabezado titulo="Miembros" subtitulo={`${activos} ${activos === 1 ? 'persona tiene' : 'personas tienen'} acceso. Solo tú ves este panel.`} />

      <form onSubmit={agregar} className="tarjeta mb-6 grid grid-cols-1 gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Correo</span>
          <input className="entrada" type="email" required placeholder="nombre@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Nombre <span className="font-normal text-tenue">(opcional)</span></span>
          <input className="entrada" placeholder="Como lo verán los demás" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <Boton type="submit" icono={UserPlus} cargando={guardando} className="h-[46px]">
          Agregar
        </Boton>
      </form>

      <ul className="space-y-2">
        {lista.map((m) => (
          <li key={m.id} className={`tarjeta flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap ${m.activo ? '' : 'opacity-60'}`}>
            <Avatar miembro={m} tamano={40} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-medium">
                <span className="truncate">{nombreVisible(m)}</span>
                {m.rol === 'admin' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violeta/12 px-2 py-0.5 text-xs font-semibold text-violeta">
                    <Shield className="size-3" /> Admin
                  </span>
                )}
              </p>
              <p className="truncate text-sm text-tenue">{m.email}</p>
              <p className="text-xs text-tenue">
                {!m.activo
                  ? 'Sin acceso'
                  : m.ultima_visita
                    ? `Última visita ${haceTiempo(m.ultima_visita)}`
                    : m.user_id ? 'Ya ingresó' : 'Aún no ingresa'}
              </p>
            </div>
            {m.id !== yoId && (
              <div className="flex w-full justify-end sm:w-auto">
                {m.activo ? (
                  <Boton tamano="sm" variante="fantasma" icono={UserX} onClick={() => setQuitar(m)} className="hover:!text-peligro">
                    Quitar acceso
                  </Boton>
                ) : (
                  <Boton tamano="sm" variante="secundario" icono={UserCheck} onClick={async () => {
                    const r = await agregarMiembro(m.email, '')
                    if (r) avisar(`${nombreVisible(r)} recuperó el acceso`)
                  }}>
                    Devolver acceso
                  </Boton>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <Confirmar
        abierta={!!quitar}
        titulo={`¿Quitar el acceso a ${nombreVisible(quitar)}?`}
        texto="Perderá el acceso de inmediato en todos sus dispositivos. Sus aportes se conservan con su nombre, y puedes devolverle el acceso cuando quieras."
        textoConfirmar="Quitar acceso"
        peligro
        onCerrar={() => setQuitar(null)}
        onConfirmar={async () => {
          if (!quitar) return
          const nombreQuitado = nombreVisible(quitar)
          setQuitar(null)
          if (await quitarMiembro(quitar.id)) avisar(`${nombreQuitado} ya no tiene acceso`)
        }}
      />
    </div>
  )
}
