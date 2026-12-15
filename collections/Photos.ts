import { revalidatePath } from 'next/cache'
import type { CollectionBeforeValidateHook, CollectionConfig } from 'payload'
import { recordOriginalFilename } from './photoOriginalFilename'
import { r2OriginalsStore } from '@/app/lib/privateOriginals'
import { photoOriginalHooks } from './photoOriginals'
import { flagRebuiltSizes, postProcessRebuiltSizes } from './photoSizePipeline'
import { blockDeletingUsedPhoto } from './photoDeleteGuard'

// TYN-11: full-resolution originals live in a private bucket; the public file
// is a display-size copy. See photoOriginals.ts.
export const photoOriginals = photoOriginalHooks(r2OriginalsStore)

// Auto-populate title and alt from the filename so bulk uploads never get
// blocked by required-field validation. Tynnell can clean up titles/alt text
// later at her own pace.
const autoPopulateFromFilename: CollectionBeforeValidateHook = ({ data = {} }) => {
  const filename = (data.filename as string | undefined) ?? ''

  if (!data.title && filename) {
    // "smith-wedding_first-dance.jpg" -> "Smith wedding first dance"
    const stem = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
    data.title = stem.charAt(0).toUpperCase() + stem.slice(1)
  }

  if (!data.alt && data.title) {
    data.alt = data.title as string
  }

  return data
}

// Runs after a save and after a delete.
const revalidatePhoto = () => {
  try {
    revalidatePath('/portfolio')
    revalidatePath('/')
  } catch {
    // no-op outside Next.js request context
  }
}

export const Photos: CollectionConfig = {
  slug: 'photos',
  labels: {
    singular: 'Photo',
    plural: 'Photos',
  },
  // TYN-11: a duplicate would copy originalKey and share the private
  // original with the photo it came from.
  disableDuplicate: true,
  hooks: {
    beforeOperation: [photoOriginals.beforeOperation],
    beforeValidate: [autoPopulateFromFilename, recordOriginalFilename],
    beforeChange: [photoOriginals.beforeChange, flagRebuiltSizes],
    afterChange: [revalidatePhoto],
    beforeDelete: [blockDeletingUsedPhoto],
    afterOperation: [photoOriginals.afterOperation, postProcessRebuiltSizes],
    afterDelete: [revalidatePhoto, photoOriginals.afterDelete],
  },
  upload: {
    staticDir: 'media',
    adminThumbnail: 'thumbnail',
    bulkUpload: true,
    // Widths bumped and an explicit JPEG quality set (TYN-344) - card/hero
    // were sized for a 1x display. A photography portfolio is disproportionately
    // viewed on high-DPI screens (2x/3x), where a 1920px "hero" gets upscaled by
    // the browser for any full-bleed section wider than that in physical
    // pixels - the actual complaint (About page hero "looks noticeably
    // blurry"). Sharp's own default quality (~80) was also being re-compressed
    // a second time by next/image's default (75); setting quality explicitly
    // here avoids stacking two lossy passes at a low setting.
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'centre',
        formatOptions: { format: 'jpeg', options: { quality: 80 } },
      },
      {
        name: 'card',
        width: 1200,
        height: 900,
        position: 'centre',
        formatOptions: { format: 'jpeg', options: { quality: 85 } },
      },
      {
        name: 'hero',
        width: 2560,
        height: 1440,
        position: 'centre',
        formatOptions: { format: 'jpeg', options: { quality: 88 } },
      },
      {
        // For the full-screen view (TYN-361). The sizes above are cut to a fixed shape; this
        // one keeps the photo's own, and a small photo is not enlarged. The name ends the
        // same way for every shape, which is how globals.css knows it is already treated.
        name: 'full',
        width: 2560,
        height: 2560,
        fit: 'inside',
        withoutEnlargement: true,
        generateImageName: ({ originalName, width, height, extension }) => `${originalName}-${width}x${height}-uncropped.${extension}`,
        formatOptions: { format: 'jpeg', options: { quality: 88 } },
      },
    ],
    // TYN-11: the formats the upload route accepts. Anything else (TIFF, say)
    // gets no display copy and would be published at full resolution.
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    // Payload will otherwise fetch any web address given instead of a file.
    pasteURL: false,
  },
  admin: {
    group: 'My Portfolio',
    useAsTitle: 'title',
    description:
      'Your photo library. Drop images here and they upload instantly - title and alt text are filled in automatically from the filename so you can bulk-upload without stopping. Edit any photo afterwards to update the details.',
    defaultColumns: ['filename', 'title', 'category', 'featured', 'updatedAt'],
    components: {
      views: {
        list: {
          Component: './components/admin/PhotoGridView#PhotoGridView',
        },
      },
    },
  },
  fields: [
    {
      // Custom edit header: large preview + metadata + featured/gallery at a
      // glance. Sits above the form fields; Payload still owns Save + upload.
      name: 'editHeader',
      type: 'ui',
      admin: {
        components: {
          Field: './components/admin/PhotoEditHeader#PhotoEditHeader',
        },
      },
    },
    {
      // TYN-11: where this photo's full-resolution original sits in the
      // private R2_ORIGINALS_BUCKET. Set by photoOriginals.beforeChange.
      name: 'originalKey',
      type: 'text',
      admin: { hidden: true },
      access: { read: ({ req }) => Boolean(req.user) },
    },
    {
      // The name of the file as uploaded, before Payload's de-dup suffix
      // ("name-1.jpg"). Filled by recordOriginalFilename; used by the gallery
      // editor's "Copy file names" so a Lightroom search matches.
      name: 'originalFilename',
      type: 'text',
      admin: { hidden: true },
    },
    {
      // What the photo's web sizes were finished with (colour treatment, sharpening,
      // watermark), as a string from finishSignature() in app/lib/photoFinish.ts. Set by
      // collections/photoSizePipeline.ts after finishing succeeds, cleared when the sizes
      // are rebuilt. Empty means "not known to be at the current look". "Apply to all
      // photos" skips photos whose value already matches the site design.
      name: 'finishSignature',
      type: 'text',
      admin: { hidden: true, readOnly: true },
    },
    {
      name: 'title',
      type: 'text',
      label: 'Internal Name',
      admin: {
        description:
          'Your private label for this photo - never shown to visitors. Auto-filled from the filename. Rename it to something meaningful for you: "Smith Wedding - First Dance", "Outdoor Portraits - Golden Hour". To add text that appears on your live site beneath this photo, use the Caption field below.',
      },
    },
    {
      name: 'alt',
      type: 'text',
      label: 'Alt Text (Accessibility and SEO)',
      admin: {
        description:
          'Describe what is in this photo. Screen readers read this aloud for visually impaired visitors and Google uses it to understand your images. Auto-filled on upload - update it when you have a moment. Example: "Bride and groom laughing during their first dance at an outdoor reception."',
      },
    },
    {
      name: 'category',
      type: 'select',
      label: 'Category',
      admin: {
        description: 'The type of session this photo is from. Used to filter your portfolio.',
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
      name: 'viewInPortfolio',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field: './components/admin/PhotoViewInPortfolioButton#PhotoViewInPortfolioButton',
        },
      },
    },
    {
      name: 'caption',
      type: 'text',
      label: 'Caption (Public)',
      admin: {
        description:
          'Optional. This text appears beneath this photo on your live gallery pages - visitors will see it. Leave it blank for no caption. Example: "Dancing under the stars at a Napa Valley vineyard."',
      },
    },
    {
      name: 'featured',
      type: 'checkbox',
      label: 'Feature This Photo',
      defaultValue: false,
      admin: {
        description:
          'Featured photos appear in the row of photos at the bottom of your pages. Up to six are shown.',
      },
    },
    {
      name: 'displayOrder',
      type: 'number',
      label: 'Display Position',
      admin: {
        description:
          'Controls the order this photo appears in. Lower numbers appear first. Leave blank and sort manually later.',
      },
    },
  ],
}
