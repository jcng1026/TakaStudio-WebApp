import type { StatusLabel } from '../features/catalog/themeStatus'

export function StatusDot({ tone, text }: StatusLabel) {
  return (
    <span className={`status ${tone}`.trim()}>
      <span className="dot" />
      {text}
    </span>
  )
}
