import { gap } from '../../lib/style'

/** A numbered part of the enquiry form, as in the approved mock (01 Package, 02 Date and time, ...). */
export function Section({
  n,
  title,
  hint,
  error,
  children,
}: {
  n: string
  title: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <fieldset className="section-fs">
      <legend className="row spread" style={{ marginBottom: 12, width: '100%' }}>
        <span className="row" style={gap('10px')}>
          <span className="mono ink">{n}</span>
          <span className="strong">{title}</span>
        </span>
        {hint && <span className="small muted">{hint}</span>}
      </legend>
      {children}
      {error && (
        <p className="small bad-text" role="alert" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
