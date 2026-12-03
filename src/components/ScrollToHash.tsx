import { useEffect } from 'react'
import { useLocation } from 'react-router'

/** Scrolls to the top on every new page without a #section. Pages scroll to their own #sections once
 *  their content has loaded (see useScrollToHash). */
export function ScrollToHash() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}
