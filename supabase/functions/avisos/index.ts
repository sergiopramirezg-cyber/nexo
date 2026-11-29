// Nexo · Función de avisos por correo (Supabase Edge Function)
// La llama la propia base de datos (nunca la página):
//   - "inmediato": al asignarte un paso
//   - "diario":    recordatorio de pasos que vencen hoy o mañana
//   - "semanal":   resumen de novedades de los últimos 7 días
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

interface Miembro { id: string; email: string; nombre: string | null; activo: boolean; avisos_correo: boolean }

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
  <p style="margin:32px 0 0;font-size:12px;color:#8b8fa3;">Puedes desactivar estos avisos en Nexo → Mi perfil → Avisos por correo.</p>
</div>`
}

async function enviar(para: string, asunto: string, html: string) {
  await transporte.sendMail({ from: `"Nexo Ideas" <${REMITENTE}>`, to: para, subject: asunto, html })
}

const puedeRecibir = (m?: Miembro | null): m is Miembro => !!m && m.activo && m.avisos_correo && !!m.email

// ---------------------------------------------------------------- Aviso inmediato: te asignaron un paso

async function inmediato(notificacionId: number) {
  const { data: n } = await supa.from('notificaciones').select('*').eq('id', notificacionId).maybeSingle()
  if (!n || n.tipo !== 'paso_asignado' || n.correo_enviado_en) return { enviado: false, motivo: 'no aplica' }
  const { data: m } = await supa.from('miembros').select('*').eq('id', n.miembro_id).maybeSingle()
  if (!puedeRecibir(m)) return { enviado: false, motivo: 'avisos desactivados' }
  const { data: actor } = n.actor_id ? await supa.from('miembros').select('nombre,email').eq('id', n.actor_id).maybeSingle() : { data: null }

  const d = (n.detalle ?? {}) as Record<string, string | null>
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
    if (!puedeRecibir(m)) continue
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

// ---------------------------------------------------------------- Correo de prueba

async function prueba(miembroId: string) {
  const { data: m } = await supa.from('miembros').select('*').eq('id', miembroId).maybeSingle()
  if (!m?.activo || !m.email) return { enviado: false }
  const cuerpo = `<p style="margin:0;font-size:15px;">Este es un correo de prueba: los avisos de Nexo están funcionando. Te escribiremos cuando te asignen un paso, cuando uno esté por vencer y con un resumen cada lunes.</p>`
  await enviar(m.email, 'Prueba de avisos de Nexo', plantilla(`Hola, ${primerNombre(m)}:`, cuerpo, { texto: 'Abrir Nexo', ruta: '/' }))
  return { enviado: true }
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
      case 'prueba': return responder(await prueba(String(cuerpo.miembro_id)))
      default: return responder({ error: 'Tipo desconocido' }, 400)
    }
  } catch (e) {
    console.error('Error en avisos:', e)
    return responder({ error: String(e) }, 500)
  }
})
