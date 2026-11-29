import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Combine, Search } from 'lucide-react'
import { useDatos } from '../lib/datos'
import { activos } from '../lib/indices'
import { fusionarRegistros } from '../lib/acciones'
import { normalizar } from '../lib/formato'
import type { Idea, Oportunidad, TipoRegistro } from '../lib/types'
import { Confirmar, Hoja } from './Hoja'

/** Administrador: fusionar este registro (duplicado) dentro de otro */
export function Fusionar({ tipo, id, abierto, onCerrar }: { tipo: TipoRegistro; id: string; abierto: boolean; onCerrar: () => void }) {
  const oportunidades = useDatos((s) => s.oportunidades)
  const ideas = useDatos((s) => s.ideas)
  const navegar = useNavigate()
  const [q, setQ] = useState('')
  const [destino, setDestino] = useState<Oportunidad | Idea | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  const fuente: Record<string, Oportunidad | Idea> = tipo === 'oportunidad' ? oportunidades : ideas
  const origen = fuente[id]
  const nombre = tipo === 'oportunidad' ? 'oportunidad' : 'idea'

  const candidatos = useMemo(() => {
    const n = normalizar(q).trim()
    return activos(fuente)
      .filter((r) => r.id !== id && (!n || normalizar(r.titulo).includes(n)))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))
      .slice(0, 30)
  }, [fuente, id, q])

  const cerrar = () => {
    setQ('')
    setDestino(null)
    onCerrar()
  }

  return (
    <>
      <Hoja abierta={abierto && !destino} onCerrar={cerrar} titulo={`Fusionar con otra ${nombre}`}>
        <p className="mb-3 text-sm text-tenue">
          Elige la {nombre} que se queda. Todo lo de «{origen?.titulo}» (votos, marcas, vínculos, comentarios{tipo === 'idea' ? ', pasos' : ''}, etiquetas y enlaces) pasará a ella, y esta quedará en la papelera.
        </p>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" />
          <input className="entrada pl-9" autoFocus placeholder={`Buscar ${nombre}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <ul className="mt-2 max-h-[45vh] space-y-1 overflow-y-auto">
          {candidatos.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setDestino(r)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-superficie-2">
                <Combine className="size-4 shrink-0 text-violeta" />
                <span className="truncate">{r.titulo}</span>
              </button>
            </li>
          ))}
          {!candidatos.length && <li className="px-3 py-4 text-center text-sm text-tenue">No hay otras {nombre}s con ese nombre.</li>}
        </ul>
      </Hoja>
      <Confirmar
        abierta={!!destino}
        titulo="¿Fusionar?"
        texto={
          <>
            «{origen?.titulo}» se fusionará dentro de <strong>«{destino?.titulo}»</strong> y quedará en la papelera. Los votos repetidos de una misma persona se conservan como estaban en la {nombre} que se queda.
          </>
        }
        textoConfirmar="Fusionar"
        cargando={trabajando}
        onCerrar={() => setDestino(null)}
        onConfirmar={async () => {
          if (!destino) return
          setTrabajando(true)
          const ok = await fusionarRegistros(tipo, id, destino.id)
          setTrabajando(false)
          if (ok) {
            const ir = destino.id
            cerrar()
            navegar(`/${tipo}/${ir}`)
          }
        }}
      />
    </>
  )
}
