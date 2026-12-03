import { useEffect, useRef } from 'react'

// Cloudflare Turnstile, the captcha on public forms (spec 2.1, AC-24). The site key is public; the secret
// stays in the Edge Function. Locally and in CI the site key is Cloudflare's always-passing test key.

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TURNSTILE_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptLoading: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load'))
    script.onerror = () => {
      scriptLoading = null
      reject(new Error('Turnstile did not load'))
    }
    document.head.appendChild(script)
  })
  return scriptLoading
}

interface TurnstileProps {
  /** Called with a fresh token, or null when it expires or fails. */
  onToken: (token: string | null) => void
  /** Change this number to get a new token (each token can be used once). */
  resetKey: number
}

export function Turnstile({ onToken, resetKey }: TurnstileProps) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)

  useEffect(() => {
    onTokenRef.current = onToken
  })

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !box.current) return
    let cancelled = false
    const el = box.current
    loadTurnstile()
      .then((api) => {
        if (cancelled) return
        widget.current = api.render(el, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        })
      })
      .catch(() => onTokenRef.current(null))
    return () => {
      cancelled = true
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (resetKey > 0 && widget.current && window.turnstile) {
      onTokenRef.current(null)
      window.turnstile.reset(widget.current)
    }
  }, [resetKey])

  if (!TURNSTILE_SITE_KEY)
    return (
      <p className="small bad-text" role="alert">
        The captcha is not set up, so enquiries cannot be sent.
      </p>
    )
  return <div ref={box} />
}
