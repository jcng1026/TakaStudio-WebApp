import { useQuery } from '@tanstack/react-query'
import { fetchPackages, fetchPromotions, fetchThemeBySlug, fetchThemes } from './api'

// Caching per spec 2.3: public catalogue data is cached in the browser for 5 minutes.
const FIVE_MINUTES = 5 * 60 * 1000

export const catalogKeys = {
  themes: ['themes'] as const,
  theme: (slug: string) => ['themes', slug] as const,
  packages: ['packages'] as const,
  promotions: ['promotions'] as const,
}

export const useThemes = () =>
  useQuery({ queryKey: catalogKeys.themes, queryFn: fetchThemes, staleTime: FIVE_MINUTES })

export const useTheme = (slug: string) =>
  useQuery({
    queryKey: catalogKeys.theme(slug),
    queryFn: () => fetchThemeBySlug(slug),
    staleTime: FIVE_MINUTES,
  })

export const usePackages = () =>
  useQuery({ queryKey: catalogKeys.packages, queryFn: fetchPackages, staleTime: FIVE_MINUTES })

export const usePromotions = () =>
  useQuery({ queryKey: catalogKeys.promotions, queryFn: fetchPromotions, staleTime: FIVE_MINUTES })
