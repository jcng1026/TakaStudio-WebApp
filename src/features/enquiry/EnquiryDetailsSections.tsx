import { Icon } from '../../components/Icon'
import { gap } from '../../lib/style'
import type { Package } from '../catalog/api'
import type { EnquiryDraft, NsfwChoice } from './draft'
import type { Terms } from './enquiryApi'
import { Section } from './Section'
import { PeoplePicker } from './PeoplePicker'
import { ReferenceImages } from './ReferenceImages'

// Sections 04 to 08 of the enquiry form and the consent checkboxes.

const NSFW_LEVELS: { value: Exclude<NsfwChoice, 'no'>; label: string }[] = [
  { value: 'slight', label: 'Slight · suggestive' },
  { value: 'moderate', label: 'Moderate · lewd' },
  { value: 'heavy', label: 'Heavy · explicit' },
]

interface DetailsProps {
  draft: EnquiryDraft
  pkg: Package
  images: Blob[]
  terms: { terms: Terms; privacy: Terms }
  errorFor: (field: string) => string | undefined
  onChange: (change: Partial<EnquiryDraft>) => void
  onImagesChange: (images: Blob[]) => void
  /** A direct enquiry link lifted the 1 model and 1 photographer rule. */
  isPeopleRuleLifted?: boolean
}

export function EnquiryDetailsSections({
  draft,
  pkg,
  images,
  terms,
  errorFor,
  onChange,
  onImagesChange,
  isPeopleRuleLifted = false,
}: DetailsProps) {
  const isNsfw = draft.nsfw !== 'no'
  return (
    <>
      <Section
        n="04"
        title="Who is coming"
        hint={`${draft.people.length} of ${pkg.included_people}`}
        error={errorFor('participants')}
      >
        <PeoplePicker
          pkg={pkg}
          people={draft.people}
          isRuleLifted={isPeopleRuleLifted}
          onChange={(people) => onChange({ people })}
        />
      </Section>

      <Section n="05" title="Your own equipment" error={errorFor('appliances')}>
        <label className="field">
          <span className="sr-only">Equipment you will bring</span>
          <div className="input area">
            <textarea
              rows={2}
              maxLength={500}
              placeholder="e.g. 2 LED tube lights, 1 strobe with softbox"
              value={draft.appliances}
              onChange={(e) => onChange({ appliances: e.target.value })}
            />
          </div>
          <small>The studio doesn&apos;t lend lights or cameras.</small>
        </label>
      </Section>

      <Section n="06" title="NSFW content" error={errorFor('nsfw')}>
        <div className="stack" style={gap('8px')}>
          <label className={`opt ${!isNsfw ? 'on' : ''}`}>
            <input
              type="radio"
              name="nsfw"
              className="sr-only"
              checked={!isNsfw}
              onChange={() => onChange({ nsfw: 'no' })}
            />
            <span className={`radio ${!isNsfw ? 'on' : ''}`} aria-hidden="true" />
            <div className="small strong">No</div>
          </label>
          <div
            className={`opt ${isNsfw ? 'on' : ''}`}
            style={{ flexDirection: 'column', alignItems: 'stretch' }}
          >
            <label className="row" style={gap('12px')}>
              <input
                type="radio"
                name="nsfw"
                className="sr-only"
                checked={isNsfw}
                onChange={() => onChange({ nsfw: 'slight' })}
              />
              <span className={`radio ${isNsfw ? 'on' : ''}`} aria-hidden="true" />
              <div className="small strong">Yes</div>
            </label>
            {isNsfw && (
              <div
                className="chips"
                role="radiogroup"
                aria-label="NSFW level"
                style={{ paddingLeft: 32, flexWrap: 'wrap' }}
              >
                {NSFW_LEVELS.map((l) => (
                  <button
                    key={l.value}
                    type="button"
                    role="radio"
                    aria-checked={draft.nsfw === l.value}
                    className={`chip ${draft.nsfw === l.value ? 'on' : ''}`}
                    onClick={() => onChange({ nsfw: l.value })}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="small muted row" style={gap('6px')}>
            <Icon name="eyeOff" size={14} /> Only the studio team can see this.
          </p>
        </div>
      </Section>

      <Section
        n="07"
        title="Special requests"
        error={errorFor('special_request') ?? errorFor('images')}
      >
        <div className="stack" style={gap('8px')}>
          <label className="field">
            <span className="sr-only">Special requests</span>
            <div className="input area">
              <textarea
                rows={3}
                maxLength={1000}
                placeholder="Anything we should prepare, e.g. a prop or the smoke machine"
                value={draft.specialRequest}
                onChange={(e) => onChange({ specialRequest: e.target.value })}
              />
            </div>
          </label>
          <ReferenceImages images={images} onChange={onImagesChange} />
        </div>
      </Section>

      <Section n="08" title="Contact">
        <div className="cols c3" style={gap('12px')}>
          <TextField
            label="Instagram handle"
            prefix="@"
            value={draft.igHandle}
            error={errorFor('ig_handle')}
            autoComplete="off"
            onChange={(igHandle) => onChange({ igHandle })}
          />
          <TextField
            label="Name"
            value={draft.name}
            error={errorFor('name')}
            autoComplete="name"
            onChange={(name) => onChange({ name })}
          />
          <TextField
            label="Phone"
            value={draft.phone}
            error={errorFor('phone')}
            autoComplete="tel"
            inputMode="tel"
            onChange={(phone) => onChange({ phone })}
          />
        </div>
      </Section>

      <div className="stack" style={gap('10px')}>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.termsAccepted}
            onChange={(e) => onChange({ termsAccepted: e.target.checked })}
          />
          <span>
            I agree to the{' '}
            <a className="link" href="/terms" target="_blank" rel="noopener noreferrer">
              booking terms
            </a>{' '}
            <span className="mono muted">v{terms.terms.version}</span>
          </span>
        </label>
        {errorFor('terms') && (
          <p className="small bad-text" role="alert">
            {errorFor('terms')}
          </p>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={draft.privacyAccepted}
            onChange={(e) => onChange({ privacyAccepted: e.target.checked })}
          />
          <span>
            I&apos;ve read the{' '}
            <a className="link" href="/privacy" target="_blank" rel="noopener noreferrer">
              privacy notice
            </a>
          </span>
        </label>
        {errorFor('privacy') && (
          <p className="small bad-text" role="alert">
            {errorFor('privacy')}
          </p>
        )}
      </div>
    </>
  )
}

function TextField({
  label,
  prefix,
  value,
  error,
  autoComplete,
  inputMode,
  onChange,
}: {
  label: string
  prefix?: string
  value: string
  error?: string
  autoComplete?: string
  inputMode?: 'tel'
  onChange: (value: string) => void
}) {
  return (
    <label className={`field ${error ? 'err' : ''}`}>
      <span>{label}</span>
      <div className="input">
        {prefix && <span className="muted">{prefix}</span>}
        <input
          value={value}
          maxLength={80}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error && <small>{error}</small>}
    </label>
  )
}
