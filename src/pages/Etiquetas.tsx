import { useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Check, Combine, Pencil, Tags, Trash2, X } from 'lucide-react'
import { useDatos, useEsAdmin } from '../lib/datos'
import { borrarEtiqueta, fusionarEtiquetas, renombrarEtiqueta } from '../lib/acciones'
import type { Etiqueta } from '../lib/types'
import { Confirmar, Hoja } from '../components/Hoja'
import { Encabezado, Vacio } from '../components/ui'

/** Administrador: renombrar, fusionar y eliminar etiquetas */
export function Etiquetas() {
  const esAdmin = useEsAdmin()
  const etiquetas = useDatos((s) => s.etiquetas)
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const [editando, setEditando] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [fusionar, setFusionar] = useState<Etiqueta | null>(null)
  const [destino, setDestino] = useState<Etiqueta | null>(null)
  const [borrar, setBorrar] = useState<Etiqueta | null>(null)
  const [trabajando, setTrabajando] = useState(false)

  const uso = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of [...Object.values(oportunidades), ...Object.values(ideas)]) {
      if (r.eliminado_en) continue
      for (const id of r.etiquetas) m.set(id, (m.get(id) ?? 0) + 1)
    }
    return m
  }, [oportunidades, ideas])

  const lista = useMemo(() => Object.values(etiquetas).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [etiquetas])

  if (!esAdmin) return <Navigate to="/" replace />

  const guardarNombre = async (id: string) => {
    if (await renombrarEtiqueta(id, nombre)) setEditando(null)
  }

  return (
    <div className="mx-auto max-w-3xl animate-entrar">
      <Encabezado titulo="Etiquetas" subtitulo="Renombra, fusiona las repetidas o elimina las que sobran. Solo tú ves este panel." />
      {!lista.length ? (
        <Vacio icono={Tags} titulo="No hay etiquetas" />
      ) : (
        <ul className="tarjeta divide-y divide-borde">
          {lista.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              {editando === e.id ? (
                <form
                  className="flex flex-1 items-center gap-2"
                  onSubmit={(ev) => {
                    ev.preventDefault()
                    void guardarNombre(e.id)
                  }}
                >
                  <input className="entrada h-9 py-1.5 text-sm" autoFocus maxLength={40} value={nombre} onChange={(ev) => setNombre(ev.target.value)} />
                  <button type="submit" aria-label="Guardar" className="rounded-lg p-2 text-turquesa hover:bg-superficie-2"><Check className="size-4" /></button>
                  <button type="button" aria-label="Cancelar" onClick={() => setEditando(null)} className="rounded-lg p-2 text-tenue hover:bg-superficie-2"><X className="size-4" /></button>
                </form>
              ) : (
                <>
                  <span className="font-medium">{e.nombre}</span>
                  <span className="text-xs text-tenue">
                    {uso.get(e.id) ?? 0} {uso.get(e.id) === 1 ? 'uso' : 'usos'}
                  </span>
                  <div className="ml-auto flex gap-0.5">
                    <button type="button" title="Renombrar" onClick={() => { setEditando(e.id); setNombre(e.nombre) }} className="rounded-lg p-2 text-tenue hover:bg-superficie-2 hover:text-texto">
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" title="Fusionar con otra" onClick={() => setFusionar(e)} className="rounded-lg p-2 text-tenue hover:bg-superficie-2 hover:text-texto">
                      <Combine className="size-4" />
                    </button>
                    <button type="button" title="Eliminar" onClick={() => setBorrar(e)} className="rounded-lg p-2 text-tenue hover:bg-peligro/10 hover:text-peligro">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <Hoja abierta={!!fusionar && !destino} onCerrar={() => setFusionar(null)} titulo={`Fusionar «${fusionar?.nombre}» con…`}>
        <p className="mb-3 text-sm text-tenue">Elige la etiqueta que se queda. Todo lo que tenga «{fusionar?.nombre}» pasará a tenerla.</p>
        <div className="flex flex-wrap gap-1.5">
          {lista.filter((e) => e.id !== fusionar?.id).map((e) => (
            <button key={e.id} type="button" onClick={() => setDestino(e)} className="rounded-full border border-borde px-3 py-1.5 text-sm transition hover:border-violeta hover:text-violeta">
              {e.nombre}
            </button>
          ))}
        </div>
      </Hoja>
      <Confirmar
        abierta={!!destino}
        titulo="¿Fusionar etiquetas?"
        texto={(() => {
          const n = uso.get(fusionar?.id ?? '') ?? 0
          const cuantos = n === 0 ? 'no tiene usos' : n === 1 ? 'su único uso pasará' : `sus ${n} usos pasarán`
          return <>«{fusionar?.nombre}» desaparecerá{n ? <> y {cuantos} a <strong>«{destino?.nombre}»</strong></> : <> (no tiene usos)</>}.</>
        })()}
        textoConfirmar="Fusionar"
        cargando={trabajando}
        onCerrar={() => setDestino(null)}
        onConfirmar={async () => {
          if (!fusionar || !destino) return
          setTrabajando(true)
          await fusionarEtiquetas(fusionar.id, destino.id)
          setTrabajando(false)
          setDestino(null)
          setFusionar(null)
        }}
      />
      <Confirmar
        abierta={!!borrar}
        titulo="¿Eliminar etiqueta?"
        texto={(() => {
          const n = uso.get(borrar?.id ?? '') ?? 0
          return <>«{borrar?.nombre}» {n === 0 ? 'no se usa en ningún registro y' : n === 1 ? 'se quitará de 1 registro y' : `se quitará de ${n} registros y`} se eliminará.</>
        })()}
        textoConfirmar="Eliminar"
        peligro
        cargando={trabajando}
        onCerrar={() => setBorrar(null)}
        onConfirmar={async () => {
          if (!borrar) return
          setTrabajando(true)
          await borrarEtiqueta(borrar.id)
          setTrabajando(false)
          setBorrar(null)
        }}
      />
    </div>
  )
}
