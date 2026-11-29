import { useEffect, useState } from 'react'
import { History, RotateCcw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useDatos } from '../lib/datos'
import { actualizarRegistro } from '../lib/acciones'
import { avisar, mensajeError } from '../lib/avisos'
import { estadoInfo, fechaLarga, haceTiempo, nombreVisible, tipoIdeaEtiqueta, tipoOportunidadInfo } from '../lib/formato'
import type { Enlace, EstadoIdea, TipoIdea, TipoOportunidad, TipoRegistro } from '../lib/types'
import { Hoja } from './Hoja'
import { Avatar, Boton, Cargando } from './ui'

interface Version {
  id: number
  operacion: string
  miembro_id: string | null
  antes: Record<string, unknown> | null
  despues: Record<string, unknown> | null
  creado_en: string
}

const CAMPOS: Record<TipoRegistro, { clave: string; etiqueta: string }[]> = {
  oportunidad: [
    { clave: 'titulo', etiqueta: 'Título' },
    { clave: 'tipo', etiqueta: 'Tipo' },
    { clave: 'descripcion', etiqueta: 'Qué se detectó' },
    { clave: 'a_quien_afecta', etiqueta: 'A quién afecta' },
    { clave: 'ejemplo', etiqueta: 'Ejemplo' },
    { clave: 'etiquetas', etiqueta: 'Etiquetas' },
    { clave: 'enlaces', etiqueta: 'Enlaces' },
  ],
  idea: [
    { clave: 'titulo', etiqueta: 'Título' },
    { clave: 'estado', etiqueta: 'Estado' },
    { clave: 'tipo', etiqueta: 'Tipo' },
    { clave: 'descripcion', etiqueta: 'Qué es' },
    { clave: 'ingresos', etiqueta: 'Ingresos' },
    { clave: 'competencia', etiqueta: 'Competencia' },
    { clave: 'etiquetas', etiqueta: 'Etiquetas' },
    { clave: 'enlaces', etiqueta: 'Enlaces' },
  ],
}

const OPERACIONES: Record<string, string> = {
  crear: 'creó el registro',
  editar: 'editó',
  eliminar: 'lo envió a la papelera',
  restaurar: 'lo restauró',
}

const recortar = (t: string, n = 70) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** Lista de cambios entre dos versiones, en palabras */
function cambios(tipo: TipoRegistro, v: Version, nombreEtiqueta: (id: string) => string): string[] {
  if (!v.antes || !v.despues) return []
  const lista: string[] = []
  for (const { clave, etiqueta } of CAMPOS[tipo]) {
    const a = v.antes[clave]
    const d = v.despues[clave]
    if (JSON.stringify(a ?? null) === JSON.stringify(d ?? null)) continue
    if (clave === 'etiquetas') {
      const antes = new Set((a as string[]) ?? [])
      const despues = new Set((d as string[]) ?? [])
      const mas = [...despues].filter((x) => !antes.has(x)).map(nombreEtiqueta)
      const menos = [...antes].filter((x) => !despues.has(x)).map(nombreEtiqueta)
      if (mas.length) lista.push(`Agregó etiquetas: ${mas.join(', ')}`)
      if (menos.length) lista.push(`Quitó etiquetas: ${menos.join(', ')}`)
    } else if (clave === 'enlaces') {
      const n = ((d as Enlace[]) ?? []).length - ((a as Enlace[]) ?? []).length
      lista.push(n > 0 ? `Agregó ${n} ${n === 1 ? 'enlace' : 'enlaces'}` : n < 0 ? `Quitó ${-n} ${n === -1 ? 'enlace' : 'enlaces'}` : 'Cambió los enlaces')
    } else if (clave === 'estado') {
      lista.push(`Estado: ${estadoInfo(a as EstadoIdea).etiqueta} → ${estadoInfo(d as EstadoIdea).etiqueta}`)
    } else if (clave === 'tipo') {
      const nombre = (x: unknown) =>
        (tipo === 'oportunidad' ? tipoOportunidadInfo(x as TipoOportunidad)?.etiqueta : tipoIdeaEtiqueta(x as TipoIdea)) ?? 'sin definir'
      lista.push(`Tipo: ${nombre(a)} → ${nombre(d)}`)
    } else if (clave === 'titulo') {
      lista.push(`Título: «${recortar(String(a ?? ''))}» → «${recortar(String(d ?? ''))}»`)
    } else {
      lista.push(d ? `${etiqueta}: «${recortar(String(d))}»` : `Borró «${etiqueta.toLowerCase()}»`)
    }
  }
  return lista
}

/** Historial de versiones de una oportunidad o idea, con opción de volver atrás */
export function Historial({ tipo, id, abierto, onCerrar }: { tipo: TipoRegistro; id: string; abierto: boolean; onCerrar: () => void }) {
  const miembros = useDatos((s) => s.miembros)
  const etiquetas = useDatos((s) => s.etiquetas)
  const registro = useDatos((s) => (tipo === 'oportunidad' ? s.oportunidades[id] : s.ideas[id]))
  const [versiones, setVersiones] = useState<Version[] | null>(null)
  const [restaurando, setRestaurando] = useState<number | null>(null)

  useEffect(() => {
    if (!abierto) return
    let vigente = true
    setVersiones(null)
    void supabase
      .from('versiones')
      .select('id,operacion,miembro_id,antes,despues,creado_en')
      .eq('tabla', tipo === 'oportunidad' ? 'oportunidades' : 'ideas')
      .eq('registro_id', id)
      .order('creado_en', { ascending: false })
      .limit(60)
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) avisar(mensajeError(error), 'error')
        setVersiones((data ?? []) as Version[])
      })
    return () => {
      vigente = false
    }
  }, [abierto, tipo, id, registro?.editado_en])

  const nombreEtiqueta = (eid: string) => etiquetas[eid]?.nombre ?? 'etiqueta eliminada'

  /** Vuelve al contenido que tenía el registro justo después de esa versión */
  const restaurar = async (v: Version) => {
    if (!v.despues) return
    setRestaurando(v.id)
    const cambiosARestaurar = Object.fromEntries(CAMPOS[tipo].map(({ clave }) => [clave, v.despues![clave] ?? (clave === 'etiquetas' || clave === 'enlaces' ? [] : null)]))
    const ok = await actualizarRegistro(tipo, id, cambiosARestaurar)
    setRestaurando(null)
    if (ok) avisar(`Volvió a la versión del ${fechaLarga(v.creado_en)}`)
  }

  const contenido = (v?: Version) =>
    v?.despues ? JSON.stringify(CAMPOS[tipo].map(({ clave }) => v.despues![clave] ?? null)) : ''
  const actual = registro ? JSON.stringify(CAMPOS[tipo].map(({ clave }) => (registro as unknown as Record<string, unknown>)[clave] ?? null)) : ''

  return (
    <Hoja abierta={abierto} onCerrar={onCerrar} titulo="Historial de cambios" ancho="sm:max-w-xl">
      {!versiones ? (
        <Cargando />
      ) : !versiones.length ? (
        <div className="flex flex-col items-center py-8 text-center text-tenue">
          <History className="mb-3 size-8" />
          <p className="text-sm">Todavía no hay cambios registrados.</p>
        </div>
      ) : (
        <ol className="relative space-y-1 border-l-2 border-borde pl-5">
          {versiones.map((v) => {
            const autor = v.miembro_id ? miembros[v.miembro_id] : undefined
            const detalle = v.operacion === 'editar' ? cambios(tipo, v, nombreEtiqueta) : []
            const puedeVolver = (v.operacion === 'editar' || v.operacion === 'crear') && contenido(v) !== actual
            return (
              <li key={v.id} className="relative py-2.5">
                <span className="absolute -left-[27px] top-3.5 size-3 rounded-full border-2 border-superficie bg-violeta" />
                <div className="flex items-start gap-2.5">
                  <Avatar miembro={autor} tamano={26} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p>
                      <span className="font-semibold">{autor ? nombreVisible(autor) : 'Sistema'}</span>{' '}
                      {OPERACIONES[v.operacion] ?? v.operacion}
                      <span className="ml-1.5 text-xs text-tenue" title={fechaLarga(v.creado_en)}>{haceTiempo(v.creado_en)}</span>
                    </p>
                    {detalle.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-[13px] text-tenue">
                        {detalle.map((d, i) => <li key={i} className="break-words">{d}</li>)}
                      </ul>
                    )}
                    {puedeVolver && (
                      <Boton
                        tamano="sm"
                        variante="fantasma"
                        icono={RotateCcw}
                        cargando={restaurando === v.id}
                        className="-ml-2 mt-1 !h-7 !px-2 text-violeta"
                        onClick={() => void restaurar(v)}
                      >
                        Volver a esta versión
                      </Boton>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Hoja>
  )
}
