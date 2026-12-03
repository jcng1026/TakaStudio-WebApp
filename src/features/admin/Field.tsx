/** A labelled admin form field in the design's .field / .input style. */
export function Field({
  label,
  hint,
  area,
  children,
}: {
  label: string
  hint?: string
  area?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={`input ${area ? 'area' : ''}`}>{children}</div>
      {hint && <small>{hint}</small>}
    </label>
  )
}
