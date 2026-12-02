import { getSiteConfig, instagramHandle, type SiteConfigData } from './siteConfig'
import { escapeHtml } from './validation'
import { DEFAULT_EMAIL_BRAND, type EmailBrand } from './emails'

// The business details for the emails clients receive, taken from Site Settings so a change
// there reaches the emails as well as the website (TYN-326). Server-only, like siteConfig.

// Only a secure link is kept, like the social links on the website (the save route enforces
// https), so a value written to the database by hand cannot put anything else in an email.
const isHttps = (url: string) => /^https:\/\/[^\s"'<>]+$/i.test(url.trim())

export function emailBrandFrom(config: SiteConfigData): EmailBrand {
  const instagram = isHttps(config.instagramUrl) ? config.instagramUrl.trim() : ''
  return {
    name: escapeHtml(config.title),
    location: escapeHtml(config.footerLocation.trim()),
    email: escapeHtml(config.email),
    instagramUrl: escapeHtml(instagram),
    instagramHandle: escapeHtml(instagram ? instagramHandle(instagram) : ''),
  }
}

// An email still goes out when Site Settings cannot be read: getSiteConfig falls back to its
// defaults, and this falls back further if even that fails.
export async function getEmailBrand(): Promise<EmailBrand> {
  try {
    return emailBrandFrom(await getSiteConfig())
  } catch {
    return DEFAULT_EMAIL_BRAND
  }
}
