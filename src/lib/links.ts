// The one rule for promotion button links, mirrored exactly by the promotions.button_link check in
// supabase/migrations/20261203000000_phase1_themes.sql: a site path (never //host) with an optional
// #anchor, or an https link. Both sides are tested with the same cases (links.test.ts, pgTAP 02).
const SAFE_LINK = /^(\/([A-Za-z0-9_-][A-Za-z0-9/_-]*)?(#[A-Za-z0-9_-]+)?|https:\/\/\S+)$/

export const isSafeLink = (link: string): boolean => link === '' || SAFE_LINK.test(link)
