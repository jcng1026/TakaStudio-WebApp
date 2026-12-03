import { Link } from 'react-router'
import { PageShell } from '../../components/PageShell'
import { gap } from '../../lib/style'

export function NotFoundPage() {
  return (
    <PageShell>
      <section className="wrap section stack" style={gap('12px')}>
        <h1 className="display h1">Page not found</h1>
        <p className="sec">This link doesn't lead anywhere.</p>
        <Link to="/" className="link">
          Back to the home page
        </Link>
      </section>
    </PageShell>
  )
}
