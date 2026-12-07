import type { CollectionConfig } from 'payload'
import { isAdmin } from '@/app/lib/access'

// A copy of each message sent through the site's forms, so one that never arrives by email is
// not lost. Only the forms write them (app/lib/inquiryRecord.ts, through the local API), and
// they are read and deleted in Studio Manager > Inquiries.
const nobody = () => false

export const Inquiries: CollectionConfig = {
  slug: 'inquiries',
  labels: { singular: 'Inquiry', plural: 'Inquiries' },
  admin: {
    useAsTitle: 'name',
    hidden: true,
  },
  access: {
    read: isAdmin,
    create: nobody,
    update: nobody,
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    // Plain text: the forms have already checked it, and a second rule could refuse the copy.
    { name: 'email', type: 'text', required: true },
    { name: 'phone', type: 'text' },
    // Which form it came from.
    { name: 'form', type: 'text' },
    // The other answers, one "Question: answer" per line.
    { name: 'details', type: 'textarea' },
    { name: 'message', type: 'textarea' },
    // Whether the email to the studio was accepted for sending.
    { name: 'emailed', type: 'checkbox', defaultValue: false },
  ],
}
