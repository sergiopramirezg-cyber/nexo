import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const clavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !clavePublica) {
  throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY')
}

// La clave pública es segura en el navegador: la base de datos solo entrega datos
// a miembros activos con sesión (reglas de acceso por fila).
export const supabase = createClient(url, clavePublica, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'nexo-sesion',
  },
})
