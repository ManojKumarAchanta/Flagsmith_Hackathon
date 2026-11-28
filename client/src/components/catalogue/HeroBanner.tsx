import { useEffect, useRef, useState } from 'react'
import { genres } from '@/config/genres.config'
import type { CatalogueItem } from '@/types/catalogue'

interface HeroBannerProps {
  item: CatalogueItem
  items?: CatalogueItem[]
  onOpen: (selected: CatalogueItem) => void
}

export function HeroBanner({ item, items, onOpen }: HeroBannerProps) {
  const slides = items?.length ? items.slice(0, 5) : [item]
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const sectionRef = useRef<HTMLElement>(null)
  const backdropLayerRef = useRef<HTMLDivElement>(null)
  const glowLayerRef = useRef<HTMLDivElement>(null)
  const foregroundRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    if (slides.length <= 1 || paused) return
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length)
    }, 7000)
    return () => clearInterval(timer)
  }, [slides.length, paused])

  useEffect(() => {
    let frame = 0

    const updateParallax = () => {
      frame = 0
      const scrollY = Math.min(window.scrollY, 700)
      const { x, y } = pointerRef.current

      if (backdropLayerRef.current) {
        const translateY = scrollY * 0.45 + y * 10
        const translateX = x * 12
        const scale = 1.06 + scrollY * 0.00035
        backdropLayerRef.current.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale})`
      }

      if (glowLayerRef.current) {
        glowLayerRef.current.style.transform = `translate3d(${x * -18}px, ${scrollY * 0.22 + y * -12}px, 0)`
      }

      if (foregroundRef.current) {
        const fgY = scrollY * -0.18 + y * -5
        const fgX = x * -6
        const opacity = Math.max(0.15, 1 - scrollY / 440)
        foregroundRef.current.style.transform = `translate3d(${fgX}px, ${fgY}px, 0)`
        foregroundRef.current.style.opacity = String(opacity)
      }
    }

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(updateParallax)
    }

    const onMouseMove = (event: MouseEvent) => {
      const rect = sectionRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return
      pointerRef.current = {
        x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
        y: ((event.clientY - rect.top) / rect.height - 0.5) * 2,
      }
      schedule()
    }

    updateParallax()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('mousemove', onMouseMove)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const currentIndex = activeIndex % slides.length
  const current = slides[currentIndex] ?? item
  const genreLabels = current.genreIds.slice(0, 3).map((id) => genres[id]).filter(Boolean)

  return (
    <section
      ref={sectionRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        setPaused(false)
        pointerRef.current = { x: 0, y: 0 }
      }}
      className="relative min-h-[480px] overflow-hidden rounded-b-xl md:min-h-[640px]"
      aria-label="Featured title"
    >
      {/* Parallax Backdrop Stack (smooth cross-fade between slides) */}
      <div
        ref={backdropLayerRef}
        className="absolute -inset-x-6 -top-10 -bottom-24 will-change-transform transition-transform duration-150 ease-out"
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              idx === currentIndex ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {slide.backdropUrl && (
              <img
                src={slide.backdropUrl}
                alt=""
                className={`h-full w-full object-cover ${idx === currentIndex ? 'animate-hero-zoom' : ''}`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Midground Atmospheric Parallax Glow */}
      <div
        ref={glowLayerRef}
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_30%,_rgb(var(--color-primary)/0.22),_transparent_55%)] will-change-transform"
      />

      {/* Cinematic Vignettes */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/75 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/35 to-black/35" />

      {/* Foreground Parallax Content */}
      <div
        ref={foregroundRef}
        className="absolute bottom-14 left-4 right-4 max-w-2xl will-change-transform md:bottom-24 md:left-8"
      >
        <div key={`meta-${current.id}`} className="animate-fade-in-up">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5 rounded bg-primary px-2.5 py-0.5 text-white shadow-lg shadow-primary/30">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              Featured #{currentIndex + 1}
            </span>
            <span className="rounded border border-white/10 bg-surface/80 px-2 py-0.5 text-text backdrop-blur-sm">
              {current.mediaType === 'tv' ? 'Series' : 'Movie'}
            </span>
            {current.releaseDate && (
              <span className="rounded border border-white/10 bg-surface/80 px-2 py-0.5 text-text backdrop-blur-sm">
                {current.releaseDate.slice(0, 4)}
              </span>
            )}
            <span className="rounded border border-accent/40 bg-accent/15 px-2 py-0.5 text-accent backdrop-blur-sm">
              ★ {current.voteAverage.toFixed(1)}
            </span>
            <span className="rounded border border-white/10 bg-surface/80 px-2 py-0.5 text-muted backdrop-blur-sm">
              {current.country}
            </span>
            {genreLabels.map((label) => (
              <span key={label} className="hidden rounded bg-white/5 px-2 py-0.5 text-muted sm:inline">
                {label}
              </span>
            ))}
          </div>

          <h1 className="text-3xl font-black tracking-tight text-text drop-shadow-lg md:text-6xl">
            {current.title}
          </h1>
          <p className="mt-3 line-clamp-3 max-w-xl text-sm leading-relaxed text-text/90 drop-shadow md:text-base">
            {current.overview || 'No description is available for this title.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpen(current)}
              className="flex items-center gap-2 rounded-md bg-primary px-6 py-2.5 font-bold text-white shadow-lg shadow-primary/35 transition hover:scale-[1.02] hover:bg-hover focus:outline-none focus:ring-2 focus:ring-white"
            >
              <span>▶</span>
              <span>More Info</span>
            </button>
            {slides.length > 1 && (
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
                className="rounded-md border border-white/20 bg-surface/70 px-4 py-2.5 text-sm font-semibold text-text backdrop-blur-sm transition hover:border-white/40 hover:bg-elevated"
              >
                Next Featured ›
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Slide Progress Dots */}
      {slides.length > 1 && (
        <div className="absolute bottom-5 right-4 z-10 flex items-center gap-2 md:bottom-8 md:right-8">
          {slides.map((slide, idx) => {
            const isActive = idx === currentIndex
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show featured title ${idx + 1}: ${slide.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-300 ${
                  isActive ? 'w-10 bg-white/25' : 'w-2.5 bg-white/30 hover:bg-white/60'
                }`}
              >
                {isActive && (
                  <span
                    key={`progress-${currentIndex}-${paused ? 'paused' : 'running'}`}
                    className={`block h-full rounded-full bg-primary ${paused ? 'w-full' : 'animate-slide-progress'}`}
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
