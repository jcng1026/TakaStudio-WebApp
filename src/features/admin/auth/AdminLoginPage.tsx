import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Brand } from '../../../components/Brand'
import { gap } from '../../../lib/style'
import {
  requestCode,
  signInWithPassword,
  tryTrustedDevice,
  useAdminStatus,
  useRefreshAdminStatus,
  verifyCode,
} from './adminAuth'

export function AdminLoginPage() {
  const status = useAdminStatus()
  const refresh = useRefreshAdminStatus()
  const navigate = useNavigate()
  const [codeSent, setCodeSent] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (status.data?.verified) return <Navigate to="/admin" replace />
  // Signed in but not yet verified (e.g. after a reload): go straight to the code step.
  const showCode = codeSent || Boolean(status.data?.is_admin_account)

  async function finish() {
    await refresh()
    navigate('/admin', { replace: true })
  }

  async function onPassword(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const error = await signInWithPassword(email.trim(), password)
      if (error) {
        setMessage(error)
      } else if (await tryTrustedDevice()) {
        await finish()
      } else {
        // Show the code step straight away; the email can take a few seconds to send.
        setCodeSent(true)
        setMessage('Sending your code…')
        setMessage((await requestCode()) ?? 'Code sent. Check your email.')
      }
    } catch {
      setMessage('Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const result = await verifyCode(code.trim(), remember)
      if (result.ok) await finish()
      else setMessage(result.message)
    } catch {
      setMessage('Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function onResend() {
    setMessage((await requestCode()) ?? 'A new code is on its way.')
  }

  return (
    <main
      style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: '40px 16px' }}
    >
      <div className="stack" style={{ ...gap('24px'), width: '100%', maxWidth: 420 }}>
        <div className="row" style={{ ...gap('12px'), justifyContent: 'center' }}>
          <Brand asLink={false} />
        </div>
        {!showCode ? (
          <form className="panel stack" style={gap('14px')} onSubmit={onPassword}>
            <div className="label">Step 1 of 2</div>
            <h1 className="display h3">Admin sign-in</h1>
            <label className="field">
              <span>Email</span>
              <div className="input">
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </label>
            <label className="field">
              <span>Password</span>
              <div className="input">
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </label>
            {message && (
              <p className="small bad-text" role="alert">
                {message}
              </p>
            )}
            <button className="btn block" type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Continue'}
            </button>
          </form>
        ) : (
          <form
            className="panel stack"
            style={{ ...gap('14px'), borderColor: 'var(--accent)' }}
            onSubmit={onCode}
          >
            <div className="label">Step 2 of 2</div>
            <h1 className="display h3">Check your email</h1>
            <p className="small sec">
              We sent a 6-digit code to your email. It expires in 10 minutes.
            </p>
            <label className="field">
              <span>Code</span>
              <div className="input">
                <input
                  className="code-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  aria-describedby="code-help"
                />
              </div>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Trust this device for 30 days</span>
            </label>
            {message && (
              <p className="small bad-text" role="alert">
                {message}
              </p>
            )}
            <button className="btn block" type="submit" disabled={busy || code.length !== 6}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <p className="small muted" id="code-help">
              Wrong code 5 times locks sign-in for 15 minutes.{' '}
              <button type="button" className="link linkbtn" onClick={onResend}>
                Resend code
              </button>
            </p>
          </form>
        )}
        <p className="small muted" style={{ textAlign: 'center' }}>
          There is no public sign-up. The owner creates admin accounts.
        </p>
      </div>
    </main>
  )
}
