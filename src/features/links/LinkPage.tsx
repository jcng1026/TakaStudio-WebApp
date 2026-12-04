import { useParams } from 'react-router'
import { LoadState, PageShell } from '../../components/PageShell'
import { gap } from '../../lib/style'
import { usePackages, useThemes } from '../catalog/queries'
import { draftFromLink } from '../enquiry/draft'
import { EnquiryForm } from '../enquiry/EnquiryPage'
import { useEnquirySetup } from '../enquiry/queries'
import { useDirectLink } from './linkApi'
import { ReservationForm } from './ReservationForm'

// A direct link from the studio (spec 1.5.5, AC-11, AC-12), at /e/<token> or /r/<token>. An enquiry link opens
// the enquiry form filled in and editable; a reservation link opens a form with the time and price fixed.

export function LinkPage() {
  const { token = '' } = useParams()
  const link = useDirectLink(token)
  const themes = useThemes()
  const packages = usePackages()
  const setup = useEnquirySetup()

  if (!link.data || !themes.data || !packages.data || !setup.data)
    return (
      <PageShell>
        <LoadState isError={link.isError || themes.isError || packages.isError || setup.isError} />
      </PageShell>
    )

  if (link.data === 'not_found' || link.data === 'expired')
    return (
      <PageShell>
        <section className="wrap section stack" style={gap('12px')}>
          <h1 className="display h2">
            {link.data === 'expired' ? 'This link has been used or has expired' : 'Link not found'}
          </h1>
          <p className="sec">
            {link.data === 'expired'
              ? 'Each link works once and for a limited time. If you already sent it, your status link has everything. Otherwise message us on Instagram for a new one.'
              : 'Check that you copied the whole link, or message us on Instagram for a new one.'}
          </p>
        </section>
      </PageShell>
    )

  const data = link.data
  return (
    <PageShell>
      {data.kind === 'enquiry' ? (
        <EnquiryForm
          themes={themes.data}
          packages={packages.data}
          settings={setup.data.settings}
          terms={setup.data.terms}
          initial={draftFromLink(data, crypto.randomUUID())}
          link={{ token, isPeopleRuleLifted: data.bypass_participant_limit }}
        />
      ) : (
        <ReservationForm
          link={data}
          token={token}
          themes={themes.data}
          packages={packages.data}
          terms={setup.data.terms}
        />
      )}
    </PageShell>
  )
}
