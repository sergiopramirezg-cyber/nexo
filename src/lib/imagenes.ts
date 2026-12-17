import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Espacio privado de Supabase donde se guardan las imágenes */
const ESPACIO = 'imagenes'
const LADO_MAXIMO = 1600
const LADO_MINIATURA = 480
/** Duración de los enlaces firmados para ver imágenes privadas */
const SEGUNDOS_URL = 60 * 60 * 6

export const MAX_IMAGENES_REGISTRO = 6
export const MAX_IMAGENES_COMENTARIO = 3

/** Ruta de la miniatura: <id>.webp → <id>.m.webp */
export const rutaMiniatura = (ruta: string) => ruta.replace(/\.(webp|jpg)$/, '.m.$1')

// ---------------------------------------------------------------- Compresión

async function dibujar(archivo: Blob, lado: number): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(bmp.width * escala))
  lienzo.height = Math.max(1, Math.round(bmp.height * escala))
  const ctx = lienzo.getContext('2d')!
  // Fondo blanco para imágenes con transparencia (si terminan en JPG)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height)
  bmp.close()
  const aBlob = (tipo: string, calidad: number) =>
    new Promise<Blob | null>((ok) => lienzo.toBlob(ok, tipo, calidad))
  // WebP pesa menos; algunos navegadores (Safari antiguo) no lo generan y se usa JPG
  const webp = await aBlob('image/webp', 0.8)
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' }
  const jpg = await aBlob('image/jpeg', 0.82)
  if (!jpg) throw new Error('No se pudo procesar la imagen')
  return { blob: jpg, ext: 'jpg' }
}

/** Achica la imagen, la sube junto a su miniatura y devuelve su ruta */
export async function subirImagen(archivo: File): Promise<string> {
  if (!archivo.type.startsWith('image/')) throw new Error('Ese archivo no es una imagen')
  let grande: Awaited<ReturnType<typeof dibujar>>
  let chica: Awaited<ReturnType<typeof dibujar>>
  try {
    grande = await dibujar(archivo, LADO_MAXIMO)
    chica = await dibujar(archivo, LADO_MINIATURA)
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.')
  }
  const id = crypto.randomUUID()
  const ruta = `${id}.${grande.ext}`
  const espacio = supabase.storage.from(ESPACIO)
  const subir = (destino: string, d: typeof grande) =>
    espacio.upload(destino, d.blob, { contentType: d.ext === 'webp' ? 'image/webp' : 'image/jpeg', cacheControl: '31536000' })
  const [a, b] = await Promise.all([subir(ruta, grande), subir(rutaMiniatura(ruta), chica)])
  if (a.error || b.error) {
    void espacio.remove([ruta, rutaMiniatura(ruta)])
    throw a.error ?? b.error
  }
  guardarUrlLocal(ruta, grande.blob)
  return ruta
}

/** Borra imágenes del almacenamiento (si no se puede, se ignora: no afecta lo guardado) */
export async function borrarImagenes(rutas: string[]) {
  if (!rutas.length) return
  await supabase.storage.from(ESPACIO).remove(rutas.flatMap((r) => [r, rutaMiniatura(r)]))
}

// ---------------------------------------------------------------- Enlaces para verlas

const cache = new Map<string, { url: string; vence: number }>()
const pendientes = new Map<string, Promise<void>>()

/** Recién subida: se muestra desde el propio dispositivo, sin esperar a la red */
function guardarUrlLocal(ruta: string, archivo: Blob) {
  const url = URL.createObjectURL(archivo)
  const vence = Date.now() + 1000 * 60 * 60 * 24
  cache.set(ruta, { url, vence })
  cache.set(rutaMiniatura(ruta), { url, vence })
}

async function firmar(rutas: string[]) {
  const faltan = rutas.filter((r) => {
    const c = cache.get(r)
    return (!c || c.vence < Date.now() + 60_000) && !pendientes.has(r)
  })
  if (faltan.length) {
    const tarea = (async () => {
      const { data } = await supabase.storage.from(ESPACIO).createSignedUrls(faltan, SEGUNDOS_URL)
      const vence = Date.now() + SEGUNDOS_URL * 1000
      for (const d of data ?? []) if (d.signedUrl && d.path) cache.set(d.path, { url: d.signedUrl, vence })
    })()
    for (const r of faltan) pendientes.set(r, tarea)
    try {
      await tarea
    } finally {
      for (const r of faltan) pendientes.delete(r)
    }
  }
  await Promise.all(rutas.map((r) => pendientes.get(r)))
}

/** Enlaces para ver un grupo de imágenes privadas: ruta → url */
export function useUrlsImagenes(rutas: string[]): Record<string, string> {
  const clave = rutas.join('|')
  const desdeCache = () => Object.fromEntries(rutas.flatMap((r) => (cache.has(r) ? [[r, cache.get(r)!.url]] : [])))
  const [urls, setUrls] = useState<Record<string, string>>(desdeCache)
  useEffect(() => {
    let vivo = true
    if (!rutas.length) return
    void firmar(rutas).then(() => vivo && setUrls(desdeCache()))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return urls
}
