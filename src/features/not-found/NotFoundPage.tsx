import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 text-neutral-600">This link doesn't lead anywhere.</p>
      <Link to="/" className="mt-6 underline underline-offset-4">
        Back to TakaStudio
      </Link>
    </main>
  )
}
