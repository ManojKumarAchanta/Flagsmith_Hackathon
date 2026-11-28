import { appConfig } from '@/config/app.config'

export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconSize = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7'
  const textSize = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-xl' : 'text-2xl'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconSize} shrink-0 drop-shadow`}
        aria-hidden="true"
      >
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="16"
          fill="rgb(var(--color-surface))"
          stroke="rgb(var(--color-primary))"
          strokeWidth="3"
        />
        <path
          d="M19 20H45L24 44H45"
          stroke="rgb(var(--color-primary))"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M40 28L49 32L40 36V28Z" fill="rgb(var(--color-accent))" />
      </svg>
      <span className={`${textSize} font-black tracking-tight text-text`}>
        {appConfig.logoText}
      </span>
    </span>
  )
}
