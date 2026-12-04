import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
  },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      // Unit coverage measures business logic (spec 2.4 Definition of Done). Components, Supabase
      // data-access wrappers, query hooks, constants and browser-only canvas code are exercised by the
      // pgTAP (supabase/tests) and Playwright (tests/e2e) suites instead.
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/lib/supabase.ts',
        'src/lib/media.ts',
        'src/lib/studio.ts',
        'src/lib/style.ts',
        'src/lib/webp.ts',
        'src/features/**/api.ts',
        'src/features/**/*Api.ts',
        'src/features/**/queries.ts',
        'src/features/admin/auth/adminAuth.ts',
        'src/features/admin/image/availabilityCanvas.ts',
      ],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
