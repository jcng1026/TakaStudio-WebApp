import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { gap } from '../lib/style'
import { Icon } from './Icon'

interface SheetProps {
  /** Accessible name of the dialog. */
  label: string
  /** Shown left of the close button. */
  heading: React.ReactNode
  /** Extra class on the overlay, for sheet-specific styles. */
  className?: string
  onClose: () => void
  children: React.ReactNode
}

/** A bottom sheet on phones and a centred dialog on desktop. Escape, the backdrop and × close it. */
export function Sheet({ label, heading, className = '', onClose, children }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div
      className={`overlay app-fixed ${className}`.trim()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="sheet stack"
        style={gap('12px')}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <div className="grabber" />
        <div className="row spread">
          {heading}
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
