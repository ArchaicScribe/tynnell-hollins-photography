/**
 * Reads a request body as a JSON object, or returns null when it is missing, is not valid
 * JSON, or is valid JSON that is not an object (`null`, a number, a list). The routes turn
 * null into a plain 400; without this, a body of exactly `null` got past the try/catch
 * around `request.json()` and crashed on the next line with a 500.
 */
export async function readJsonObject<T extends object = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const body: unknown = await request.json()
    return body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as T) : null
  } catch {
    return null
  }
}
