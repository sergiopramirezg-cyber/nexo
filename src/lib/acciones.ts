import { supabase } from './supabase'
import { useDatos, type Tabla } from './datos'
import { avisar, mensajeError } from './avisos'
import type { Etiqueta, Idea, Miembro, Oportunidad, TipoOportunidad, TipoRegistro, Vinculo } from './types'

const datos = () => useDatos.getState()
const tablaDe = (tipo: TipoRegistro) => (tipo === 'oportunidad' ? 'oportunidades' : 'ideas')
const nombreDe = (tipo: TipoRegistro) => (tipo === 'oportunidad' ? 'Oportunidad' : 'Idea')
const fallo = (e: unknown) => {
  avisar(mensajeError(e), 'error')
  return null
}

// ---------------------------------------------------------------- Registros

export async function crearRegistro(
  tipo: TipoRegistro,
  campos: { titulo: string; descripcion?: string | null; tipoOportunidad?: TipoOportunidad | null },
): Promise<Oportunidad | Idea | null> {
  const tabla = tablaDe(tipo)
  const fila: Record<string, unknown> = {
    titulo: campos.titulo.trim(),
    descripcion: campos.descripcion?.trim() || null,
  }
  if (tipo === 'oportunidad' && campos.tipoOportunidad) fila.tipo = campos.tipoOportunidad
  const { data, error } = await supabase.from(tabla).insert(fila).select().single()
  if (error) return fallo(error)
  datos().guardarLocal(tabla, data)
  return data
}

export async function actualizarRegistro(
  tipo: TipoRegistro,
  id: string,
  cambios: Record<string, unknown>,
): Promise<boolean> {
  const tabla = tablaDe(tipo)
  const { data, error } = await supabase.from(tabla).update(cambios).eq('id', id).select().single()
  if (error) return !!fallo(error)
  datos().guardarLocal(tabla, data)
  return true
}

export async function enviarAPapelera(tipo: TipoRegistro, id: string) {
  const ok = await actualizarRegistro(tipo, id, { eliminado_en: new Date().toISOString() })
  if (ok) {
    avisar(`${nombreDe(tipo)} enviada a la papelera`, 'ok', {
      texto: 'Deshacer',
      hacer: () => void restaurarRegistro(tipo, id),
    })
  }
  return ok
}

export async function restaurarRegistro(tipo: TipoRegistro, id: string) {
  const ok = await actualizarRegistro(tipo, id, { eliminado_en: null })
  if (ok) avisar(`${nombreDe(tipo)} restaurada`)
  return ok
}

export async function borrarDefinitivo(tipo: TipoRegistro, id: string) {
  const { error } = await supabase.from(tablaDe(tipo)).delete().eq('id', id)
  if (error) return !!fallo(error)
  await datos().recargar()
  avisar('Eliminada definitivamente')
  return true
}

export async function vaciarPapelera() {
  const { data, error } = await supabase.rpc('vaciar_papelera')
  if (error) return !!fallo(error)
  await datos().recargar()
  avisar(`Papelera vaciada: ${data} ${data === 1 ? 'registro eliminado' : 'registros eliminados'}`)
  return true
}

// ---------------------------------------------------------------- Votos y marcas
// Se actualizan al instante en pantalla y se deshacen si la base de datos rechaza el cambio.

export async function votar(tipo: TipoRegistro, id: string, estrellas: number | null) {
  const yoId = datos().yoId
  if (!yoId) return
  const tabla: Tabla = tipo === 'oportunidad' ? 'votos_oportunidades' : 'votos_ideas'
  const columna = tipo === 'oportunidad' ? 'oportunidad_id' : 'idea_id'
  const clave = `${id}:${yoId}`
  const previo = datos()[tabla][clave]

  if (estrellas === null) {
    datos().quitarLocal(tabla, clave)
    const { error } = await supabase.from(tabla).delete().eq(columna, id).eq('miembro_id', yoId)
    if (error) {
      if (previo) datos().guardarLocal(tabla, previo)
      fallo(error)
    }
    return
  }

  const fila = { [columna]: id, miembro_id: yoId, estrellas }
  datos().guardarLocal(tabla, { ...fila, actualizado_en: new Date().toISOString() })
  const { error } = await supabase.from(tabla).upsert(fila)
  if (error) {
    if (previo) datos().guardarLocal(tabla, previo)
    else datos().quitarLocal(tabla, clave)
    fallo(error)
  }
}

async function alternarMarca(tabla: 'lo_veo' | 'interesados', columna: string, id: string) {
  const yoId = datos().yoId
  if (!yoId) return
  const clave = `${id}:${yoId}`
  const previo = datos()[tabla][clave]
  if (previo) {
    datos().quitarLocal(tabla, clave)
    const { error } = await supabase.from(tabla).delete().eq(columna, id).eq('miembro_id', yoId)
    if (error) {
      datos().guardarLocal(tabla, previo)
      fallo(error)
    }
  } else {
    const fila = { [columna]: id, miembro_id: yoId }
    datos().guardarLocal(tabla, { ...fila, creado_en: new Date().toISOString() })
    const { error } = await supabase.from(tabla).insert(fila)
    if (error) {
      datos().quitarLocal(tabla, clave)
      fallo(error)
    }
  }
}

/** "Yo también lo veo" en una oportunidad */
export const alternarLoVeo = (oportunidadId: string) => alternarMarca('lo_veo', 'oportunidad_id', oportunidadId)
/** "Me interesa participar" en una idea */
export const alternarInteres = (ideaId: string) => alternarMarca('interesados', 'idea_id', ideaId)

// ---------------------------------------------------------------- Vínculos

export async function vincular(oportunidadId: string, ideaId: string, nota: string | null) {
  const { data, error } = await supabase
    .from('vinculos')
    .insert({ oportunidad_id: oportunidadId, idea_id: ideaId, nota: nota?.trim() || null })
    .select()
    .single()
  if (error) return fallo(error)
  datos().guardarLocal('vinculos', data)
  avisar('Vinculadas')
  return data as Vinculo
}

export async function editarNotaVinculo(id: string, nota: string) {
  const { data, error } = await supabase
    .from('vinculos').update({ nota: nota.trim() || null }).eq('id', id).select().single()
  if (error) return !!fallo(error)
  datos().guardarLocal('vinculos', data)
  return true
}

export async function desvincular(id: string) {
  const previo = datos().vinculos[id]
  datos().quitarLocal('vinculos', id)
  const { error } = await supabase.from('vinculos').delete().eq('id', id)
  if (error) {
    if (previo) datos().guardarLocal('vinculos', previo)
    return !!fallo(error)
  }
  if (previo) {
    avisar('Vínculo quitado', 'ok', {
      texto: 'Deshacer',
      hacer: () => void vincular(previo.oportunidad_id, previo.idea_id, previo.nota),
    })
  }
  return true
}

// ---------------------------------------------------------------- Etiquetas

export async function crearEtiqueta(nombre: string): Promise<Etiqueta | null> {
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (!limpio) return null
  const existente = Object.values(datos().etiquetas).find(
    (e) => e.nombre.toLowerCase() === limpio.toLowerCase(),
  )
  if (existente) return existente
  const nombreFinal = limpio.charAt(0).toUpperCase() + limpio.slice(1)
  const { data, error } = await supabase.from('etiquetas').insert({ nombre: nombreFinal }).select().single()
  if (error) return fallo(error)
  datos().guardarLocal('etiquetas', data)
  return data as Etiqueta
}

// ---------------------------------------------------------------- Miembros y perfil

export async function agregarMiembro(email: string, nombre: string): Promise<Miembro | null> {
  const { data, error } = await supabase.rpc('agregar_miembro', { p_email: email, p_nombre: nombre || null })
  if (error) return fallo(error)
  datos().guardarLocal('miembros', data)
  return data as Miembro
}

export async function quitarMiembro(id: string) {
  const { error } = await supabase.rpc('quitar_miembro', { p_id: id })
  if (error) return !!fallo(error)
  await datos().recargar()
  return true
}

export async function actualizarPerfil(cambios: { nombre?: string; color?: string }) {
  const yoId = datos().yoId
  if (!yoId) return false
  const { data, error } = await supabase.from('miembros').update(cambios).eq('id', yoId).select().single()
  if (error) return !!fallo(error)
  datos().guardarLocal('miembros', data)
  return true
}

export async function cerrarSesion() {
  await supabase.auth.signOut()
}
