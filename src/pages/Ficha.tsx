import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Combine, ExternalLink, FileQuestion, History, Lightbulb, Pencil, Radar, RotateCcw, Trash2 } from 'lucide-react'
import { useDatos, useEsAdmin } from '../lib/datos'
import { useUI } from '../lib/ui'
import { promedio, useIndices } from '../lib/indices'
import {
  actualizarRegistro, alternarInteres, alternarLoVeo, enviarAPapelera, restaurarRegistro, votar,
} from '../lib/acciones'
import {
  ESTADOS, TIPOS_IDEA, TIPOS_OPORTUNIDAD, decimal, dominio, fechaLarga, haceTiempo, nombreVisible, plural,
  tipoIdeaEtiqueta, urlSegura,
} from '../lib/formato'
import type { Enlace, EstadoIdea, Idea, Oportunidad, TipoIdea, TipoOportunidad, TipoRegistro } from '../lib/types'
import { Estrellas } from '../components/Estrellas'
import { BotonMarca, ICONO_TIPO_OPORTUNIDAD, InsigniaEstado, InsigniaTipoOportunidad } from '../components/Tarjetas'
import { SeccionVinculos } from '../components/Vinculos'
import { SeccionPasos } from '../components/Pasos'
import { SeccionComentarios } from '../components/Comentarios'
import { EditorEnlaces, SelectorEtiquetas } from '../components/Editores'
import { Confirmar } from '../components/Hoja'
import { Historial } from '../components/Historial'
import { Fusionar } from '../components/Fusionar'
import { Avatar, Boton, GrupoAvatares, ListaEtiquetas, Vacio } from '../components/ui'
import { EditorImagenes, Galeria, useEditorImagenes } from '../components/Imagenes'
import { enlazar } from '../components/TextoEnlazado'
import { MAX_IMAGENES_REGISTRO } from '../lib/imagenes'

export function FichaOportunidad() {
  const { id = '' } = useParams()
  return <Ficha key={id} tipo="oportunidad" id={id} />
}

export function FichaIdea() {
  const { id = '' } = useParams()
  return <Ficha key={id} tipo="idea" id={id} />
}

function Ficha({ tipo, id }: { tipo: TipoRegistro; id: string }) {
  const registro = useDatos((s) => (tipo === 'oportunidad' ? s.oportunidades[id] : s.ideas[id]))
  const miembros = useDatos((s) => s.miembros)
  const idx = useIndices()
  const navegar = useNavigate()
  const [editando, setEditando] = useState(false)
  const [confirmarPapelera, setConfirmarPapelera] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)
  const [fusionar, setFusionar] = useState(false)
  const esAdmin = useEsAdmin()

  const esOportunidad = tipo === 'oportunidad'
  const lista = esOportunidad ? '/oportunidades' : '/ideas'

  if (!registro) {
    return (
      <Vacio icono={FileQuestion} titulo="No encontramos este registro" texto="Puede que se haya eliminado definitivamente.">
        <Boton variante="secundario" onClick={() => navegar(lista)}>Volver a la lista</Boton>
      </Vacio>
    )
  }

  const enPapelera = !!registro.eliminado_en
  const votos = esOportunidad ? idx.votosOportunidad.get(id) : idx.votosIdea.get(id)
  const marcas = esOportunidad ? idx.loVeo.get(id) : idx.interes.get(id)
  const autor = registro.autor_id ? miembros[registro.autor_id] : undefined
  const editor = registro.editado_por ? miembros[registro.editado_por] : undefined
  const editado = registro.editado_en !== registro.creado_en
  const tipoIdea = !esOportunidad ? tipoIdeaEtiqueta((registro as Idea).tipo) : null

  const volver = () => (window.history.length > 1 ? navegar(-1) : navegar(lista))

  return (
    <article className="animate-entrar">
      {/* Barra de acciones */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <button type="button" onClick={volver} className="-ml-2 inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm text-tenue hover:bg-superficie-2 hover:text-texto">
          <ArrowLeft className="size-4" /> Volver
        </button>
        {!enPapelera && !editando && (
          <div className="flex gap-1">
            <Boton variante="secundario" tamano="sm" icono={Pencil} onClick={() => setEditando(true)}>
              Editar
            </Boton>
            <Boton variante="fantasma" tamano="sm" icono={History} onClick={() => setVerHistorial(true)} aria-label="Historial de cambios" title="Historial de cambios">
              <span className="hidden sm:inline">Historial</span>
            </Boton>
            {esAdmin && (
              <Boton variante="fantasma" tamano="sm" icono={Combine} onClick={() => setFusionar(true)} aria-label="Fusionar con otro registro" title="Fusionar duplicado">
                <span className="hidden lg:inline">Fusionar</span>
              </Boton>
            )}
            <Boton variante="fantasma" tamano="sm" icono={Trash2} onClick={() => setConfirmarPapelera(true)} aria-label="Enviar a la papelera" title="Enviar a la papelera">
              <span className="hidden sm:inline">Papelera</span>
            </Boton>
          </div>
        )}
      </div>

      {enPapelera && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-peligro/30 bg-peligro/8 px-4 py-3 text-sm">
          <span>
            Está en la papelera desde {haceTiempo(registro.eliminado_en)}
            {registro.eliminado_por && ` (la envió ${nombreVisible(miembros[registro.eliminado_por])})`}.
          </span>
          <Boton tamano="sm" icono={RotateCcw} onClick={() => void restaurarRegistro(tipo, id)}>
            Restaurar
          </Boton>
        </div>
      )}

      {/* Título */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={lista}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${esOportunidad ? 'bg-coral/12 text-coral-fuerte dark:text-coral' : 'bg-turquesa/12 text-turquesa-fuerte dark:text-turquesa'}`}
        >
          {esOportunidad ? <Radar className="size-3.5" /> : <Lightbulb className="size-3.5" />}
          {esOportunidad ? 'Oportunidad' : 'Idea'}
        </Link>
        {esOportunidad
          ? <InsigniaTipoOportunidad tipo={(registro as Oportunidad).tipo} larga />
          : <InsigniaEstado estado={(registro as Idea).estado} />}
        {tipoIdea && <span className="text-xs text-tenue">{tipoIdea}</span>}
      </div>
      {!editando && <h1 className="mt-3 text-2xl font-bold leading-tight md:text-[2rem]">{registro.titulo}</h1>}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tenue">
        <Avatar miembro={autor} tamano={22} />
        <span title={fechaLarga(registro.creado_en)}>
          {autor ? `Creada por ${nombreVisible(autor)}` : 'Importada'} · {haceTiempo(registro.creado_en)}
        </span>
        {editado && (
          <span title={fechaLarga(registro.editado_en)}>
            · Editada {editor && editor.id !== autor?.id ? `por ${nombreVisible(editor)} ` : ''}
            {haceTiempo(registro.editado_en)}
          </span>
        )}
      </div>

      {/* Votación y marcas */}
      <section className="tarjeta mt-5 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-tenue">
            {esOportunidad ? 'Relevancia' : 'Potencial'} · tu voto
          </p>
          <div className="mt-1 flex items-center gap-3">
            <Estrellas
              promedio={promedio(votos)}
              votos={votos?.n ?? 0}
              miVoto={votos?.mio ?? null}
              onVotar={(n) => void votar(tipo, id, n)}
              tamano="md"
              resumen={false}
            />
            <span className="text-sm text-tenue tabular-nums">
              {votos?.n ? (
                <>
                  <strong className="font-display text-xl text-texto">{decimal(promedio(votos))}</strong> promedio ·{' '}
                  {plural(votos.n, 'voto', 'votos')}
                </>
              ) : (
                'Sé el primero en votar'
              )}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <GrupoAvatares ids={marcas?.quienes ?? []} />
          <BotonMarca
            grande
            tipo={esOportunidad ? 'loveo' : 'interes'}
            activo={!!marcas?.yo}
            cantidad={marcas?.n ?? 0}
            onClick={() => void (esOportunidad ? alternarLoVeo(id) : alternarInteres(id))}
          />
        </div>
      </section>

      {editando ? (
        <Formulario tipo={tipo} registro={registro} onListo={() => setEditando(false)} />
      ) : (
        <Lectura tipo={tipo} registro={registro} onEditar={enPapelera ? undefined : () => setEditando(true)} />
      )}

      {!esOportunidad && (
        <div className="mt-8">
          <SeccionPasos ideaId={id} bloqueado={enPapelera} />
        </div>
      )}

      <div className="mt-8">
        <SeccionVinculos tipo={tipo} id={id} bloqueado={enPapelera} />
      </div>

      <div className="mt-8">
        <SeccionComentarios tipo={tipo} id={id} />
      </div>

      <Historial tipo={tipo} id={id} abierto={verHistorial} onCerrar={() => setVerHistorial(false)} />
      {esAdmin && <Fusionar tipo={tipo} id={id} abierto={fusionar} onCerrar={() => setFusionar(false)} />}

      <Confirmar
        abierta={confirmarPapelera}
        titulo="¿Enviar a la papelera?"
        texto={
          <>
            «{registro.titulo}» dejará de aparecer en las listas. Cualquier miembro puede restaurarla desde la papelera.
          </>
        }
        textoConfirmar="Enviar a la papelera"
        peligro
        onCerrar={() => setConfirmarPapelera(false)}
        onConfirmar={async () => {
          setConfirmarPapelera(false)
          if (await enviarAPapelera(tipo, id)) navegar(lista)
        }}
      />
    </article>
  )
}

// ---------------------------------------------------------------- Modo lectura

function Bloque({ titulo, children, vacio, onEditar }: { titulo: string; children?: ReactNode; vacio: boolean; onEditar?: () => void }) {
  return (
    <section className="border-t border-borde py-5 first:border-t-0">
      <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-tenue">{titulo}</h2>
      {vacio ? (
        onEditar ? (
          <button type="button" onClick={onEditar} className="text-sm text-tenue/80 hover:text-violeta">
            Sin completar · <span className="font-medium text-violeta">Agregar</span>
          </button>
        ) : (
          <p className="text-sm text-tenue/80">Sin completar</p>
        )
      ) : (
        children
      )}
    </section>
  )
}

const Texto = ({ valor }: { valor: string | null }) =>
  valor ? <p className="whitespace-pre-line break-words text-[15px] leading-relaxed">{enlazar(valor)}</p> : null

/** Descripción con sus imágenes debajo */
const Descripcion = ({ registro }: { registro: Oportunidad | Idea }) => (
  <div className="space-y-3">
    <Texto valor={registro.descripcion} />
    <Galeria rutas={registro.imagenes ?? []} />
  </div>
)

function Lectura({ tipo, registro, onEditar }: { tipo: TipoRegistro; registro: Oportunidad | Idea; onEditar?: () => void }) {
  const base = tipo === 'oportunidad' ? '/oportunidades' : '/ideas'
  const enlaces = registro.enlaces.filter((e) => e.url?.trim())
  const o = registro as Oportunidad
  const i = registro as Idea
  return (
    <div className="tarjeta mt-5 px-5 py-1">
      {tipo === 'oportunidad' ? (
        <>
          <Bloque titulo="Tipo" vacio={false}>
            <SelectorTipoOportunidad oportunidad={o} bloqueado={!onEditar} />
          </Bloque>
          <Bloque titulo="Qué se detectó y por qué importa" vacio={!o.descripcion && !o.imagenes?.length} onEditar={onEditar}>
            <Descripcion registro={o} />
          </Bloque>
          <Bloque titulo="A quién afecta o beneficia" vacio={!o.a_quien_afecta} onEditar={onEditar}>
            <Texto valor={o.a_quien_afecta} />
          </Bloque>
          <Bloque titulo="Ejemplo real o contexto" vacio={!o.ejemplo} onEditar={onEditar}>
            <Texto valor={o.ejemplo} />
          </Bloque>
        </>
      ) : (
        <>
          <Bloque titulo="Estado" vacio={false}>
            <SelectorEstado idea={i} bloqueado={!onEditar} />
          </Bloque>
          <Bloque titulo="Qué es y cómo funciona" vacio={!i.descripcion && !i.imagenes?.length} onEditar={onEditar}>
            <Descripcion registro={i} />
          </Bloque>
          <Bloque titulo="Cómo generaría ingresos" vacio={!i.ingresos} onEditar={onEditar}>
            <Texto valor={i.ingresos} />
          </Bloque>
          <Bloque titulo="Competencia o alternativas existentes" vacio={!i.competencia} onEditar={onEditar}>
            <Texto valor={i.competencia} />
          </Bloque>
        </>
      )}
      <Bloque titulo="Etiquetas" vacio={!registro.etiquetas.length} onEditar={onEditar}>
        <ListaEtiquetas ids={registro.etiquetas} base={base} />
      </Bloque>
      <Bloque titulo="Enlaces y referencias" vacio={!enlaces.length} onEditar={onEditar}>
        <ul className="space-y-1.5">
          {enlaces.map((e, n) => (
            <li key={n}>
              <a
                href={urlSegura(e.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex max-w-full items-center gap-2 rounded-xl bg-superficie-2 px-3 py-2 text-sm transition hover:bg-borde"
              >
                <ExternalLink className="size-4 shrink-0 text-violeta" />
                <span className="truncate font-medium">{e.titulo?.trim() || dominio(e.url)}</span>
                {e.titulo?.trim() && <span className="hidden truncate text-xs text-tenue sm:inline">{dominio(e.url)}</span>}
              </a>
            </li>
          ))}
        </ul>
      </Bloque>
    </div>
  )
}

/** Cambio rápido del tipo de oportunidad sin entrar a editar (tocar el activo lo quita) */
function SelectorTipoOportunidad({ oportunidad, bloqueado }: { oportunidad: Oportunidad; bloqueado: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TIPOS_OPORTUNIDAD.map((t) => {
        const activo = oportunidad.tipo === t.valor
        const Icono = ICONO_TIPO_OPORTUNIDAD[t.valor]
        return (
          <button
            key={t.valor}
            type="button"
            disabled={bloqueado}
            aria-pressed={activo}
            title={activo ? 'Quitar tipo' : undefined}
            onClick={() => void actualizarRegistro('oportunidad', oportunidad.id, { tipo: activo ? null : t.valor })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition disabled:opacity-50 ${
              activo ? 'border-coral bg-coral text-white' : 'border-borde text-tenue hover:border-coral/50 hover:text-texto'
            }`}
          >
            <Icono className="size-3.5" />
            {t.etiqueta}
          </button>
        )
      })}
    </div>
  )
}

/** Cambio rápido de estado de una idea sin entrar a editar */
function SelectorEstado({ idea, bloqueado }: { idea: Idea; bloqueado: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ESTADOS.map((e) => {
        const activo = idea.estado === e.valor
        return (
          <button
            key={e.valor}
            type="button"
            disabled={bloqueado || activo}
            onClick={() => void actualizarRegistro('idea', idea.id, { estado: e.valor })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition ${
              activo ? 'border-transparent text-white' : 'border-borde text-tenue hover:text-texto disabled:opacity-50'
            }`}
            style={activo ? { background: e.color } : undefined}
          >
            {!activo && <span className="size-2 rounded-full" style={{ background: e.color }} />}
            {e.etiqueta}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Modo edición

function Campo({ etiqueta, ayuda, id, children }: { etiqueta: string; ayuda?: string; id?: string; children: ReactNode }) {
  return (
    <div>
      {id ? (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{etiqueta}</label>
      ) : (
        <span className="mb-1.5 block text-sm font-medium">{etiqueta}</span>
      )}
      {children}
      {ayuda && <p className="mt-1 text-xs text-tenue">{ayuda}</p>}
    </div>
  )
}

function Formulario({ tipo, registro, onListo }: { tipo: TipoRegistro; registro: Oportunidad | Idea; onListo: () => void }) {
  const o = registro as Oportunidad
  const i = registro as Idea
  const [titulo, setTitulo] = useState(registro.titulo)
  const [descripcion, setDescripcion] = useState(registro.descripcion ?? '')
  const [tipoOport, setTipoOport] = useState<TipoOportunidad | ''>(tipo === 'oportunidad' ? o.tipo ?? '' : '')
  const [aQuien, setAQuien] = useState(o.a_quien_afecta ?? '')
  const [ejemplo, setEjemplo] = useState(o.ejemplo ?? '')
  const [tipoIdea, setTipoIdea] = useState<TipoIdea | ''>(tipo === 'idea' ? i.tipo ?? '' : '')
  const [estado, setEstado] = useState<EstadoIdea>(i.estado ?? 'propuesta')
  const [ingresos, setIngresos] = useState(i.ingresos ?? '')
  const [competencia, setCompetencia] = useState(i.competencia ?? '')
  const [etiquetas, setEtiquetas] = useState<string[]>(registro.etiquetas)
  const [enlaces, setEnlaces] = useState<Enlace[]>(registro.enlaces.length ? registro.enlaces : [])
  const [imagenes, setImagenes] = useState<string[]>(registro.imagenes ?? [])
  const editorImagenes = useEditorImagenes(imagenes, setImagenes, MAX_IMAGENES_REGISTRO)
  const [guardando, setGuardando] = useState(false)
  const setEditando = useUI((st) => st.setEditando)

  // Mientras se edita se oculta el botón "+" para que no tape "Guardar"
  useEffect(() => {
    setEditando(true)
    return () => setEditando(false)
  }, [setEditando])

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return
    const limpio = (v: string) => v.trim() || null
    const cambios: Record<string, unknown> = {
      titulo: titulo.trim(),
      descripcion: limpio(descripcion),
      etiquetas,
      enlaces: enlaces.filter((x) => x.url.trim()).map((x) => ({ titulo: x.titulo.trim(), url: urlSegura(x.url) })),
    }
    if (imagenes.join('|') !== (registro.imagenes ?? []).join('|')) cambios.imagenes = imagenes
    if (tipo === 'oportunidad') {
      Object.assign(cambios, { tipo: tipoOport || null, a_quien_afecta: limpio(aQuien), ejemplo: limpio(ejemplo) })
    } else {
      Object.assign(cambios, { tipo: tipoIdea || null, estado, ingresos: limpio(ingresos), competencia: limpio(competencia) })
    }
    setGuardando(true)
    const ok = await actualizarRegistro(tipo, registro.id, cambios)
    setGuardando(false)
    if (ok) {
      editorImagenes.confirmar()
      onListo()
    }
  }

  return (
    <form onSubmit={guardar} className="tarjeta mt-5 space-y-5 p-5">
      <Campo etiqueta="Título" id="f-titulo">
        <input id="f-titulo" className="entrada text-lg font-semibold" required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </Campo>
      {tipo === 'oportunidad' ? (
        <>
          <Campo etiqueta="Tipo" id="f-tipo">
            <select id="f-tipo" className="entrada" value={tipoOport} onChange={(e) => setTipoOport(e.target.value as TipoOportunidad | '')}>
              <option value="">Sin definir</option>
              {TIPOS_OPORTUNIDAD.map((t) => (
                <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Qué se detectó y por qué importa" id="f-desc">
            <textarea id="f-desc" className="entrada" value={descripcion} onPaste={editorImagenes.alPegar} onChange={(e) => setDescripcion(e.target.value)} />
            <div className="mt-2">
              <EditorImagenes editor={editorImagenes} />
            </div>
          </Campo>
          <Campo etiqueta="A quién afecta o beneficia" ayuda="Personas, empresas, grupos…" id="f-aquien">
            <textarea id="f-aquien" className="entrada min-h-16" value={aQuien} onChange={(e) => setAQuien(e.target.value)} />
          </Campo>
          <Campo etiqueta="Ejemplo real o contexto" id="f-ejemplo">
            <textarea id="f-ejemplo" className="entrada" value={ejemplo} onChange={(e) => setEjemplo(e.target.value)} />
          </Campo>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Tipo" id="f-tipo">
              <select id="f-tipo" className="entrada" value={tipoIdea} onChange={(e) => setTipoIdea(e.target.value as TipoIdea | '')}>
                <option value="">Sin definir</option>
                {TIPOS_IDEA.map((t) => (
                  <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Estado" id="f-estado">
              <select id="f-estado" className="entrada" value={estado} onChange={(e) => setEstado(e.target.value as EstadoIdea)}>
                {ESTADOS.map((t) => (
                  <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo etiqueta="Qué es y cómo funciona" id="f-desc">
            <textarea id="f-desc" className="entrada" value={descripcion} onPaste={editorImagenes.alPegar} onChange={(e) => setDescripcion(e.target.value)} />
            <div className="mt-2">
              <EditorImagenes editor={editorImagenes} />
            </div>
          </Campo>
          <Campo etiqueta="Cómo generaría ingresos" id="f-ingresos">
            <textarea id="f-ingresos" className="entrada min-h-16" value={ingresos} onChange={(e) => setIngresos(e.target.value)} />
          </Campo>
          <Campo etiqueta="Competencia o alternativas existentes" id="f-competencia">
            <textarea id="f-competencia" className="entrada min-h-16" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          </Campo>
        </>
      )}
      <Campo etiqueta="Etiquetas">
        <SelectorEtiquetas seleccion={etiquetas} onCambio={setEtiquetas} />
      </Campo>
      <Campo etiqueta="Enlaces y referencias">
        <EditorEnlaces enlaces={enlaces} onCambio={setEnlaces} />
      </Campo>
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] -mx-5 -mb-5 flex justify-end gap-2 rounded-b-2xl border-t border-borde bg-superficie/95 px-5 py-3 backdrop-blur md:bottom-0">
        <Boton variante="secundario" onClick={() => { editorImagenes.descartar(); onListo() }}>Cancelar</Boton>
        <Boton type="submit" cargando={guardando} disabled={!titulo.trim() || editorImagenes.ocupado}>
          {editorImagenes.ocupado ? 'Subiendo imagen…' : 'Guardar cambios'}
        </Boton>
      </div>
    </form>
  )
}
