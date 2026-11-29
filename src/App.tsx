import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { CircleAlert, LogOut, ShieldOff } from 'lucide-react'
import { supabase } from './lib/supabase'
import { useDatos } from './lib/datos'
import { cerrarSesion } from './lib/acciones'
import { Logo } from './components/Logo'
import { Avisos } from './components/Avisos'
import { Layout } from './components/Layout'
import { Boton } from './components/ui'
import { Ingreso } from './pages/Ingreso'
import { Inicio } from './pages/Inicio'
import { ListaIdeas, ListaOportunidades } from './pages/Listas'
import { FichaIdea, FichaOportunidad } from './pages/Ficha'
import { Papelera } from './pages/Papelera'
import { Pendientes } from './pages/Pendientes'
import { Etiquetas } from './pages/Etiquetas'
import { Cargando } from './components/ui'

// El Mapa (con su librería de gráficos) se descarga solo cuando se abre
const Mapa = lazy(() => import('./pages/Mapa').then((m) => ({ default: m.Mapa })))
import { Miembros } from './pages/Miembros'
import { Perfil } from './pages/Perfil'

export default function App() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = sesion?.user.id
  useEffect(() => {
    if (userId) void useDatos.getState().iniciar(userId)
    else useDatos.getState().detener()
  }, [userId])

  return (
    <>
      {sesion === undefined ? <PantallaCarga /> : sesion ? <Principal /> : <Ingreso />}
      <Avisos />
    </>
  )
}

function Principal() {
  const fase = useDatos((s) => s.fase)
  const error = useDatos((s) => s.error)
  const userId = useDatos((s) => s.userId)

  // Al volver a la app después de un rato (celular en segundo plano), trae los cambios que se perdieron
  useEffect(() => {
    let oculta = 0
    const alCambiar = () => {
      if (document.hidden) oculta = Date.now()
      else if (oculta && Date.now() - oculta > 30_000) void useDatos.getState().recargar()
    }
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [])

  if (fase === 'cargando') return <PantallaCarga />
  if (fase === 'sin-acceso') {
    return (
      <PantallaMensaje
        icono={<ShieldOff className="size-8 text-peligro" />}
        titulo="No tienes acceso a Nexo"
        texto="Tu correo ya no está autorizado. Si crees que es un error, habla con el administrador."
      />
    )
  }
  if (fase === 'error') {
    return (
      <PantallaMensaje
        icono={<CircleAlert className="size-8 text-peligro" />}
        titulo="No pudimos cargar Nexo"
        texto={error ?? 'Revisa tu conexión a internet.'}
        reintentar={() => userId && void useDatos.getState().iniciar(userId)}
      />
    )
  }

  return (
    <HashRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/oportunidades" element={<ListaOportunidades />} />
          <Route path="/ideas" element={<ListaIdeas />} />
          <Route path="/oportunidad/:id" element={<FichaOportunidad />} />
          <Route path="/idea/:id" element={<FichaIdea />} />
          <Route path="/mapa" element={<Suspense fallback={<Cargando texto="Cargando el mapa…" />}><Mapa /></Suspense>} />
          <Route path="/etiquetas" element={<Etiquetas />} />
          <Route path="/pendientes" element={<Pendientes />} />
          <Route path="/papelera" element={<Papelera />} />
          <Route path="/miembros" element={<Miembros />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </HashRouter>
  )
}

function PantallaCarga() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <Logo tamano={56} className="animate-pulse" />
      <p className="text-sm text-tenue">Cargando Nexo…</p>
    </div>
  )
}

function PantallaMensaje({
  icono, titulo, texto, reintentar,
}: { icono: ReactNode; titulo: string; texto: string; reintentar?: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="tarjeta w-full max-w-sm p-6 text-center">
        <div className="mx-auto mb-4 inline-flex size-14 items-center justify-center rounded-2xl bg-peligro/10">{icono}</div>
        <h1 className="text-xl font-bold">{titulo}</h1>
        <p className="mt-2 text-sm text-tenue">{texto}</p>
        <div className="mt-5 flex justify-center gap-2">
          {reintentar && <Boton onClick={reintentar}>Reintentar</Boton>}
          <Boton variante="secundario" icono={LogOut} onClick={() => void cerrarSesion()}>
            Cerrar sesión
          </Boton>
        </div>
      </div>
    </div>
  )
}
