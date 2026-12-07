import { staggerItem } from './stagger'
import type { AccordionItem } from './AccordionBlock'

const BODY_FONT = "var(--font-body, 'Roboto Mono', monospace)"
const SCRIPT_FONT = 'var(--font-script-role, var(--font-display, cursive))'

const SCREEN_READER_ONLY: React.CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }

// A choice written "b. Fall": the letter is what gets circled.
const LETTERED = /^([a-z0-9][.)])(\s+)(.*)$/i

// Her "see if we have anything in common" quiz, as on Rising Roots: every question open,
// numbered choices with hers circled, and a one-line answer written in script. Two columns
// where there is room, one on a phone.
export function QuizBlock({ items }: { items: AccordionItem[] }) {
  return (
    <div style={{ maxWidth: '720px', margin: '0 auto', columnCount: 2, columnWidth: '17rem', columnGap: '3.5rem' }}>
      {items.map((item, i) => {
        const lines = (item.body ?? '').split('\n').map((line) => line.trim()).filter(Boolean)
        return (
          <div key={i} {...staggerItem(i + 1, { breakInside: 'avoid', paddingBottom: '2.25rem' })}>
            <h3 style={{ margin: '0 0 0.85rem', fontFamily: BODY_FONT, fontWeight: 400, fontSize: '0.75rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--color-detail, #9B9A9A)' }}>
              {item.title}
            </h3>
            {lines.length > 1 ? (
              <ul style={{ listStyle: 'none', margin: 0, padding: '0 0 0 1rem', fontFamily: BODY_FONT, fontSize: '0.95rem', lineHeight: 1.9, color: 'var(--color-body, #E6E1DE)' }}>
                {lines.map((line, n) => {
                  const picked = item.pick === n + 1
                  const [, letter, gap, rest] = line.match(LETTERED) ?? []
                  const circle: React.CSSProperties = picked
                    ? { display: 'inline-block', lineHeight: 1.4, padding: '0 0.3em', margin: '0 -0.3em', border: '1px solid currentColor', borderRadius: '50%', transform: 'rotate(-8deg)' }
                    : {}
                  return (
                    <li key={n}>
                      {letter ? (<><span style={circle}>{letter}</span>{gap}{rest}</>) : <span style={circle}>{line}</span>}
                      {picked && <span style={SCREEN_READER_ONLY}> (my answer)</span>}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p style={{ display: 'inline-block', margin: 0, padding: '0 0.75rem 0.15rem 0', borderBottom: '1px solid currentColor', fontFamily: SCRIPT_FONT, fontSize: '1.7rem', lineHeight: 1.3, color: 'var(--color-body, #E6E1DE)' }}>
                {lines[0]}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
