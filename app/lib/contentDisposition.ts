// A response header can only carry plain characters. A file name with accents, another
// alphabet or emoji goes in the encoded `filename*` form, with a plain stand-in beside it.
export function attachmentHeader(name: string): string {
  // Quotes and backslashes would let a name break out of the quoted value.
  const plain = name.replace(/["\\]/g, '').replace(/[^\x20-\x7e]/gu, (c) => '_'.repeat(c.length))
  if (plain === name) return `attachment; filename="${name}"`
  // Half of a split emoji cannot be encoded.
  const encoded = encodeURIComponent(name.replace(/[\ud800-\udfff]/gu, '_')).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`
}
