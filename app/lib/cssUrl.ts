/** A CSS url() for a file address. Quoted, because photo file names can hold spaces and brackets. */
export function cssUrl(src: string | null | undefined): string | undefined {
  return src ? `url("${src.replace(/["\\\n\r]/g, (c) => encodeURIComponent(c))}")` : undefined
}
