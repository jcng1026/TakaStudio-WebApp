import { LoadState, PageShell } from '../../../components/PageShell'
import { useScrollToHash } from '../../../components/useScrollToHash'
import { usePackages, usePromotions, useThemes } from '../queries'
import { FrontSection } from './FrontSection'
import { HowSection, PackagesSection } from './InfoSections'
import { LimitedSection } from './LimitedSection'
import { PromotionsSection } from './PromotionsSection'
import { ThemesSection } from './ThemesSection'

export function HomePage() {
  const themes = useThemes()
  const packages = usePackages()
  const promotions = usePromotions()
  const ready = Boolean(themes.data && packages.data)
  useScrollToHash(ready)

  if (!themes.data || !packages.data) {
    return (
      <PageShell>
        <LoadState isError={themes.isError || packages.isError} />
      </PageShell>
    )
  }
  return (
    <PageShell>
      <FrontSection themes={themes.data} />
      <PromotionsSection promotions={promotions.data} isError={promotions.isError} />
      <LimitedSection themes={themes.data} />
      <ThemesSection themes={themes.data} />
      <PackagesSection packages={packages.data} />
      <HowSection />
    </PageShell>
  )
}
