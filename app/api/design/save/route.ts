import { NextResponse } from 'next/server'
import { readJsonObject } from '@/app/lib/requestBody'
import { revalidatePath } from 'next/cache'
import { requireAdminUser } from '@/app/lib/builderAuth'
import { isCssColor } from '@/app/lib/themeValue'
import { isStoredFileUrl } from '@/app/lib/r2'

// Persist the site-wide Design theme (TYN-314). Admin-only. The (site) root
// layout reads this global fresh on every request, so publishing here takes
// effect on the next page load - no separate cache invalidation needed beyond
// revalidating the layout-level cache.
export const dynamic = 'force-dynamic'

const FIELDS = [
  'logoUrl',
  'faviconUrl',
  'watermarkEnabled',
  'watermarkUrl',
  'headingFont',
  'bodyFont',
  'accentFont',
  'scriptFont',
  'colorBg',
  'colorBgAccent',
  'colorHeading',
  'colorBody',
  'colorDetail',
  'colorBtnBg',
  'colorBgCard',
  'colorBgHover',
  'colorBgOverlay',
  'colorBtnText',
  'colorBtnHover',
  'colorNavBg',
  'colorNavText',
  'colorBorder',
  'colorBorderSubtle',
  'colorBorderSolid',
  'tapeMatColor',
  'tapeColor',
  'tapeShadow',
  'paperGrain',
  'photoTreatment',
  'spacingScale',
  'buttonStyle',
  'animationsEnabled',
  'performanceMode',
  'softBandEdges',
  'sharpeningLevel',
] as const

// Empty means "follow the button colours". Every other colour needs a value.
const MAY_BE_EMPTY = new Set<string>(['colorNavBg', 'colorNavText'])

// The first colour that would break the theme, as a message to show.
function colourProblem(data: Record<string, unknown>): string | null {
  for (const [key, value] of Object.entries(data)) {
    if (!/color/i.test(key)) continue
    if (typeof value === 'string' && (isCssColor(value) || (MAY_BE_EMPTY.has(key) && value.trim() === ''))) continue
    const what = typeof value === 'string' && value.trim() ? `"${value.slice(0, 60)}" is not a complete color` : 'A color is empty'
    return `${what}, so nothing was published. Use a value like #6F6950 or rgba(0, 0, 0, 0.5).`
  }
  return null
}

export async function POST(request: Request) {
  const auth = await requireAdminUser()
  if (auth instanceof NextResponse) return auth
  const { payload } = auth

  const body = await readJsonObject<Record<string, unknown>>(request)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

  const data: Record<string, unknown> = {}
  for (const key of FIELDS) {
    if (key in body) data[key] = body[key]
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'No valid fields provided' }, { status: 400 })
  }

  // The server downloads the watermark, so it must be one of our own files.
  if (typeof data.watermarkUrl === 'string' && data.watermarkUrl && !isStoredFileUrl(data.watermarkUrl)) {
    const error = 'The watermark must come from your photo library or an upload, so nothing was published.'
    return NextResponse.json({ error }, { status: 400 })
  }

  const problem = colourProblem(data)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  try {
    await payload.updateGlobal({ slug: 'site-design', data })
  } catch (err) {
    console.error('[design/save] failed to save site design:', err)
    return NextResponse.json({ error: 'Failed to save design' }, { status: 500 })
  }

  try {
    revalidatePath('/', 'layout')
  } catch {
    // No-op outside a request scope.
  }

  return NextResponse.json({ ok: true })
}
