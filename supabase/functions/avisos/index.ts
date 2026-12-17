// Nexo · Función de avisos por correo (Supabase Edge Function)
// La llama la propia base de datos (nunca la página):
//   - "inmediato": al asignarte un paso o mencionarte
//   - "diario":    recordatorio de pasos que vencen hoy o mañana
//   - "novedades": resumen diario de lo que hicieron los demás (quien eligió "diario")
//   - "semanal":   resumen de novedades de los últimos 7 días (quien eligió "semanal")
//   - "prueba":    correo de prueba pedido desde el perfil
// Secretos necesarios en Supabase: GMAIL_APP_PASSWORD (contraseña de aplicación de nexo.ideas.app@gmail.com)

import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const REMITENTE = 'nexo.ideas.app@gmail.com'
const URL_APP = 'https://sergiopramirezg-cyber.github.io/nexo/'
const ZONA = 'America/Santiago'

const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const transporte = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: { user: REMITENTE, pass: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s/g, '') },
})

interface Miembro { id: string; email: string; nombre: string | null; activo: boolean; avisos_correo: boolean; resumen: 'diario' | 'semanal' | 'ninguno' }

const responder = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json' } })

const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const nombreDe = (m?: Pick<Miembro, 'nombre' | 'email'> | null) => (m?.nombre?.trim() || m?.email.split('@')[0] || 'Alguien')
const primerNombre = (m?: Pick<Miembro, 'nombre' | 'email'> | null) => nombreDe(m).split(/\s+/)[0]

/** Fecha AAAA-MM-DD en Chile, desplazada n días */
function fechaChile(desplazamientoDias = 0): string {
  const d = new Date(Date.now() + desplazamientoDias * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function fechaBonita(iso: string | null): string {
  if (!iso) return ''
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** Plantilla común de los correos, con la estética de Nexo */
function plantilla(saludo: string, cuerpo: string, boton?: { texto: string; ruta: string }): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1f2330;">
  <p style="margin:0 0 24px;font-size:20px;font-weight:bold;">
    <span style="color:#FF6B5B;">●</span><span style="color:#c9ccd6;">━</span><span style="color:#14B8A6;">●</span>&nbsp; Nexo
  </p>
  <p style="margin:0 0 16px;font-size:16px;">${esc(saludo)}</p>
  ${cuerpo}
  ${boton ? `<p style="margin:28px 0 0;"><a href="${URL_APP}#${boton.ruta}" style="display:inline-block;background:#7C5CFF;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:12px;">${esc(boton.texto)}</a></p>` : ''}
  <p style="margin:32px 0 0;font-size:12px;color:#8b8fa3;">Puedes cambiar la frecuencia o desactivar estos avisos en Nexo → Mi perfil → Avisos por correo.</p>
</div>`
}

async function enviar(para: string, asunto: string, html: string) {
  await transporte.sendMail({ from: `"Nexo Ideas" <${REMITENTE}>`, to: para, subject: asunto, html })
  // Registro de envíos (sin el correo completo) para poder verificar en los logs
  console.log(`Correo enviado a ${para.slice(0, 3)}…@${para.split('@')[1] ?? ''}: ${asunto}`)
}

const puedeRecibir = (m?: Miembro | null): m is Miembro => !!m && m.activo && m.avisos_correo && !!m.email

// ---------------------------------------------------------------- Aviso inmediato: te asignaron un paso o te mencionaron

async function inmediato(notificacionId: number) {
  const { data: n } = await supa.from('notificaciones').select('*').eq('id', notificacionId).maybeSingle()
  if (!n || !['paso_asignado', 'mencion'].includes(n.tipo) || n.correo_enviado_en) return { enviado: false, motivo: 'no aplica' }
  const { data: m } = await supa.from('miembros').select('*').eq('id', n.miembro_id).maybeSingle()
  if (!puedeRecibir(m)) return { enviado: false, motivo: 'avisos desactivados' }
  const { data: actor } = n.actor_id ? await supa.from('miembros').select('nombre,email').eq('id', n.actor_id).maybeSingle() : { data: null }

  const d = (n.detalle ?? {}) as Record<string, string | null>
  if (n.tipo === 'mencion') {
    const esOportunidad = !!n.oportunidad_id
    const cuerpo = `
    <p style="margin:0 0 16px;font-size:15px;">${esc(nombreDe(actor))} te mencionó en ${esOportunidad ? 'la oportunidad' : 'la idea'} <strong>${esc(d.titulo)}</strong>:</p>
    <p style="margin:0 0 12px;padding:14px 16px;background:#F1EEFF;border-radius:12px;font-size:15px;color:#3b2f80;">«${esc(d.extracto)}»</p>`
    await enviar(m.email, `${nombreDe(actor)} te mencionó en Nexo`, plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, {
      texto: 'Responder', ruta: esOportunidad ? `/oportunidad/${n.oportunidad_id}` : `/idea/${n.idea_id}`,
    }))
    await supa.from('notificaciones').update({ correo_enviado_en: new Date().toISOString() }).eq('id', n.id)
    return { enviado: true }
  }
  const fecha = d.fecha_limite ? `<p style="margin:0 0 8px;font-size:14px;color:#5b6070;">Fecha límite: <strong>${esc(fechaBonita(d.fecha_limite))}</strong></p>` : ''
  const cuerpo = `
    <p style="margin:0 0 16px;font-size:15px;">${esc(nombreDe(actor))} te asignó un paso en la idea <strong>${esc(d.titulo)}</strong>:</p>
    <p style="margin:0 0 12px;padding:14px 16px;background:#E8FAF7;border-radius:12px;font-size:16px;color:#0E9384;font-weight:bold;">${esc(d.paso)}</p>
    ${fecha}`
  await enviar(m.email, `Te asignaron un paso: ${d.paso ?? ''}`, plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Ver la idea', ruta: `/idea/${n.idea_id}` }))
  await supa.from('notificaciones').update({ correo_enviado_en: new Date().toISOString() }).eq('id', n.id)
  return { enviado: true }
}

// ---------------------------------------------------------------- Recordatorio diario: pasos que vencen hoy o mañana

async function diario() {
  const hoy = fechaChile(0)
  const manana = fechaChile(1)
  const { data: pasos } = await supa.from('pasos').select('*').eq('hecho', false).not('responsable_id', 'is', null).in('fecha_limite', [hoy, manana])
  if (!pasos?.length) return { enviados: 0 }
  const { data: ideas } = await supa.from('ideas').select('id,titulo,eliminado_en').in('id', [...new Set(pasos.map((p) => p.idea_id))])
  const ideaDe = new Map((ideas ?? []).filter((i) => !i.eliminado_en).map((i) => [i.id, i.titulo]))
  const { data: miembros } = await supa.from('miembros').select('*').in('id', [...new Set(pasos.map((p) => p.responsable_id))])

  let enviados = 0
  for (const m of (miembros ?? []) as Miembro[]) {
    if (!puedeRecibir(m)) continue
    const suyos = pasos.filter((p) => p.responsable_id === m.id && ideaDe.has(p.idea_id))
    if (!suyos.length) continue
    const filas = suyos.map((p) => `
      <li style="margin:0 0 10px;">
        <strong>${esc(p.descripcion)}</strong><br/>
        <span style="font-size:13px;color:#5b6070;">${esc(ideaDe.get(p.idea_id))} · ${p.fecha_limite === hoy ? '<span style="color:#E5484D;font-weight:bold;">vence hoy</span>' : 'vence mañana'}</span>
      </li>`).join('')
    const cuerpo = `<p style="margin:0 0 12px;font-size:15px;">Tienes ${suyos.length === 1 ? 'un paso que vence' : `${suyos.length} pasos que vencen`} pronto:</p><ul style="margin:0;padding-left:20px;font-size:15px;">${filas}</ul>`
    await enviar(m.email, suyos.length === 1 ? `Recordatorio: ${suyos[0].descripcion}` : `Recordatorio: ${suyos.length} pasos por vencer`, plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Ver mis pendientes', ruta: '/pendientes' }))
    enviados++
  }
  return { enviados }
}

// ---------------------------------------------------------------- Resumen semanal

async function semanal() {
  const desde = new Date(Date.now() - 7 * 86400000).toISOString()
  const [{ data: ops }, { data: ids }, { data: act }, { data: miembros }, { data: pasos }] = await Promise.all([
    supa.from('oportunidades').select('id,titulo').is('eliminado_en', null).gte('creado_en', desde).order('creado_en', { ascending: false }),
    supa.from('ideas').select('id,titulo').is('eliminado_en', null).gte('creado_en', desde).order('creado_en', { ascending: false }),
    supa.from('actividad').select('accion').gte('creado_en', desde),
    supa.from('miembros').select('*').eq('activo', true),
    supa.from('pasos').select('responsable_id,hecho,idea_id').eq('hecho', false),
  ])
  const acciones = act ?? []
  const comentarios = acciones.filter((a) => a.accion === 'comentar').length
  const completados = acciones.filter((a) => a.accion === 'completar_paso').length
  const vinculos = acciones.filter((a) => a.accion === 'enlazar').length
  const hubo = (ops?.length ?? 0) + (ids?.length ?? 0) + comentarios + completados + vinculos > 0
  if (!hubo) return { enviados: 0, motivo: 'sin novedades' }

  const lista = (items: { id: string; titulo: string }[] | null, tipo: 'oportunidad' | 'idea', color: string) =>
    (items ?? []).slice(0, 5).map((x) => `<li style="margin:0 0 6px;"><a href="${URL_APP}#/${tipo}/${x.id}" style="color:${color};text-decoration:none;font-weight:bold;">${esc(x.titulo)}</a></li>`).join('')
  const cifra = (n: number, texto: string) => `<td style="padding:10px 12px;background:#F4F4F8;border-radius:10px;text-align:center;"><div style="font-size:22px;font-weight:bold;">${n}</div><div style="font-size:12px;color:#5b6070;">${texto}</div></td>`

  let enviados = 0
  for (const m of (miembros ?? []) as Miembro[]) {
    if (!puedeRecibir(m) || m.resumen !== 'semanal') continue
    const pendientes = (pasos ?? []).filter((p) => p.responsable_id === m.id).length
    const cuerpo = `
      <p style="margin:0 0 16px;font-size:15px;">Esto pasó en Nexo durante la última semana:</p>
      <table style="width:100%;border-spacing:6px;margin:0 0 16px;"><tr>
        ${cifra(ops?.length ?? 0, 'oportunidades nuevas')}${cifra(ids?.length ?? 0, 'ideas nuevas')}${cifra(comentarios, 'comentarios')}${cifra(completados, 'pasos completados')}
      </tr></table>
      ${ops?.length ? `<p style="margin:0 0 6px;font-size:14px;color:#5b6070;">Oportunidades nuevas</p><ul style="margin:0 0 14px;padding-left:20px;">${lista(ops, 'oportunidad', '#E8503F')}</ul>` : ''}
      ${ids?.length ? `<p style="margin:0 0 6px;font-size:14px;color:#5b6070;">Ideas nuevas</p><ul style="margin:0 0 14px;padding-left:20px;">${lista(ids, 'idea', '#0E9384')}</ul>` : ''}
      ${pendientes ? `<p style="margin:0;font-size:15px;">Tienes <strong>${pendientes} ${pendientes === 1 ? 'paso pendiente' : 'pasos pendientes'}</strong>.</p>` : ''}`
    await enviar(m.email, 'Resumen semanal de Nexo', plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Abrir Nexo', ruta: '/' }))
    enviados++
  }
  return { enviados }
}

// ---------------------------------------------------------------- Resumen diario: lo que hicieron los demás en las últimas 24 horas

const ESTADO_ETIQUETA: Record<string, string> = {
  propuesta: 'Propuesta', evaluacion: 'En evaluación', desarrollo: 'En desarrollo', lanzada: 'Lanzada', descartada: 'Descartada',
}
const CORAL = '#E8503F'
const TURQUESA = '#0E9384'

interface Accion { miembro_id: string | null; accion: string; tabla: string; registro_id: string | null; detalle: Record<string, unknown> | null; creado_en: string }

// Para probar: { miembro_id } limita el envío a una persona, { horas } amplía la ventana de tiempo
// y { incluir_propias } muestra también lo que hizo esa persona
async function novedades(soloMiembro?: string, horas = 24, incluirPropias = false) {
  const desde = new Date(Date.now() - horas * 3600000).toISOString()
  const { data: act } = await supa.from('actividad').select('miembro_id,accion,tabla,registro_id,detalle,creado_en')
    .gte('creado_en', desde)
    .in('accion', ['crear', 'comentar', 'cambiar_estado', 'enlazar', 'completar_paso'])
    .order('creado_en', { ascending: false })
  const acciones = (act ?? []) as Accion[]
  if (!acciones.length) return { enviados: 0, motivo: 'sin novedades' }

  // Títulos actuales (y se omite lo que ya está en la papelera)
  const idsDe = (tabla: string, campo?: string) => [...new Set(acciones.flatMap((a) =>
    campo ? (a.detalle?.[campo] ? [String(a.detalle[campo])] : []) : (a.tabla === tabla && a.registro_id ? [a.registro_id] : [])))]
  const idsOp = [...new Set([...idsDe('oportunidades'), ...idsDe('', 'oportunidad_id')])]
  const idsIdea = [...new Set([...idsDe('ideas'), ...idsDe('', 'idea_id')])]
  const [{ data: ops }, { data: ids }, { data: miembros }] = await Promise.all([
    idsOp.length ? supa.from('oportunidades').select('id,titulo').is('eliminado_en', null).in('id', idsOp) : Promise.resolve({ data: [] }),
    idsIdea.length ? supa.from('ideas').select('id,titulo').is('eliminado_en', null).in('id', idsIdea) : Promise.resolve({ data: [] }),
    supa.from('miembros').select('*'),
  ])
  const opDe = new Map((ops ?? []).map((o: { id: string; titulo: string }) => [o.id, o.titulo]))
  const ideaDe = new Map((ids ?? []).map((i: { id: string; titulo: string }) => [i.id, i.titulo]))
  const miembroDe = new Map(((miembros ?? []) as Miembro[]).map((m) => [m.id, m]))
  const quien = (id: string | null) => esc(primerNombre(id ? miembroDe.get(id) : null))

  const enlace = (tipo: 'oportunidad' | 'idea', id: string, titulo: string) =>
    `<a href="${URL_APP}#/${tipo}/${id}" style="color:${tipo === 'oportunidad' ? CORAL : TURQUESA};text-decoration:none;font-weight:bold;">${esc(titulo)}</a>`
  const registro = (a: Accion) => {
    if (!a.registro_id) return null
    if (a.tabla === 'oportunidades' && opDe.has(a.registro_id)) return enlace('oportunidad', a.registro_id, opDe.get(a.registro_id)!)
    if (a.tabla === 'ideas' && ideaDe.has(a.registro_id)) return enlace('idea', a.registro_id, ideaDe.get(a.registro_id)!)
    return null
  }
  const seccion = (titulo: string, filas: string[]) => filas.length
    ? `<p style="margin:18px 0 6px;font-size:13px;font-weight:bold;letter-spacing:.02em;text-transform:uppercase;color:#8b8fa3;">${titulo}</p>
       <ul style="margin:0;padding-left:20px;font-size:15px;line-height:1.45;">${filas.slice(0, 6).map((f) => `<li style="margin:0 0 8px;">${f}</li>`).join('')}</ul>
       ${filas.length > 6 ? `<p style="margin:0;font-size:13px;color:#8b8fa3;">y ${filas.length - 6} más en Nexo</p>` : ''}`
    : ''
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  let enviados = 0
  for (const m of (miembros ?? []) as Miembro[]) {
    if (soloMiembro ? m.id !== soloMiembro || !puedeRecibir(m) : !puedeRecibir(m) || m.resumen !== 'diario') continue
    const otros = acciones.filter((a) => a.miembro_id && (incluirPropias || a.miembro_id !== m.id))

    const nuevasOp = otros.filter((a) => a.accion === 'crear' && a.tabla === 'oportunidades')
      .flatMap((a) => { const r = registro(a); return r ? [`${r} <span style="color:#8b8fa3;">· ${quien(a.miembro_id)}</span>`] : [] })
    const nuevasIdea = otros.filter((a) => a.accion === 'crear' && a.tabla === 'ideas')
      .flatMap((a) => { const r = registro(a); return r ? [`${r} <span style="color:#8b8fa3;">· ${quien(a.miembro_id)}</span>`] : [] })

    // Comentarios agrupados por registro: quiénes comentaron y el último extracto
    const porRegistro = new Map<string, Accion[]>()
    for (const a of otros.filter((a) => a.accion === 'comentar' && a.registro_id)) {
      porRegistro.set(a.registro_id!, [...(porRegistro.get(a.registro_id!) ?? []), a])
    }
    let nComentarios = 0
    const comentarios = [...porRegistro.values()].flatMap((lista) => {
      const r = registro(lista[0])
      if (!r) return []
      nComentarios += lista.length
      const autores = [...new Set(lista.map((a) => quien(a.miembro_id)))].join(', ')
      const extracto = String(lista[0].detalle?.extracto ?? '')
      return [`${autores}${lista.length > 1 ? ` (${lista.length})` : ''} en ${r}${extracto ? `<br/><span style="font-size:14px;color:#5b6070;">«${esc(extracto)}»</span>` : ''}`]
    })

    const vistosEstado = new Set<string>()
    const estados = otros.filter((a) => a.accion === 'cambiar_estado' && a.registro_id && !vistosEstado.has(a.registro_id) && vistosEstado.add(a.registro_id))
      .flatMap((a) => { const r = registro(a); return r ? [`${r} → <strong>${esc(ESTADO_ETIQUETA[String(a.detalle?.estado)] ?? a.detalle?.estado)}</strong> <span style="color:#8b8fa3;">· ${quien(a.miembro_id)}</span>`] : [] })

    const vinculos = otros.filter((a) => a.accion === 'enlazar').flatMap((a) => {
      const o = String(a.detalle?.oportunidad_id ?? ''), i = String(a.detalle?.idea_id ?? '')
      return opDe.has(o) && ideaDe.has(i) ? [`${enlace('idea', i, ideaDe.get(i)!)} responde a ${enlace('oportunidad', o, opDe.get(o)!)} <span style="color:#8b8fa3;">· ${quien(a.miembro_id)}</span>`] : []
    })

    const pasos = otros.filter((a) => a.accion === 'completar_paso')
      .flatMap((a) => { const r = registro(a); return r ? [`${quien(a.miembro_id)} completó «${esc(a.detalle?.paso)}» en ${r}`] : [] })

    const total = nuevasOp.length + nuevasIdea.length + comentarios.length + estados.length + vinculos.length + pasos.length
    if (!total) { console.log(`Sin novedades para ${primerNombre(m)}`); continue }

    const resumenAsunto = [
      nuevasOp.length && plural(nuevasOp.length, 'oportunidad nueva', 'oportunidades nuevas'),
      nuevasIdea.length && plural(nuevasIdea.length, 'idea nueva', 'ideas nuevas'),
      nComentarios && plural(nComentarios, 'comentario', 'comentarios'),
      estados.length && plural(estados.length, 'idea avanzó', 'ideas avanzaron'),
      vinculos.length && plural(vinculos.length, 'vínculo nuevo', 'vínculos nuevos'),
      pasos.length && plural(pasos.length, 'paso completado', 'pasos completados'),
    ].filter(Boolean) as string[]

    const cuerpo = `
      <p style="margin:0 0 4px;font-size:15px;">Esto hicieron los demás en Nexo ${horas === 24 ? 'desde ayer' : `en los últimos ${Math.round(horas / 24)} días`}:</p>
      ${seccion('Oportunidades nuevas', nuevasOp)}
      ${seccion('Ideas nuevas', nuevasIdea)}
      ${seccion('Conversaciones', comentarios)}
      ${seccion('Ideas que cambiaron de estado', estados)}
      ${seccion('Ideas vinculadas a oportunidades', vinculos)}
      ${seccion('Pasos completados', pasos)}`
    await enviar(m.email, `Novedades en Nexo: ${resumenAsunto.slice(0, 2).join(' y ')}`,
      plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Abrir Nexo', ruta: '/' }))
    enviados++
  }
  return { enviados }
}

// ---------------------------------------------------------------- Correo de prueba

async function prueba(miembroId: string) {
  const { data: m } = await supa.from('miembros').select('*').eq('id', miembroId).maybeSingle()
  if (!m?.activo || !m.email) return { enviado: false }
  const cuerpo = `<p style="margin:0;font-size:15px;">Este es un correo de prueba: los avisos de Nexo están funcionando. Te escribiremos cuando te asignen un paso o te mencionen, cuando un paso esté por vencer y con el resumen de novedades que elegiste en tu perfil.</p>`
  await enviar(m.email, 'Prueba de avisos de Nexo', plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Abrir Nexo', ruta: '/' }))
  return { enviado: true }
}

// ---------------------------------------------------------------- Respaldo de imágenes

/** Lista de imágenes guardadas con un enlace temporal para descargarlas (lo usa el respaldo diario) */
async function imagenes() {
  const archivos: { ruta: string; url: string }[] = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supa.storage.from('imagenes').list('', { limit: 1000, offset: desde, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw error
    const nombres = (data ?? []).filter((f) => f.id).map((f) => f.name)
    if (nombres.length) {
      const { data: urls, error: e2 } = await supa.storage.from('imagenes').createSignedUrls(nombres, 60 * 60)
      if (e2) throw e2
      for (const u of urls ?? []) if (u.signedUrl && u.path) archivos.push({ ruta: u.path, url: u.signedUrl })
    }
    if ((data ?? []).length < 1000) break
  }
  console.log(`Respaldo de imágenes: ${archivos.length} archivos`)
  return { archivos }
}

// ---------------------------------------------------------------- Entrada

Deno.serve(async (req) => {
  if (req.method !== 'POST') return responder({ ok: true })
  const { data: valido } = await supa.rpc('validar_secreto_avisos', { p_secreto: req.headers.get('x-nexo-secreto') ?? '' })
  if (!valido) return responder({ error: 'No autorizado' }, 401)
  const cuerpo = await req.json().catch(() => ({}))
  try {
    switch (cuerpo.tipo) {
      case 'inmediato': return responder(await inmediato(Number(cuerpo.notificacion_id)))
      case 'diario': return responder(await diario())
      case 'semanal': return responder(await semanal())
      case 'novedades': return responder(await novedades(cuerpo.miembro_id ? String(cuerpo.miembro_id) : undefined, Number(cuerpo.horas) || 24, cuerpo.incluir_propias === true))
      case 'prueba': return responder(await prueba(String(cuerpo.miembro_id)))
      case 'imagenes': return responder(await imagenes())
      default: return responder({ error: 'Tipo desconocido' }, 400)
    }
  } catch (e) {
    console.error('Error en avisos:', e)
    return responder({ error: String(e) }, 500)
  }
})
