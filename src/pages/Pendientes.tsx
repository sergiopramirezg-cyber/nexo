import { useMemo, useState } from 'react'
import { ChevronDown, Hand, ListChecks, PartyPopper } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { ordenarPasos } from '../lib/indices'
import { actualizarPaso } from '../lib/acciones'
import { diasHasta } from '../lib/formato'
import type { Paso } from '../lib/types'
import { FilaPaso } from '../components/Pasos'
import { Boton, Encabezado, Vacio } from '../components/ui'

/** Pasos de ideas que no están en la papelera */
export function usePasosActivos() {
  const pasos = useDatos((s) => s.pasos)
  const ideas = useDatos((s) => s.ideas)
  return useMemo(() => Object.values(pasos).filter((p) => ideas[p.idea_id] && !ideas[p.idea_id].eliminado_en), [pasos, ideas])
}

/** Cantidad de pasos pendientes asignados a mí (para el contador del menú) */
export function useCantidadPendientes() {
  const yoId = useDatos((s) => s.yoId)
  const activos = usePasosActivos()
  return activos.filter((p) => !p.hecho && p.responsable_id === yoId).length
}

function Grupo({ titulo, pasos, tono }: { titulo: string; pasos: Paso[]; tono?: 'peligro' }) {
  if (!pasos.length) return null
  return (
    <section>
      <h2 className={`mb-1 text-sm font-semibold uppercase tracking-wide ${tono === 'peligro' ? 'text-peligro' : 'text-tenue'}`}>
        {titulo} <span className="font-normal">· {pasos.length}</span>
      </h2>
      <ul className="tarjeta divide-y divide-borde px-4">
        {pasos.map((p) => (
          <FilaPaso key={p.id} paso={p} mostrarIdea />
        ))}
      </ul>
    </section>
  )
}

export function Pendientes() {
  const yoId = useDatos((s) => s.yoId)
  const activos = usePasosActivos()
  const [verHechos, setVerHechos] = useState(false)

  const { vencidos, semana, despues, sinFecha, libres, hechos } = useMemo(() => {
    const mios = activos.filter((p) => p.responsable_id === yoId)
    const pendientes = mios.filter((p) => !p.hecho).sort(ordenarPasos)
    return {
      vencidos: pendientes.filter((p) => p.fecha_limite && diasHasta(p.fecha_limite) < 0),
      semana: pendientes.filter((p) => p.fecha_limite && diasHasta(p.fecha_limite) >= 0 && diasHasta(p.fecha_limite) <= 7),
      despues: pendientes.filter((p) => p.fecha_limite && diasHasta(p.fecha_limite) > 7),
      sinFecha: pendientes.filter((p) => !p.fecha_limite),
      libres: activos.filter((p) => !p.hecho && !p.responsable_id).sort(ordenarPasos),
      hechos: mios.filter((p) => p.hecho).sort(ordenarPasos).slice(0, 15),
    }
  }, [activos, yoId])

  const totalMios = vencidos.length + semana.length + despues.length + sinFecha.length

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-entrar">
      <Encabezado
        titulo="Mis pendientes"
        subtitulo={totalMios ? `Tienes ${totalMios} ${totalMios === 1 ? 'paso pendiente' : 'pasos pendientes'} en las ideas del grupo.` : 'Los próximos pasos que te asignen aparecerán aquí.'}
      />

      {totalMios === 0 && !libres.length && (
        <Vacio icono={PartyPopper} color="turquesa" titulo="Estás al día" texto="No tienes pasos pendientes. Cuando alguien te asigne uno en una idea, aparecerá aquí y te llegará un aviso a la campana." />
      )}

      <Grupo titulo="Vencidos" pasos={vencidos} tono="peligro" />
      <Grupo titulo="Esta semana" pasos={semana} />
      <Grupo titulo="Más adelante" pasos={despues} />
      <Grupo titulo="Sin fecha" pasos={sinFecha} />

      {libres.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-tenue">
            Sin responsable <span className="font-normal">· puedes tomarlos</span>
          </h2>
          <ul className="tarjeta divide-y divide-borde px-4">
            {libres.map((p) => (
              <FilaPaso
                key={p.id}
                paso={p}
                mostrarIdea
                accion={
                  <Boton tamano="sm" variante="secundario" icono={Hand} onClick={() => void actualizarPaso(p.id, { responsable_id: yoId })}>
                    Tomar
                  </Boton>
                }
              />
            ))}
          </ul>
        </section>
      )}

      {hechos.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setVerHechos(!verHechos)}
            className="mb-1 inline-flex items-center gap-1 text-sm font-semibold uppercase tracking-wide text-tenue hover:text-texto"
          >
            <ListChecks className="size-4" /> Hechos recientemente
            <ChevronDown className={`size-4 transition ${verHechos ? 'rotate-180' : ''}`} />
          </button>
          {verHechos && (
            <ul className="tarjeta divide-y divide-borde px-4">
              {hechos.map((p) => (
                <FilaPaso key={p.id} paso={p} mostrarIdea />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
