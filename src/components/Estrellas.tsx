import { useState } from 'react'
import { Star } from 'lucide-react'
import { decimal, plural } from '../lib/formato'

interface Props {
  promedio: number
  votos: number
  miVoto: number | null
  onVotar: (estrellas: number | null) => void
  tamano?: 'sm' | 'md' | 'lg'
  resumen?: boolean
}

/**
 * Las estrellas muestran TU voto (tócalas para votar; toca la misma de nuevo para quitarlo).
 * Al lado se ve el promedio del grupo y el número de votos.
 */
// Siempre doradas (convención universal de calificación), en oportunidades y en ideas
const color = 'var(--estrella)'

export function Estrellas({ promedio, votos, miVoto, onVotar, tamano = 'sm', resumen = true }: Props) {
  const [sobre, setSobre] = useState<number | null>(null)
  const [pop, setPop] = useState<number | null>(null)
  const valor = sobre ?? miVoto ?? 0
  const icono = tamano === 'lg' ? 'size-8' : tamano === 'md' ? 'size-6' : 'size-[18px]'

  return (
    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <div
        className="flex items-center"
        role="radiogroup"
        aria-label="Tu voto"
        onMouseLeave={() => setSobre(null)}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const llena = n <= valor
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={miVoto === n}
              aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}${miVoto === n ? ' (toca para quitar tu voto)' : ''}`}
              title={miVoto === n ? 'Quitar mi voto' : `Votar ${n}`}
              onMouseEnter={() => setSobre(n)}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setPop(n)
                setTimeout(() => setPop(null), 380)
                onVotar(miVoto === n ? null : n)
              }}
              className={`rounded-md p-0.5 transition-transform hover:scale-110 ${pop === n ? 'animate-pop' : ''}`}
            >
              <Star
                className={`${icono} transition-colors ${llena ? '' : 'text-borde'}`}
                style={llena ? { color, fill: color } : { fill: 'transparent' }}
                strokeWidth={1.8}
              />
            </button>
          )
        })}
      </div>
      {resumen && (
        <span className="text-xs text-tenue tabular-nums">
          {votos ? (
            <>
              <strong className="font-semibold text-texto">{decimal(promedio)}</strong> · {plural(votos, 'voto', 'votos')}
            </>
          ) : (
            'Sin votos'
          )}
        </span>
      )}
    </div>
  )
}
