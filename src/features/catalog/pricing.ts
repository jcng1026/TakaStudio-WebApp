import type { PackagePrice } from './api'

// Prices are worked out in the database (public.prices); this file only formats them.

/** 'RM1,234' */
export function formatRinggit(amount: number): string {
  return `RM${amount.toLocaleString('en-MY')}`
}

/** The cheapest way in: the first package (Basic), which the database returns first. */
export function startingPrice(prices: PackagePrice[]): PackagePrice | undefined {
  return prices[0]
}

/** 'By the hour' or '3 hours'. */
export function durationText(hours: number | null): string {
  return hours ? `${hours} hours` : 'By the hour'
}
