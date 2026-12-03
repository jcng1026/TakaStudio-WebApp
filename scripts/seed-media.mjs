// Uploads the mock's photos, poster and logo to the LOCAL Supabase `media` bucket, at the paths that
// supabase/seed.sql points to. Local only: the files are Taka's and live in the git-ignored design/assets/web.
// Usage: npm run db:seed-media   (after npm run db:reset)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const SOURCE = 'design/assets/web'
const themeDir = (n) => `themes/20000000-0000-4000-8000-00000000000${n}`
const FILES = [
  [`${themeDir(1)}/30000000-0000-4000-8000-000000000101.webp`, 'cyberpunk/3.webp'],
  [`${themeDir(1)}/30000000-0000-4000-8000-000000000102.webp`, 'cyberpunk/1.webp'],
  [`${themeDir(1)}/30000000-0000-4000-8000-000000000103.webp`, 'cyberpunk/2.webp'],
  [`${themeDir(2)}/30000000-0000-4000-8000-000000000201.webp`, 'fantasy-christmas-theme/3.webp'],
  [`${themeDir(2)}/30000000-0000-4000-8000-000000000202.webp`, 'fantasy-christmas-theme/1.webp'],
  [`${themeDir(3)}/30000000-0000-4000-8000-000000000301.webp`, 'retro-bar/2.webp'],
  [`${themeDir(3)}/30000000-0000-4000-8000-000000000302.webp`, 'retro-bar/1.webp'],
  [
    `${themeDir(4)}/30000000-0000-4000-8000-000000000401.webp`,
    'japanese-classroom/retouch_2026.webp',
  ],
  [`${themeDir(5)}/30000000-0000-4000-8000-000000000501.webp`, 'halloween-temple/2.webp'],
  [`${themeDir(5)}/30000000-0000-4000-8000-000000000502.webp`, 'halloween-temple/1.webp'],
  ['promotions/40000000-0000-4000-8000-000000000001.webp', 'promo/christmas-20.webp'],
  ['brand/logo-white.png', 'logo-white.png'],
]

function localStack() {
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
    encoding: 'utf8',
    shell: true,
  })
  const env = Object.fromEntries(
    out
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  )
  const url = env.API_URL
  const key = env.SECRET_KEY || env.SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Local Supabase is not running. Run: npm run db:start')
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url))
    throw new Error(`Refusing to seed a non-local stack: ${url}`)
  return { url, key }
}

if (!existsSync(SOURCE)) {
  console.error(
    `No ${SOURCE} folder: the mock photos are not on this machine, so there is nothing to upload.`,
  )
  process.exit(1)
}

const { url, key } = localStack()
const supabase = createClient(url, key, { auth: { persistSession: false } })
let failed = 0
for (const [path, file] of FILES) {
  const body = readFileSync(join(SOURCE, file))
  const contentType = file.endsWith('.png') ? 'image/png' : 'image/webp'
  const { error } = await supabase.storage
    .from('media')
    .upload(path, body, { contentType, upsert: true })
  if (error) {
    failed += 1
    console.error(`x ${path}: ${error.message}`)
  } else {
    console.log(`ok ${path}`)
  }
}
process.exit(failed ? 1 : 0)
