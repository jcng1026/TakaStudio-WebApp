import { useEffect } from 'react'
import { useLocation } from 'react-router'

/** Call from a page once its data is ready: scrolls to the #section in the address, if any. */
export function useScrollToHash(ready: boolean) {
  const { hash } = useLocation()
  useEffect(() => {
    if (!ready || !hash) return
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' })
  }, [ready, hash])
}
