import type { CollectionBeforeChangeHook, CollectionBeforeDeleteHook, CollectionBeforeValidateHook, CollectionConfig } from 'payload'
import { revalidatePath } from 'next/cache'
import bcrypt from 'bcryptjs'
import { isBcryptHash } from '@/app/lib/bcryptHash'
import { validateSlug } from '@/app/lib/slug'
import { keepClientPhotosPrivateOnChange, keepClientPhotosPrivateOnDelete } from './clientPhotosStayPrivate'

function toSlug(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Hash the gallery password before saving so it is never stored as plaintext.
// A value that is already a hash is left alone (e.g. on a save where the
// password field was not changed).
const hashGalleryPassword: CollectionBeforeChangeHook = async ({ data, originalDoc }) => {
  const incoming = data.password as string | undefined
  if (incoming && incoming !== originalDoc?.password && !isBcryptHash(incoming)) {
    data.password = await bcrypt.hash(incoming, 12)
  }
  return data
}

// Auto-generate slug from title so Tynnell never has to think about URLs.
// Only sets the slug if it is empty, manual slugs are preserved.
const autoSlugFromTitle: CollectionBeforeValidateHook = ({ data = {} }) => {
  if (!data.slug && data.title) {
    data.slug = toSlug(data.title as string)
  }
  return data
}

// Apply Gallery Presets (TYN-323) on creation only - fills in status,
// tapedStyle, and allowDownload when the create request does not
// already specify them, so the "New Collection" modals don't have to be
// rebuilt with pickers for every preset-able field. Never overrides a value
// the client actually sent. Best-effort: falls through to the field's own
// defaultValue if the presets global cannot be read.
const applyGalleryPresets: CollectionBeforeValidateHook = async ({ data = {}, operation, req }) => {
  if (operation !== 'create') return data
  try {
    const presets = await req.payload.findGlobal({ slug: 'gallery-presets' })
    if (data.category === undefined && presets.defaultCategory) data.category = presets.defaultCategory
    if (data.status === undefined && presets.defaultStatus) data.status = presets.defaultStatus
    if (data.tapedStyle === undefined) data.tapedStyle = presets.defaultTapedStyle ?? false
    if (data.allowDownload === undefined) data.allowDownload = presets.defaultAllowDownload ?? false
  } catch (err) {
    console.warn('[galleries] failed to apply gallery presets on create (non-fatal):', err)
  }
  return data
}

// Reset the expiry-reminder idempotency flag whenever expiresAt or
// clientEmail changes, regardless of which code path made the edit (the
// /share route, a plain Settings-tab PATCH, or a raw Payload edit) - this is
// a collection-level invariant, not something each caller should have to
// remember to do itself.
const resetExpiryReminderOnChange: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  // The editor sends "2026-12-20" and the database reads it back as "2026-12-20T00:00:00.000Z".
  const day = (value: unknown) => String(value ?? '').slice(0, 10)
  const expiresAtChanged = 'expiresAt' in data && day(data.expiresAt) !== day(originalDoc?.expiresAt)
  const clientEmailChanged = 'clientEmail' in data && (data.clientEmail ?? '') !== (originalDoc?.clientEmail ?? '')
  if (expiresAtChanged || clientEmailChanged) {
    data.expiryReminderSent = false
  }
  return data
}

// Bust the ISR cache for the affected gallery page (and the portfolio index)
// on every save so the Live Preview pane reflects changes immediately instead
// of waiting up to the 120s revalidate window (TYN-200). No-op outside a Next
// request scope (e.g. the Payload CLI).
const revalidateGallery = ({ doc }: { doc: { slug?: string | null } }) => {
  try {
    if (doc?.slug) revalidatePath(`/portfolio/${doc.slug}`)
    revalidatePath('/portfolio')
  } catch {
    // No-op outside a Next request scope.
  }
  return doc
}

// Client favorites (TYN-13): a favorites list cannot outlive its gallery. Its
// gallery column is required, and the database refuses to null it out, so
// without this a gallery that has any lists could not be deleted at all.
// Passing `req` keeps it in the same transaction as the gallery delete.
const deleteFavoriteLists: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: 'favorite-lists',
    where: { gallery: { equals: id } },
    req,
  })
}

export const Galleries: CollectionConfig = {
  slug: 'galleries',
  labels: {
    singular: 'Collection',
    plural: 'Collections',
  },
  hooks: {
    beforeChange: [hashGalleryPassword, resetExpiryReminderOnChange],
    beforeValidate: [applyGalleryPresets, autoSlugFromTitle],
    afterChange: [keepClientPhotosPrivateOnChange, revalidateGallery],
    afterDelete: [revalidateGallery],
    beforeDelete: [keepClientPhotosPrivateOnDelete, deleteFavoriteLists],
  },
  admin: {
    group: 'My Portfolio',
    useAsTitle: 'title',
    description:
      'Curated collections of photos shown on your Portfolio page. Each gallery has a category, a cover photo, and a set of photos.',
    defaultColumns: ['coverPhoto', 'title', 'category', 'updatedAt'],
    components: {
      views: {
        list: {
          Component: './components/admin/GalleryGridView#GalleryGridView',
        },
      },
    },
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      label: 'Gallery Title',
      required: true,
      admin: {
        description:
          'The name of this gallery, shown on your portfolio page. Example: "Smith Wedding" or "Fall Family Portraits".',
      },
    },
    {
      name: 'slug',
      type: 'text',
      label: 'URL Slug',
      required: true,
      unique: true,
      validate: validateSlug,
      admin: {
        description:
          'Auto-generated from the title - you do not need to set this. If you want a custom web address, you can edit it here. Use lowercase letters and hyphens only.',
      },
    },
    {
      name: 'viewOnSite',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field: './components/admin/GalleryViewOnSiteButton#GalleryViewOnSiteButton',
        },
      },
    },
    {
      name: 'category',
      type: 'select',
      label: 'Category',
      required: true,
      admin: {
        description: 'The type of session this gallery is from. Used to filter your portfolio.',
      },
      options: [
        { label: 'Weddings', value: 'weddings' },
        { label: 'Portraits', value: 'portraits' },
        { label: 'Families', value: 'families' },
        { label: 'Couples', value: 'couples' },
        { label: 'Brands', value: 'brands' },
      ],
    },
    {
      name: 'heroPhoto',
      type: 'relationship',
      label: 'Hero Photo',
      relationTo: 'photos',
      required: false,
      admin: {
        description:
          'Optional. The photo used as the full-bleed banner at the top of this gallery page. If not set, the Cover Photo is used instead.',
        components: {
          Field: './components/admin/HeroPhotoPicker#HeroPhotoPicker',
        },
      },
    },
    {
      // Not required (TYN-312): a brand-new gallery starts with no photos at
      // all, so requiring a cover at creation time made "New Collection"
      // impossible to complete. Every read site already renders a "No cover"
      // placeholder for a missing cover (GalleryGridView, CoverPhotoCell, the
      // public Weddings album grid, the Studio dashboard's recent-activity
      // strip), so this was purely a schema oversight, not a UI gap. A cover
      // gets set from the gallery editor's photo grid ("Set as cover") once
      // photos are added, or picked manually here.
      name: 'coverPhoto',
      type: 'relationship',
      label: 'Cover Photo',
      relationTo: 'photos',
      admin: {
        description:
          'The photo shown as the preview for this gallery on your portfolio page. Must be a photo already uploaded to All Photos.',
        components: {
          Cell: './components/admin/CoverPhotoCell#CoverPhotoCell',
          Field: './components/admin/CoverPhotoPicker#CoverPhotoPicker',
        },
      },
    },
    {
      name: 'bulkPhotoPicker',
      type: 'ui',
      admin: {
        components: {
          Field: './components/admin/GalleryBulkPhotoPicker#GalleryBulkPhotoPicker',
        },
      },
    },
    {
      name: 'photoArranger',
      type: 'ui',
      admin: {
        components: {
          Field: './components/admin/GalleryPhotoArranger#GalleryPhotoArranger',
        },
      },
    },
    {
      name: 'photos',
      type: 'array',
      label: 'Photos in This Gallery',
      admin: {
        description:
          'Use the button above to add photos. Drag the thumbnails to reorder them - the order here is exactly how they appear on your site. Hover a photo to set it as the cover or remove it.',
        hidden: true,
      },
      fields: [
        {
          name: 'photo',
          type: 'relationship',
          relationTo: 'photos',
          required: true,
          label: 'Photo',
        },
      ],
    },
    {
      // No defaultValue here - Payload resolves field-level defaults before
      // beforeValidate hooks run, which would pre-empt applyGalleryPresets's
      // "not provided by the client" check on create. Gallery Presets (TYN-323)
      // is the single source of truth for what a new gallery starts as; the
      // Postgres column's own DEFAULT 'published' is the final fallback if the
      // presets hook itself fails.
      name: 'status',
      type: 'select',
      label: 'Status',
      admin: {
        position: 'sidebar',
        description: 'Draft galleries are hidden from your public portfolio.',
      },
      options: [
        { label: 'Published', value: 'published' },
        { label: 'Draft', value: 'draft' },
      ],
    },
    {
      // No defaultValue - see the note on `status` above.
      name: 'tapedStyle',
      type: 'checkbox',
      label: 'Taped Photo Style',
      admin: {
        description:
          'Display this gallery with the editorial taped-photo look (each photo on a cream mat with tape corners and a slight tilt). Leave off for a clean grid.',
      },
    },
    {
      // Nothing on the site reads this: the home page is built in the website
      // editor. Hidden, and kept so the stored column is not dropped.
      name: 'featured',
      type: 'checkbox',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'displayOrder',
      type: 'number',
      label: 'Display Position',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'isPasswordProtected',
      type: 'checkbox',
      label: 'Password Protected',
      defaultValue: false,
      admin: { hidden: true },
    },
    {
      name: 'password',
      type: 'text',
      label: 'Gallery Password',
      admin: { hidden: true },
      // Defense in depth: the bcrypt hash should never reach a client bundle,
      // even if a future change accidentally spreads the raw gallery doc into
      // a component. Local API calls (SSR, gallery-auth) default to
      // overrideAccess: true and are unaffected by this.
      access: {
        read: ({ req }) => Boolean(req.user),
      },
    },
    {
      // No defaultValue - see the note on `status` above.
      name: 'allowDownload',
      type: 'checkbox',
      label: 'Allow Photo Downloads',
      admin: { hidden: true },
    },
    {
      // How many different photos the client can download (TYN-11). Empty or 0 means no limit.
      // The count is kept in gallery_downloads (app/lib/galleryDownloads.ts).
      name: 'downloadLimit',
      type: 'number',
      label: 'Download Limit',
      min: 0,
      admin: { hidden: true },
    },
    {
      // Client favorites (TYN-13). Off by default so portfolio albums never
      // show hearts; turned on per client gallery in the gallery editor.
      name: 'favoritesEnabled',
      type: 'checkbox',
      label: 'Client Favorites',
      defaultValue: false,
      admin: { hidden: true },
    },
    {
      // Empty or 0 means no limit.
      name: 'favoritesLimit',
      type: 'number',
      label: 'Favorites Limit',
      min: 0,
      admin: { hidden: true },
    },
    {
      // Search engine visibility (TYN-325) - independent of `status`. A
      // published gallery can still be excluded from search-engine indexing;
      // it stays reachable via direct link, it just won't appear in results.
      name: 'seoIndexable',
      type: 'checkbox',
      label: 'Search Engine Visible',
      defaultValue: true,
      admin: { hidden: true },
    },
    {
      // Managed via the gallery editor's Settings tab / "Send Gallery Email"
      // modal (TYN-324), not the raw Payload form.
      name: 'clientName',
      type: 'text',
      label: 'Client Name',
      admin: { hidden: true },
    },
    {
      name: 'clientEmail',
      type: 'email',
      label: 'Client Email',
      admin: { hidden: true },
    },
    {
      // When the session or event took place (TYN-311). Optional; set on the
      // Create New Collection page or in the gallery editor's Settings tab.
      name: 'eventDate',
      type: 'date',
      label: 'Event Date',
      admin: {
        hidden: true,
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'expiresAt',
      type: 'date',
      label: 'Expires On',
      admin: {
        hidden: true,
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'expiryReminderSent',
      type: 'checkbox',
      label: 'Expiry Reminder Sent',
      defaultValue: false,
      admin: { hidden: true },
    },
  ],
}
