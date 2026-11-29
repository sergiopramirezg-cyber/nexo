import { useId } from 'react'

/** Dos puntos unidos por una línea: coral (oportunidad) y turquesa (idea) */
export function Logo({ tamano = 28, className = '' }: { tamano?: number; className?: string }) {
  const id = useId()
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 64 64" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FF6B5B" />
          <stop offset="1" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      <line x1="18" y1="46" x2="46" y2="18" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" />
      <circle cx="18" cy="46" r="10" fill="#FF6B5B" />
      <circle cx="46" cy="18" r="10" fill="#14B8A6" />
    </svg>
  )
}

export function Marca({ tamano = 28 }: { tamano?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Logo tamano={tamano} />
      <span className="font-display text-xl font-bold tracking-tight">Nexo</span>
    </span>
  )
}
