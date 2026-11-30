import type { Data } from '@measured/puck'

// A page needs one main heading. Pages built on a Hero block have it there. A page that
// opens on a freeform photo canvas instead draws its headline as a text element, so the
// first "Heading" text on that opening canvas is flagged to render as the h1.
type Element = { type: string; props: Record<string, unknown> }

export function markPageHeading(data: Data): Data {
  const [first, ...rest] = data.content ?? []
  if (!first || first.type !== 'FreeformSection' || rest.some((block) => block.type === 'Hero')) return data
  const elements = ((first.props as { elements?: Element[] }).elements ?? []) as Element[]
  const at = elements.findIndex((el) => el.type === 'TextElement' && el.props.variant === 'heading' && String(el.props.text ?? '').trim() !== '')
  if (at === -1) return data
  const marked = elements.map((el, i) => (i === at ? { ...el, props: { ...el.props, pageHeading: true } } : el))
  return { ...data, content: [{ ...first, props: { ...first.props, elements: marked } }, ...rest] } as Data
}
