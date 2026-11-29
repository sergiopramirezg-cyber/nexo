import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb, Radar, RotateCcw, Trash2 } from 'lucide-react'
import { useDatos, useEsAdmin } from '../lib/datos'
import { borrarDefinitivo, restaurarRegistro, vaciarPapelera } from '../lib/acciones'
import { haceTiempo, nombreVisible } from '../lib/formato'
import type { TipoRegistro } from '../lib/types'
import { Confirmar } from '../components/Hoja'
import { Boton, Encabezado, Vacio } from '../components/ui'

interface Item {
  tipo: TipoRegistro
  id: string
  titulo: string
  eliminado_en: string
  eliminado_por: string | null
}

export function Papelera() {
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const miembros = useDatos((s) => s.miembros)
  const esAdmin = useEsAdmin()
  const [borrar, setBorrar] = useState<Item | null>(null)
  const [vaciar, setVaciar] = useState(false)
  const [trabajando, setTrabajando] = useState(false)

  const items = useMemo<Item[]>(() => {
    const lista: Item[] = []
    for (const o of Object.values(oportunidades)) if (o.eliminado_en) lista.push({ tipo: 'oportunidad', id: o.id, titulo: o.titulo, eliminado_en: o.eliminado_en, eliminado_por: o.eliminado_por })
    for (const i of Object.values(ideas)) if (i.eliminado_en) lista.push({ tipo: 'idea', id: i.id, titulo: i.titulo, eliminado_en: i.eliminado_en, eliminado_por: i.eliminado_por })
    return lista.sort((a, b) => b.eliminado_en.localeCompare(a.eliminado_en))
  }, [oportunidades, ideas])

  return (
    <div className="animate-entrar">
      <Encabezado titulo="Papelera" subtitulo="Lo que está aquí no aparece en las listas. Cualquier miembro puede restaurarlo.">
        {esAdmin && items.length > 0 && (
          <Boton variante="peligro" icono={Trash2} onClick={() => setVaciar(true)}>
            Vaciar papelera
          </Boton>
        )}
      </Encabezado>

      {items.length === 0 ? (
        <Vacio icono={Trash2} titulo="La papelera está vacía" texto="Cuando alguien envíe una oportunidad o una idea a la papelera, aparecerá aquí." />
      ) : (
        <ul className="space-y-2">
          {items.map((it) => {
            const esO = it.tipo === 'oportunidad'
            return (
              <li key={it.id} className="tarjeta flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
                <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${esO ? 'bg-coral/12 text-coral' : 'bg-turquesa/12 text-turquesa'}`}>
                  {esO ? <Radar className="size-5" /> : <Lightbulb className="size-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <Link to={`/${it.tipo}/${it.id}`} className="block truncate font-medium hover:underline">
                    {it.titulo}
                  </Link>
                  <p className="text-xs text-tenue">
                    {esO ? 'Oportunidad' : 'Idea'} · enviada {haceTiempo(it.eliminado_en)}
                    {it.eliminado_por && ` por ${nombreVisible(miembros[it.eliminado_por])}`}
                  </p>
                </div>
                <div className="flex w-full justify-end gap-1 sm:w-auto">
                  <Boton tamano="sm" variante="secundario" icono={RotateCcw} onClick={() => void restaurarRegistro(it.tipo, it.id)}>
                    Restaurar
                  </Boton>
                  {esAdmin && (
                    <Boton tamano="sm" variante="fantasma" icono={Trash2} onClick={() => setBorrar(it)} className="hover:!text-peligro">
                      Eliminar
                    </Boton>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Confirmar
        abierta={!!borrar}
        titulo="¿Eliminar definitivamente?"
        texto={<>«{borrar?.titulo}» se eliminará para siempre, junto con sus votos y vínculos. <strong>No se puede deshacer.</strong></>}
        textoConfirmar="Eliminar para siempre"
        peligro
        cargando={trabajando}
        onCerrar={() => setBorrar(null)}
        onConfirmar={async () => {
          if (!borrar) return
          setTrabajando(true)
          await borrarDefinitivo(borrar.tipo, borrar.id)
          setTrabajando(false)
          setBorrar(null)
        }}
      />
      <Confirmar
        abierta={vaciar}
        titulo="¿Vaciar la papelera?"
        texto={<>Se eliminarán para siempre {items.length} {items.length === 1 ? 'registro' : 'registros'}, con sus votos y vínculos. <strong>No se puede deshacer.</strong></>}
        textoConfirmar="Vaciar papelera"
        peligro
        cargando={trabajando}
        onCerrar={() => setVaciar(false)}
        onConfirmar={async () => {
          setTrabajando(true)
          await vaciarPapelera()
          setTrabajando(false)
          setVaciar(false)
        }}
      />
    </div>
  )
}
