import { revalidatePath } from 'next/cache'
import type { CollectionConfig } from 'payload'

// Runs after a save and after a delete.
const revalidateTestimonial = () => {
  try {
    revalidatePath('/')
    revalidatePath('/testimonials')
  } catch {
    // no-op outside Next.js request context
  }
}

export const Testimonials: CollectionConfig = {
  slug: 'testimonials',
  labels: {
    singular: 'Testimonial',
    plural: 'Testimonials',
  },
  admin: {
    group: 'Content',
    useAsTitle: 'clientName',
    description:
      'Reviews and quotes from your clients, shown on your homepage and testimonials page.',
    defaultColumns: ['clientName', 'sessionType', 'displayOrder', 'updatedAt'],
    components: {
      views: {
        list: {
          Component: './components/admin/TestimonialsGridView#TestimonialsGridView',
        },
      },
    },
  },
  hooks: {
    afterChange: [revalidateTestimonial],
    afterDelete: [revalidateTestimonial],
  },
  fields: [
    {
      name: 'editHeader',
      type: 'ui',
      admin: {
        components: {
          Field: './components/admin/TestimonialsEditHeader#TestimonialsEditHeader',
        },
      },
    },
    {
      name: 'clientName',
      type: 'text',
      label: 'Client Name',
      required: true,
      admin: {
        description:
          'The name shown below the quote on your website. Use first names, a couple name like "Sarah & James", or a family name like "The Martinez Family".',
      },
    },
    {
      name: 'quote',
      type: 'textarea',
      label: 'Their Words',
      required: true,
      admin: {
        description:
          "Paste the client's review exactly as you want it to appear on your website. Keep it genuine - real words from real clients build trust with future bookings.",
        rows: 4,
      },
    },
    {
      name: 'sessionType',
      type: 'select',
      label: 'Type of Session',
      admin: {
        description:
          'The type of session this review is from. Used to give visitors context and helps with SEO. Leave blank if you prefer not to categorise it.',
      },
      options: [
        { label: 'Wedding', value: 'Wedding' },
        { label: 'Engagement', value: 'Engagement' },
        { label: 'Portrait', value: 'Portrait' },
        { label: 'Family', value: 'Family' },
        { label: 'Maternity', value: 'Maternity' },
        { label: 'Event', value: 'Event' },
      ],
    },
    {
      name: 'photo',
      type: 'relationship',
      relationTo: 'photos',
      label: 'Feature Photo',
      admin: {
        description: 'Optional photo to show with this testimonial on the Testimonials page. Pick from your photo library.',
      },
    },
    {
      // Nothing on the live site reads this: the home page is built in the
      // website editor. Hidden, and kept so the stored column is not dropped.
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        hidden: true,
      },
    },
    {
      name: 'displayOrder',
      type: 'number',
      label: 'Display Order',
      admin: {
        description:
          'Controls the order testimonials appear, both on the homepage and the full Testimonials page. 1 shows first, 2 shows second, and so on. Leave blank and they display in the order they were added.',
      },
    },
  ],
}
