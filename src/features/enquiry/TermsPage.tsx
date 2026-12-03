import { LoadState, PageShell } from '../../components/PageShell'
import { useEnquirySetup } from './queries'

/** The current booking terms or privacy notice (versioned; each enquiry records the version accepted). */
export function TermsPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const setup = useEnquirySetup()
  if (!setup.data)
    return (
      <PageShell>
        <LoadState isError={setup.isError} />
      </PageShell>
    )
  const doc = setup.data.terms[kind]
  const [title, ...rest] = doc.body.split('\n')
  return (
    <PageShell>
      <article className="wrap section" style={{ maxWidth: 720 }}>
        <h1 className="display h2" style={{ marginBottom: 6 }}>
          {title}
        </h1>
        <p className="mono muted small" style={{ marginBottom: 20 }}>
          Version {doc.version}
        </p>
        <div className="pre-line sec">{rest.join('\n').trim()}</div>
      </article>
    </PageShell>
  )
}
