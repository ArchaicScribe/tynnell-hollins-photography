// The line drawings above the client gallery notices. Drawn here because emoji are
// coloured differently on every device.
const PATHS = {
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
  hourglass: 'M7 3h10M7 21h10M8 3c0 5 4 6 4 9s-4 4-4 9M16 3c0 5-4 6-4 9s4 4 4 9',
}

export function GalleryIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block', margin: '0 auto 1.5rem', color: 'var(--color-heading, #D6D1CE)' }}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
