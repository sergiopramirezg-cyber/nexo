import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ChevronRight, FileSpreadsheet, House, Lightbulb, ListChecks, LoaderCircle, LogOut, Network, Plus, Radar, Search, Tags, Trash2, UserRound, Users, type LucideIcon } from 'lucide-react'
import { useCantidadPendientes } from '../pages/Pendientes'
import { Campana } from './Campana'
import { useEsAdmin, useYo } from '../lib/datos'
import { useUI } from '../lib/ui'
import { cerrarSesion } from '../lib/acciones'
import { nombreVisible } from '../lib/formato'
import { exportarExcel } from '../lib/exportar'
import { Marca } from './Logo'
import { Avatar } from './ui'
import { Hoja } from './Hoja'
import { Buscador } from './Buscador'
import { CrearRegistro } from './CrearRegistro'

interface ItemNav {
  a: string
  texto: string
  icono: LucideIcon
  color: string
}

const PRINCIPAL: ItemNav[] = [
  { a: '/', texto: 'Inicio', icono: House, color: 'text-violeta' },
  { a: '/oportunidades', texto: 'Oportunidades', icono: Radar, color: 'text-coral' },
  { a: '/ideas', texto: 'Ideas', icono: Lightbulb, color: 'text-turquesa' },
  { a: '/mapa', texto: 'Mapa', icono: Network, color: 'text-violeta' },
  { a: '/pendientes', texto: 'Pendientes', icono: ListChecks, color: 'text-turquesa' },
]

/** Contador rojo pequeño (pendientes) */
function Contador({ n, flotante }: { n: number; flotante?: boolean }) {
  if (!n) return null
  return (
    <span
      className={`inline-flex min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold leading-4 text-white ${
        flotante ? 'absolute -right-1 -top-1' : 'ml-auto'
      }`}
    >
      {n > 9 ? '9+' : n}
    </span>
  )
}

function claseLateral({ isActive }: { isActive: boolean }) {
  return `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${
    isActive ? 'bg-superficie-2 text-texto' : 'text-tenue hover:bg-superficie-2/70 hover:text-texto'
  }`
}

export function Layout({ children }: { children: ReactNode }) {
  const yo = useYo()
  const esAdmin = useEsAdmin()
  const abrirBuscar = useUI((s) => s.abrirBuscar)
  const abrirCrear = useUI((s) => s.abrirCrear)
  const editando = useUI((s) => s.editando)
  const pendientes = useCantidadPendientes()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()

  // Atajo Ctrl+K / Cmd+K para buscar
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        abrirBuscar()
      }
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abrirBuscar])

  // Volver arriba al cambiar de vista
  useEffect(() => {
    window.scrollTo(0, 0)
    setMenu(false)
  }, [pathname])

  const crearSegunVista = () => {
    if (pathname.startsWith('/oportunidad')) abrirCrear('oportunidad')
    else if (pathname.startsWith('/idea')) abrirCrear('idea')
    else abrirCrear()
  }

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Barra lateral (PC) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-borde bg-superficie px-4 py-5 md:flex">
        <Link to="/" className="px-2">
          <Marca />
        </Link>
        <nav className="mt-8 space-y-1">
          {PRINCIPAL.map(({ a, texto, icono: Icono, color }) => (
            <NavLink key={a} to={a} end={a === '/'} className={claseLateral}>
              {({ isActive }) => (
                <>
                  <Icono className={`size-5 ${isActive ? color : ''}`} />
                  {texto}
                  {a === '/pendientes' && <Contador n={pendientes} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-6 space-y-1 border-t border-borde pt-6">
          <NavLink to="/papelera" className={claseLateral}>
            <Trash2 className="size-5" /> Papelera
          </NavLink>
          {esAdmin && (
            <NavLink to="/miembros" className={claseLateral}>
              <Users className="size-5" /> Miembros
            </NavLink>
          )}
          {esAdmin && (
            <NavLink to="/etiquetas" className={claseLateral}>
              <Tags className="size-5" /> Etiquetas
            </NavLink>
          )}
          <BotonExportar clase={claseLateral({ isActive: false })} />
        </div>
        <NavLink
          to="/perfil"
          className={({ isActive }) =>
            `mt-auto flex items-center gap-3 rounded-xl p-2 transition hover:bg-superficie-2 ${isActive ? 'bg-superficie-2' : ''}`
          }
        >
          <Avatar miembro={yo} tamano={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{nombreVisible(yo)}</span>
            <span className="block text-xs text-tenue">Ver perfil</span>
          </span>
        </NavLink>
      </aside>

      {/* Barra superior */}
      <header className="sticky top-0 z-20 border-b border-borde/70 bg-fondo/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 md:h-16">
          <Link to="/" className="md:hidden">
            <Marca tamano={26} />
          </Link>
          <button
            type="button"
            onClick={abrirBuscar}
            className="hidden h-10 max-w-md flex-1 items-center gap-2 rounded-xl border border-borde bg-superficie px-3 text-sm text-tenue shadow-suave transition hover:border-tenue/40 md:flex"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">Buscar oportunidades e ideas…</span>
            <kbd className="rounded-md border border-borde px-1.5 py-0.5 font-sans text-[11px]">Ctrl K</kbd>
          </button>
          <div className="ml-auto hidden md:block">
            <Campana />
          </div>
          <div className="ml-auto flex items-center gap-0.5 md:hidden">
            <Campana />
            <button type="button" onClick={abrirBuscar} aria-label="Buscar" className="rounded-full p-2.5 text-tenue hover:bg-superficie-2">
              <Search className="size-5" />
            </button>
            <button type="button" onClick={() => setMenu(true)} aria-label="Menú" className="rounded-full p-1">
              <Avatar miembro={yo} tamano={32} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-36 pt-5 md:pb-32 md:pt-8">{children}</main>

      {/* Barra inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-borde bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg">
          {PRINCIPAL.map(({ a, texto, icono: Icono, color }) => (
            <NavLink
              key={a}
              to={a}
              end={a === '/'}
              className={({ isActive }) =>
                `flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition ${isActive ? 'text-texto' : 'text-tenue'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`relative rounded-full px-3 py-1 transition ${isActive ? 'bg-superficie-2' : ''}`}>
                    <Icono className={`size-5 ${isActive ? color : ''}`} />
                    {a === '/pendientes' && <Contador n={pendientes} flotante />}
                  </span>
                  <span className="max-w-full truncate">{texto}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Botón flotante "+" */}
      {!editando && <button
        type="button"
        onClick={crearSegunVista}
        aria-label="Crear oportunidad o idea"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] right-4 z-40 inline-flex size-14 items-center justify-center rounded-2xl bg-violeta text-white shadow-elevada shadow-violeta/40 transition hover:bg-violeta-fuerte active:scale-95 md:bottom-8 md:right-8"
      >
        <Plus className="size-7" strokeWidth={2.4} />
      </button>}

      {/* Menú del celular */}
      <Hoja abierta={menu} onCerrar={() => setMenu(false)} titulo={nombreVisible(yo)}>
        <div className="space-y-1">
          <ItemMenu a="/perfil" icono={UserRound} texto="Mi perfil y apariencia" />
          <ItemMenu a="/papelera" icono={Trash2} texto="Papelera" />
          {esAdmin && <ItemMenu a="/miembros" icono={Users} texto="Miembros" />}
          {esAdmin && <ItemMenu a="/etiquetas" icono={Tags} texto="Etiquetas" />}
          <BotonExportar clase="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] hover:bg-superficie-2 [&_svg]:text-tenue" />
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] text-peligro hover:bg-superficie-2"
          >
            <LogOut className="size-5" /> Cerrar sesión
          </button>
        </div>
      </Hoja>

      <Buscador />
      <CrearRegistro />
    </div>
  )
}

/** Descarga el Excel con todo (la librería se carga solo al usarla) */
function BotonExportar({ clase }: { clase: string }) {
  const [exportando, setExportando] = useState(false)
  return (
    <button
      type="button"
      disabled={exportando}
      onClick={async () => {
        setExportando(true)
        await exportarExcel()
        setExportando(false)
      }}
      className={`${clase} w-full text-left disabled:opacity-60`}
    >
      {exportando ? <LoaderCircle className="size-5 animate-spin" /> : <FileSpreadsheet className="size-5" />}
      Exportar a Excel
    </button>
  )
}

function ItemMenu({ a, icono: Icono, texto }: { a: string; icono: LucideIcon; texto: string }) {
  return (
    <Link to={a} className="flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] hover:bg-superficie-2">
      <Icono className="size-5 text-tenue" />
      <span className="flex-1">{texto}</span>
      <ChevronRight className="size-4 text-tenue" />
    </Link>
  )
}
