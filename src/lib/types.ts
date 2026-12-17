export type Rol = 'miembro' | 'admin'
export type FrecuenciaResumen = 'diario' | 'semanal' | 'ninguno'

export interface Miembro {
  id: string
  email: string
  nombre: string | null
  color: string
  rol: Rol
  activo: boolean
  user_id: string | null
  ultima_visita: string | null
  /** Recibe avisos por correo (pasos asignados, menciones, vencimientos y resumen) */
  avisos_correo: boolean
  /** Frecuencia del resumen de novedades por correo */
  resumen: FrecuenciaResumen
  creado_en: string
}

export interface Etiqueta {
  id: string
  nombre: string
  creado_por: string | null
  creado_en: string
}

export interface Enlace {
  titulo: string
  url: string
}

interface RegistroBase {
  id: string
  titulo: string
  descripcion: string | null
  etiquetas: string[]
  enlaces: Enlace[]
  /** Rutas de imágenes en el almacenamiento (hasta 6) */
  imagenes: string[]
  autor_id: string | null
  creado_en: string
  editado_por: string | null
  editado_en: string
  eliminado_por: string | null
  eliminado_en: string | null
}

/** Dolor o problema, oportunidad de desarrollo u oportunidad comercial */
export type TipoOportunidad = 'dolor' | 'desarrollo' | 'comercial'

export interface Oportunidad extends RegistroBase {
  tipo: TipoOportunidad | null
  a_quien_afecta: string | null
  ejemplo: string | null
}

export type TipoIdea = 'app' | 'sistema' | 'servicio' | 'negocio' | 'proyecto' | 'otro'
export type EstadoIdea = 'propuesta' | 'evaluacion' | 'desarrollo' | 'lanzada' | 'descartada'

export interface Idea extends RegistroBase {
  tipo: TipoIdea | null
  estado: EstadoIdea
  ingresos: string | null
  competencia: string | null
}

export type TipoRegistro = 'oportunidad' | 'idea'

export interface Vinculo {
  id: string
  oportunidad_id: string
  idea_id: string
  nota: string | null
  creado_por: string | null
  creado_en: string
}

export interface VotoOportunidad {
  oportunidad_id: string
  miembro_id: string
  estrellas: number
  actualizado_en: string
}

export interface VotoIdea {
  idea_id: string
  miembro_id: string
  estrellas: number
  actualizado_en: string
}

/** "Yo también lo veo" */
export interface LoVeo {
  oportunidad_id: string
  miembro_id: string
  creado_en: string
}

/** "Me interesa participar" */
export interface Interesado {
  idea_id: string
  miembro_id: string
  creado_en: string
}

export interface Comentario {
  id: string
  oportunidad_id: string | null
  idea_id: string | null
  texto: string
  menciones: string[]
  /** Rutas de imágenes en el almacenamiento (hasta 3) */
  imagenes: string[]
  autor_id: string | null
  creado_en: string
  editado_en: string | null
}

/** Próximo paso de una idea */
export interface Paso {
  id: string
  idea_id: string
  descripcion: string
  responsable_id: string | null
  fecha_limite: string | null
  hecho: boolean
  hecho_en: string | null
  hecho_por: string | null
  creado_por: string | null
  creado_en: string
}

export type TipoNotificacion = 'paso_asignado' | 'mencion' | 'comentario' | 'edicion' | 'vinculo' | 'respuesta' | 'estado_idea'

export interface Notificacion {
  id: number
  miembro_id: string
  tipo: TipoNotificacion
  actor_id: string | null
  oportunidad_id: string | null
  idea_id: string | null
  detalle: Record<string, unknown> | null
  leida: boolean
  creado_en: string
}

export interface Actividad {
  id: number
  miembro_id: string | null
  accion: string
  tabla: string
  registro_id: string | null
  detalle: Record<string, unknown> | null
  creado_en: string
}
