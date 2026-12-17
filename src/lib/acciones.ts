import { supabase } from './supabase'
import { useDatos, type Tabla } from './datos'
import { avisar, mensajeError } from './avisos'
import { borrarImagenes } from './imagenes'
import type {
  FrecuenciaResumen,
  Comentario, Etiqueta, Idea, Miembro, Oportunidad, Paso, TipoOportunidad, TipoRegistro, Vinculo,
} from './types'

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
  campos: { titulo: string; descripcion?: string | null; tipoOportunidad?: TipoOportunidad | null; imagenes?: string[] },
): Promise<Oportunidad | Idea | null> {
  const tabla = tablaDe(tipo)
  const fila: Record<string, unknown> = {
    titulo: campos.titulo.trim(),
    descripcion: campos.descripcion?.trim() || null,
  }
  if (tipo === 'oportunidad' && campos.tipoOportunidad) fila.tipo = campos.tipoOportunidad
  if (campos.imagenes?.length) fila.imagenes = campos.imagenes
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

/** Imágenes de registros y de sus comentarios (para borrarlas junto con ellos) */
function imagenesDe(registros: { tipo: TipoRegistro; id: string }[]) {
  const d = datos()
  const rutas: string[] = []
  for (const { tipo, id } of registros) {
    rutas.push(...((tipo === 'oportunidad' ? d.oportunidades[id] : d.ideas[id])?.imagenes ?? []))
    for (const c of Object.values(d.comentarios))
      if ((tipo === 'oportunidad' ? c.oportunidad_id : c.idea_id) === id) rutas.push(...(c.imagenes ?? []))
  }
  return rutas
}

export async function borrarDefinitivo(tipo: TipoRegistro, id: string) {
  const rutas = imagenesDe([{ tipo, id }])
  const { error } = await supabase.from(tablaDe(tipo)).delete().eq('id', id)
  if (error) return !!fallo(error)
  void borrarImagenes(rutas)
  await datos().recargar()
  avisar('Eliminada definitivamente')
  return true
}

export async function vaciarPapelera() {
  const d = datos()
  const rutas = imagenesDe([
    ...Object.values(d.oportunidades).filter((r) => r.eliminado_en).map((r) => ({ tipo: 'oportunidad' as const, id: r.id })),
    ...Object.values(d.ideas).filter((r) => r.eliminado_en).map((r) => ({ tipo: 'idea' as const, id: r.id })),
  ])
  const { data, error } = await supabase.rpc('vaciar_papelera')
  if (error) return !!fallo(error)
  void borrarImagenes(rutas)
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

// ---------------------------------------------------------------- Comentarios

export async function comentar(tipo: TipoRegistro, id: string, texto: string, menciones: string[], imagenes: string[] = []) {
  const fila: Record<string, unknown> = {
    oportunidad_id: tipo === 'oportunidad' ? id : null,
    idea_id: tipo === 'idea' ? id : null,
    texto: texto.trim(),
    menciones,
  }
  if (imagenes.length) fila.imagenes = imagenes
  const { data, error } = await supabase.from('comentarios').insert(fila).select().single()
  if (error) return fallo(error)
  datos().guardarLocal('comentarios', data)
  return data as Comentario
}

export async function editarComentario(id: string, texto: string, menciones: string[], imagenes?: string[]) {
  const cambios: Record<string, unknown> = { texto: texto.trim(), menciones }
  const antes = datos().comentarios[id]?.imagenes ?? []
  if (imagenes && imagenes.join('|') !== antes.join('|')) cambios.imagenes = imagenes
  const { data, error } = await supabase.from('comentarios').update(cambios).eq('id', id).select().single()
  if (error) return !!fallo(error)
  // En un comentario no hay historial: las imágenes quitadas se borran
  if (imagenes) void borrarImagenes(antes.filter((r) => !imagenes.includes(r)))
  datos().guardarLocal('comentarios', data)
  return true
}

export async function borrarComentario(id: string) {
  const rutas = datos().comentarios[id]?.imagenes ?? []
  const { error } = await supabase.from('comentarios').delete().eq('id', id)
  if (error) return !!fallo(error)
  void borrarImagenes(rutas)
  datos().quitarLocal('comentarios', id)
  avisar('Comentario eliminado')
  return true
}

// ---------------------------------------------------------------- Próximos pasos

export async function crearPaso(
  ideaId: string,
  campos: { descripcion: string; responsable_id: string | null; fecha_limite: string | null },
) {
  const { data, error } = await supabase
    .from('pasos')
    .insert({ idea_id: ideaId, ...campos, descripcion: campos.descripcion.trim() })
    .select()
    .single()
  if (error) return fallo(error)
  datos().guardarLocal('pasos', data)
  return data as Paso
}

export async function actualizarPaso(id: string, cambios: Partial<Pick<Paso, 'descripcion' | 'responsable_id' | 'fecha_limite' | 'hecho'>>) {
  const previo = datos().pasos[id]
  if (previo) datos().guardarLocal('pasos', { ...previo, ...cambios }) // al instante en pantalla
  const { data, error } = await supabase.from('pasos').update(cambios).eq('id', id).select().single()
  if (error) {
    if (previo) datos().guardarLocal('pasos', previo)
    return !!fallo(error)
  }
  datos().guardarLocal('pasos', data)
  return true
}

export async function borrarPaso(id: string) {
  const previo = datos().pasos[id]
  datos().quitarLocal('pasos', id)
  const { error } = await supabase.from('pasos').delete().eq('id', id)
  if (error) {
    if (previo) datos().guardarLocal('pasos', previo)
    return !!fallo(error)
  }
  if (previo) {
    avisar('Paso eliminado', 'ok', {
      texto: 'Deshacer',
      hacer: () =>
        void crearPaso(previo.idea_id, {
          descripcion: previo.descripcion,
          responsable_id: previo.responsable_id,
          fecha_limite: previo.fecha_limite,
        }),
    })
  }
  return true
}

// ---------------------------------------------------------------- Notificaciones

export async function marcarLeida(id: number) {
  const n = datos().notificaciones[String(id)]
  if (!n || n.leida) return
  datos().guardarLocal('notificaciones', { ...n, leida: true })
  const { error } = await supabase.from('notificaciones').update({ leida: true }).eq('id', id)
  if (error) datos().guardarLocal('notificaciones', n)
}

export async function marcarTodasLeidas() {
  const yoId = datos().yoId
  const pendientes = Object.values(datos().notificaciones).filter((n) => !n.leida)
  if (!yoId || !pendientes.length) return
  for (const n of pendientes) datos().guardarLocal('notificaciones', { ...n, leida: true })
  const { error } = await supabase.from('notificaciones').update({ leida: true }).eq('miembro_id', yoId).eq('leida', false)
  if (error) {
    for (const n of pendientes) datos().guardarLocal('notificaciones', n)
    fallo(error)
  }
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

export async function renombrarEtiqueta(id: string, nombre: string) {
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (!limpio) return false
  const { data, error } = await supabase.from('etiquetas').update({ nombre: limpio }).eq('id', id).select().single()
  if (error) return !!fallo(error)
  datos().guardarLocal('etiquetas', data)
  return true
}

export async function fusionarEtiquetas(origen: string, destino: string) {
  const { error } = await supabase.rpc('fusionar_etiquetas', { p_origen: origen, p_destino: destino })
  if (error) return !!fallo(error)
  await datos().recargar()
  avisar('Etiquetas fusionadas')
  return true
}

export async function borrarEtiqueta(id: string) {
  const { error } = await supabase.rpc('borrar_etiqueta', { p_id: id })
  if (error) return !!fallo(error)
  await datos().recargar()
  avisar('Etiqueta eliminada')
  return true
}

// ---------------------------------------------------------------- Tablero y fusiones

/** Cambia el estado de una idea al instante (tablero); se deshace si falla */
export async function cambiarEstadoIdea(id: string, estado: Idea['estado']) {
  const previa = datos().ideas[id]
  if (!previa || previa.estado === estado) return
  datos().guardarLocal('ideas', { ...previa, estado })
  const { data, error } = await supabase.from('ideas').update({ estado }).eq('id', id).select().single()
  if (error) {
    datos().guardarLocal('ideas', previa)
    fallo(error)
    return
  }
  datos().guardarLocal('ideas', data)
}

/** Administrador: pasa todo del origen al destino y deja el origen en la papelera */
export async function fusionarRegistros(tipo: TipoRegistro, origen: string, destino: string) {
  const { error } = await supabase.rpc('fusionar_registros', { p_tipo: tipo, p_origen: origen, p_destino: destino })
  if (error) return !!fallo(error)
  await datos().recargar()
  avisar('Registros fusionados. El duplicado quedó en la papelera.')
  return true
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

export async function enviarCorreoPrueba() {
  const { error } = await supabase.rpc('enviar_correo_prueba')
  if (error) return !!fallo(error)
  avisar('Correo de prueba enviado. Revisa tu bandeja en un minuto.')
  return true
}

export async function actualizarPerfil(cambios: { nombre?: string; color?: string; avisos_correo?: boolean; resumen?: FrecuenciaResumen }) {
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
