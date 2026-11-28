import { useEffect, type RefObject } from 'react'

export function useImpression(ref: RefObject<Element>, callback: () => void): void {
  useEffect(() => {
    const element = ref.current
    if (!element) return
    let timeout: number | undefined
    const seen = new WeakSet<Element>()
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && !seen.has(entry.target)) {
          timeout = window.setTimeout(() => {
            seen.add(entry.target)
            callback()
          }, 500)
        } else if (timeout) {
          window.clearTimeout(timeout)
        }
      })
    }, { threshold: 0.5 })
    observer.observe(element)
    return () => {
      if (timeout) window.clearTimeout(timeout)
      observer.disconnect()
    }
  }, [callback, ref])
}
