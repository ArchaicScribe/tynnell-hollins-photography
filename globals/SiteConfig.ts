import type { GlobalConfig } from 'payload'
import { isAdmin } from '@/app/lib/access'

export const SiteConfig: GlobalConfig = {
  slug: 'site-config',
  label: 'Site Settings',
  access: {
    read: isAdmin,
    update: isAdmin,
  },
  admin: {
    group: 'Site Settings',
    description:
      'Global settings for your website - business name, contact info, and social media links.',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Business Name',
      required: true,
      admin: {
        description:
          'Your business name as it appears in browser tabs and search results. Example: "Tynnell Hollins Photography".',
      },
    },
    {
      // Shown nowhere: each page holds its own words. Hidden, and kept so the
      // stored column is not dropped.
      name: 'tagline',
      type: 'text',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'email',
      type: 'email',
      label: 'Contact Email',
      admin: {
        description: 'Shown at the bottom of your pages and in the emails sent to clients.',
      },
    },
    {
      name: 'phone',
      type: 'text',
      label: 'Phone Number',
      admin: {
        description: 'Shown at the bottom of your pages. Leave it empty to show no number.',
      },
    },
    {
      name: 'instagramUrl',
      type: 'text',
      label: 'Instagram Profile URL',
      admin: {
        description:
          'Your full Instagram URL. Example: https://instagram.com/tynnellhollinsphotography',
      },
    },
    {
      name: 'facebookUrl',
      type: 'text',
      label: 'Facebook Page URL',
      admin: {
        description: 'Your full Facebook page URL.',
      },
    },
    {
      name: 'tiktokUrl',
      type: 'text',
      label: 'TikTok Profile URL',
      admin: {
        description: 'Your full TikTok profile URL.',
      },
    },
    {
      name: 'pinterestUrl',
      type: 'text',
      label: 'Pinterest Profile URL',
      admin: {
        description: 'Your full Pinterest profile URL.',
      },
    },
    // The photo in the picture a shared link shows (app/lib/shareCard.ts).
    // Edited on /site-settings. Empty means the photo that ships with the site.
    {
      name: 'shareImageUrl',
      type: 'text',
      label: 'Link preview photo',
      admin: {
        description:
          'The photo shown when someone shares your website in a text message or on social media. Leave empty to keep the current one.',
      },
    },
    // Rising Roots footer: the bio in the centre column and the location line
    // under "Let's connect". Edited on /site-settings. The bio has no default
    // and is left out of the footer when empty, so nothing is invented.
    {
      name: 'footerBio',
      type: 'textarea',
      label: 'Footer bio',
      admin: { description: 'A sentence or two about you, shown in the middle of the footer. Leave empty to show nothing.' },
    },
    {
      name: 'footerLocation',
      type: 'text',
      label: 'Footer location line',
      admin: { description: 'Shown with your email in the footer. Example: "Based in New Mexico | Travel Worldwide".' },
    },
    // Rising Roots gap 5: the freebie emailed to anyone who signs up through
    // an Email Signup block set to Freebie. Edited on /site-settings. Only
    // read server-side by /api/subscribe, never taken from the visitor.
    {
      name: 'freebieTitle',
      type: 'text',
      label: 'Freebie title',
      admin: { description: 'The name of your free guide, used in the email subject and heading.' },
    },
    {
      name: 'freebieUrl',
      type: 'text',
      label: 'Freebie link',
      admin: { description: 'The full https:// address of the guide (for example where the PDF is stored). Leave empty until the guide is ready.' },
    },
    // Rising Roots gap 4: the "Work with me" cards in the full-screen menu.
    // Edited on /site-settings; links are checked by app/lib/menuCards.ts
    // both when saved and when read.
    {
      name: 'menuCards',
      type: 'array',
      label: 'Menu "Work with me" cards',
      maxRows: 2,
      admin: {
        description: 'Up to two cards shown in the full-screen menu, each linking to a page.',
      },
      fields: [
        { name: 'title', type: 'text', label: 'Title' },
        { name: 'linkLabel', type: 'text', label: 'Link text' },
        { name: 'href', type: 'text', label: 'Link (a page like /services, or an https:// address)' },
        { name: 'imageUrl', type: 'text', label: 'Photo' },
      ],
    },
  ],
}
