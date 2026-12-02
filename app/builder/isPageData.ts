// The outline a saved page or post body needs for the public render not to throw. It checks the
// outline only, not each block's own settings. Pure, so it can be tested without a request.

type Loose = Record<string, unknown>

const isObject = (value: unknown): value is Loose => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isBlockList = (value: unknown) =>
  Array.isArray(value) && value.every((block) => isObject(block) && typeof block.type === 'string' && isObject(block.props))

export function isPageData(value: unknown): boolean {
  if (!isObject(value) || !isBlockList(value.content)) return false
  if (value.root !== undefined && !isObject(value.root)) return false
  return value.zones === undefined || (isObject(value.zones) && Object.values(value.zones).every(isBlockList))
}
