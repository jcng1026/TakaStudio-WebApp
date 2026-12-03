import { useQuery } from '@tanstack/react-query'
import { fetchCurrentTerms, fetchSettings, fetchStatus } from './enquiryApi'

// Caching per spec 2.3: settings and terms for 10 minutes; the status page is never cached.
const TEN_MINUTES = 10 * 60 * 1000

/** Opening hours, the payment deadline and the current terms, which the form needs before it shows. */
export const useEnquirySetup = () =>
  useQuery({
    queryKey: ['enquiry-setup'],
    queryFn: async () => {
      const [settings, terms] = await Promise.all([fetchSettings(), fetchCurrentTerms()])
      return { settings, terms }
    },
    staleTime: TEN_MINUTES,
  })

export const useEnquiryStatus = (token: string) =>
  useQuery({
    queryKey: ['enquiry-status', token],
    queryFn: () => fetchStatus(token),
    staleTime: 0,
    retry: false,
  })
