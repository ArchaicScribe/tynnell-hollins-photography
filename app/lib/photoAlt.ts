/**
 * What a photo's alt text says, as far as a visitor is concerned.
 *
 * The Photos collection fills `alt` from the file name when a photo is uploaded, so it can be
 * "DSC04806" or "RAW 1 of 19" until someone describes the photo. Read aloud by a screen reader,
 * or indexed by a search engine, that is noise. `usableAlt` returns the description if it is one,
 * or null if it only looks like a file name, so the caller can use a better fallback (a title, the
 * gallery name) or leave the picture undescribed.
 */

const NOT_A_DESCRIPTION: RegExp[] = [
  // Camera and phone file names: DSC04806, IMG 8425, DSCF1234, PXL_2024..., DJI_0001
  /^(dsc|dscf|dscn|img|imag|pxl|mvimg|dji|gopr|p)[\s_-]*\d{3,}/i,
  // Lightroom and similar exports: "RAW - 6 of 19"
  /^raw\b[\s\d()_-]*(of\s*\d+)?[\s\d()_-]*$/i,
  // Generic words followed only by a number: "Selfie 3", "Unnamed", "untitled 2", "Screenshot 2026 11 01"
  /^(unnamed|untitled|selfie|screenshot|screen shot|image|photo|picture|pic)[\s\d()_-]*$/i,
  // A UUID or a long run of hex digits, with spaces where the dashes were
  /^[0-9a-f]{8}([\s-]?[0-9a-f]{4}){3}([\s-]?[0-9a-f]{12})?$/i,
  /^[0-9a-f]{16,}$/i,
  // Still has a file extension
  /\.(jpe?g|png|webp|gif|heic|avif|tiff?)$/i,
]

export function usableAlt(alt: unknown): string | null {
  if (typeof alt !== 'string') return null
  const text = alt.trim()
  if (!text) return null
  return NOT_A_DESCRIPTION.some((pattern) => pattern.test(text)) ? null : text
}
