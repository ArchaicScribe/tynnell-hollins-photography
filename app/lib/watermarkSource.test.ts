import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The server downloads the watermark image itself, so the address must be one of our own files.
// Any other address would let whoever sets it make the server call somewhere on its behalf.

const getSiteDesignMock = vi.fn()
vi.mock('./siteDesign', () => ({ getSiteDesign: () => getSiteDesignMock() }))

const { isStoredFileUrl } = await import('./r2')
const { loadFinishPlan } = await import('./photoFinish')

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubEnv('R2_PUBLIC_URL', 'https://media.example')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset().mockResolvedValue(new Response(Buffer.from('png-bytes')))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const design = (watermarkUrl: string) => ({ photoTreatment: 'color', sharpeningLevel: 'none', watermarkEnabled: true, watermarkUrl })

describe('isStoredFileUrl', () => {
  it('accepts a file in our own storage and nothing else', () => {
    expect(isStoredFileUrl('https://media.example/mark.png')).toBe(true)
    for (const url of [
      'http://169.254.169.254/latest/meta-data',
      'http://media.example/mark.png',
      'https://media.example.evil.test/mark.png',
      'https://media.example@evil.test/mark.png',
      '/mark.png',
      'not an address',
      '',
    ]) {
      expect.soft(isStoredFileUrl(url), url).toBe(false)
    }
  })
})

describe('the watermark download', () => {
  it('fetches our own file, without following a redirect elsewhere', async () => {
    getSiteDesignMock.mockResolvedValue(design('https://media.example/mark.png'))

    const plan = await loadFinishPlan()

    expect(fetchMock).toHaveBeenCalledWith('https://media.example/mark.png', { redirect: 'error' })
    expect(plan.watermark?.toString()).toBe('png-bytes')
  })

  it('never calls any other address', async () => {
    getSiteDesignMock.mockResolvedValue(design('http://127.0.0.1:8080/admin'))

    const plan = await loadFinishPlan()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(plan.watermark).toBeNull()
  })
})
