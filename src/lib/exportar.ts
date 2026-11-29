import type { Cell, Row, Sheet } from 'write-excel-file/browser'
import { useDatos } from './datos'
import { avisar, mensajeError } from './avisos'
import { estadoInfo, hoyISO, nombreVisible, tipoIdeaEtiqueta, tipoOportunidadInfo } from './formato'
import type { Enlace } from './types'

const encabezado = (texto: string): Cell => ({ value: texto, fontWeight: 'bold', backgroundColor: '#EEEAFE' })
const fecha = (iso: string | null | undefined): Cell =>
  iso ? { value: new Date(iso), type: Date, format: 'dd/mm/yyyy' } : null
const fechaSimple = (iso: string | null): Cell => {
  if (!iso) return null
  const [a, m, d] = iso.split('-').map(Number)
  return { value: new Date(a, m - 1, d), type: Date, format: 'dd/mm/yyyy' }
}
const numero = (n: number | null): Cell => (n === null ? null : { value: n, type: Number, format: '0.0' })
const enlaces = (lista: Enlace[]) => lista.filter((e) => e.url).map((e) => (e.titulo ? `${e.titulo}: ${e.url}` : e.url)).join('\n')

function hoja(nombre: string, columnas: { titulo: string; ancho: number }[], filas: Row[]): Sheet<Blob> {
  return {
    sheet: nombre,
    data: [columnas.map((c) => encabezado(c.titulo)), ...filas],
    columns: columnas.map((c) => ({ width: c.ancho })),
    stickyRowsCount: 1,
  }
}

/** Descarga un Excel con oportunidades, ideas, vínculos y pasos (sin lo que está en la papelera) */
export async function exportarExcel() {
  try {
    const { default: escribirExcel } = await import('write-excel-file/browser')
    const s = useDatos.getState()
    const miembro = (id: string | null) => (id ? nombreVisible(s.miembros[id]) : '')
    const etiquetas = (ids: string[]) => ids.map((id) => s.etiquetas[id]?.nombre).filter(Boolean).join(', ')
    const oportunidades = Object.values(s.oportunidades).filter((o) => !o.eliminado_en).sort((a, b) => a.creado_en.localeCompare(b.creado_en))
    const ideas = Object.values(s.ideas).filter((i) => !i.eliminado_en).sort((a, b) => a.creado_en.localeCompare(b.creado_en))
    const vivas = new Set([...oportunidades.map((o) => o.id), ...ideas.map((i) => i.id)])
    const vinculos = Object.values(s.vinculos).filter((v) => vivas.has(v.oportunidad_id) && vivas.has(v.idea_id))
    const pasos = Object.values(s.pasos).filter((p) => vivas.has(p.idea_id))

    const votos = (lista: { estrellas: number }[]) => (lista.length ? lista.reduce((t, v) => t + v.estrellas, 0) / lista.length : null)
    const votosO = Object.values(s.votos_oportunidades)
    const votosI = Object.values(s.votos_ideas)

    const hojaOportunidades = hoja('Oportunidades', [
      { titulo: 'Título', ancho: 40 }, { titulo: 'Tipo', ancho: 22 }, { titulo: 'Qué se detectó y por qué importa', ancho: 50 },
      { titulo: 'A quién afecta o beneficia', ancho: 30 }, { titulo: 'Ejemplo real o contexto', ancho: 40 }, { titulo: 'Etiquetas', ancho: 22 },
      { titulo: 'Relevancia (promedio)', ancho: 12 }, { titulo: 'Votos', ancho: 8 }, { titulo: 'Lo ven', ancho: 8 },
      { titulo: 'Ideas vinculadas', ancho: 40 }, { titulo: 'Enlaces', ancho: 40 }, { titulo: 'Autor', ancho: 18 },
      { titulo: 'Creada', ancho: 12 }, { titulo: 'Última edición', ancho: 14 },
    ], oportunidades.map((o) => {
      const vs = votosO.filter((v) => v.oportunidad_id === o.id)
      return [
        o.titulo, tipoOportunidadInfo(o.tipo)?.etiqueta ?? '', o.descripcion ?? '', o.a_quien_afecta ?? '', o.ejemplo ?? '',
        etiquetas(o.etiquetas), numero(votos(vs)), vs.length, Object.values(s.lo_veo).filter((m) => m.oportunidad_id === o.id).length,
        vinculos.filter((v) => v.oportunidad_id === o.id).map((v) => s.ideas[v.idea_id]?.titulo).join('\n'),
        enlaces(o.enlaces), miembro(o.autor_id), fecha(o.creado_en), fecha(o.editado_en),
      ]
    }))

    const hojaIdeas = hoja('Ideas', [
      { titulo: 'Título', ancho: 40 }, { titulo: 'Estado', ancho: 15 }, { titulo: 'Tipo', ancho: 12 }, { titulo: 'Qué es y cómo funciona', ancho: 50 },
      { titulo: 'Cómo generaría ingresos', ancho: 35 }, { titulo: 'Competencia o alternativas', ancho: 35 }, { titulo: 'Etiquetas', ancho: 22 },
      { titulo: 'Potencial (promedio)', ancho: 12 }, { titulo: 'Votos', ancho: 8 }, { titulo: 'Interesados', ancho: 10 },
      { titulo: 'Oportunidades que aprovecha', ancho: 40 }, { titulo: 'Pasos hechos', ancho: 12 }, { titulo: 'Enlaces', ancho: 40 },
      { titulo: 'Autor', ancho: 18 }, { titulo: 'Creada', ancho: 12 },
    ], ideas.map((i) => {
      const vs = votosI.filter((v) => v.idea_id === i.id)
      const ps = pasos.filter((p) => p.idea_id === i.id)
      return [
        i.titulo, estadoInfo(i.estado).etiqueta, tipoIdeaEtiqueta(i.tipo) ?? '', i.descripcion ?? '', i.ingresos ?? '', i.competencia ?? '',
        etiquetas(i.etiquetas), numero(votos(vs)), vs.length, Object.values(s.interesados).filter((m) => m.idea_id === i.id).length,
        vinculos.filter((v) => v.idea_id === i.id).map((v) => s.oportunidades[v.oportunidad_id]?.titulo).join('\n'),
        ps.length ? `${ps.filter((p) => p.hecho).length} de ${ps.length}` : '', enlaces(i.enlaces), miembro(i.autor_id), fecha(i.creado_en),
      ]
    }))

    const hojaVinculos = hoja('Vínculos', [
      { titulo: 'Oportunidad', ancho: 40 }, { titulo: 'Idea', ancho: 40 }, { titulo: 'Cómo la aprovecha', ancho: 50 },
      { titulo: 'Vinculó', ancho: 18 }, { titulo: 'Fecha', ancho: 12 },
    ], vinculos.map((v) => [s.oportunidades[v.oportunidad_id]?.titulo ?? '', s.ideas[v.idea_id]?.titulo ?? '', v.nota ?? '', miembro(v.creado_por), fecha(v.creado_en)]))

    const hojaPasos = hoja('Próximos pasos', [
      { titulo: 'Idea', ancho: 40 }, { titulo: 'Paso', ancho: 45 }, { titulo: 'Responsable', ancho: 18 },
      { titulo: 'Fecha límite', ancho: 12 }, { titulo: 'Estado', ancho: 12 }, { titulo: 'Completado el', ancho: 14 },
    ], pasos
      .sort((a, b) => (a.fecha_limite ?? '9999').localeCompare(b.fecha_limite ?? '9999'))
      .map((p) => [s.ideas[p.idea_id]?.titulo ?? '', p.descripcion, miembro(p.responsable_id), fechaSimple(p.fecha_limite), p.hecho ? 'Hecho' : 'Pendiente', fecha(p.hecho_en)]))

    await escribirExcel([hojaOportunidades, hojaIdeas, hojaVinculos, hojaPasos]).toFile(`nexo-${hoyISO()}.xlsx`)
    avisar('Excel descargado')
  } catch (e) {
    avisar(mensajeError(e), 'error')
  }
}
