import { useEffect, useRef } from 'react'
import { useAppDispatch } from '@/app/hooks'
import { addActiveTime } from '@/features/metrics/slice'

export function useEngagementTimer() {
  const dispatch = useAppDispatch()
  const lastActive = useRef(0)
  useEffect(() => {
    const touch = () => { lastActive.current = Date.now() }
    const events = ['mousemove', 'keydown', 'touchstart', 'scroll', 'click']
    events.forEach((event) => window.addEventListener(event, touch, { passive: true }))
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActive.current < 60000) {
        dispatch(addActiveTime(15000))
      }
    }, 15000)
    return () => {
      window.clearInterval(heartbeat)
      events.forEach((event) => window.removeEventListener(event, touch))
    }
  }, [dispatch])
}
