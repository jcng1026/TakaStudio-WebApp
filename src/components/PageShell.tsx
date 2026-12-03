import { PublicFooter } from './PublicFooter'
import { PublicHeader } from './PublicHeader'

/** Header, page content and footer for every public page. */
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main>{children}</main>
      <PublicFooter />
    </>
  )
}

export function LoadState({ isError, label = 'Loading…' }: { isError: boolean; label?: string }) {
  return (
    <div className="wrap section" role={isError ? 'alert' : 'status'}>
      <p className="sec">
        {isError ? 'Something went wrong loading this page. Please try again.' : label}
      </p>
    </div>
  )
}
