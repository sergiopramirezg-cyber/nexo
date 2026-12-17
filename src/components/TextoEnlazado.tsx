import { Fragment, type ReactNode } from 'react'

/** Direcciones web dentro de un texto: https://…, http://… o www.… */
const PATRON = /(\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+\.[^\s<>"]+)/gi

/** Quita la puntuación final que suele pegarse a una dirección ("…/pagina." o "(…/pagina)") */
function limpiar(url: string): [string, string] {
  let fin = url.length
  while (fin > 0) {
    const c = url[fin - 1]
    if ('.,;:!?\'"'.includes(c)) fin--
    else if (c === ')' && (url.slice(0, fin).match(/\(/g)?.length ?? 0) < (url.slice(0, fin).match(/\)/g)?.length ?? 0)) fin--
    else break
  }
  return [url.slice(0, fin), url.slice(fin)]
}

/** Versión corta para mostrar: sin "https://" ni "www.", y recortada */
function corta(url: string): string {
  let legible = url
  try {
    legible = decodeURI(url) // "%C3%B3" → "ó"
  } catch {
    /* dirección mal codificada: se muestra tal cual */
  }
  const s = legible.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '')
  return s.length > 42 ? `${s.slice(0, 40)}…` : s
}

/** Convierte las direcciones del texto en enlaces que se abren en otra pestaña */
export function enlazar(texto: string, clave = ''): ReactNode[] {
  return texto.split(PATRON).map((parte, i) => {
    if (i % 2 === 0) return <Fragment key={`${clave}${i}`}>{parte}</Fragment>
    const [url, resto] = limpiar(parte)
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
    return (
      <Fragment key={`${clave}${i}`}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={href}
          onClick={(e) => e.stopPropagation()}
          className="break-all font-medium text-violeta underline decoration-violeta/30 underline-offset-2 transition hover:decoration-violeta"
        >
          {corta(url)}
        </a>
        {resto}
      </Fragment>
    )
  })
}

export function TextoEnlazado({ texto }: { texto: string }) {
  return <>{enlazar(texto)}</>
}
