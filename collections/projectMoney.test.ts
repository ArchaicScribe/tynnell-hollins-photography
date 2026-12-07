import { describe, it, expect } from 'vitest'
import { afterReadTraverseFields, beforeValidateTraverseFields } from 'payload'
import { Projects } from './Projects'

// These run Payload's own handling of who may read and change each field, on a made-up project.
const project = () => ({
  id: 1,
  title: 'Rivera Wedding',
  status: 'booked',
  clientName: 'Sam Rivera',
  clientEmail: 'sam@example.com',
  payments: [{ id: 'p1', label: 'Deposit', amount: 500, status: 'paid' }],
  documents: [{ id: 'd1', title: 'Invoice 1', documentType: 'invoice', status: 'sent', amount: 2000 }],
})

const shared = (role: 'admin' | 'editor') => ({
  collection: Projects,
  context: {},
  fields: Projects.fields,
  global: null,
  overrideAccess: false,
  parentIndexPath: '',
  parentIsLocalized: false,
  parentPath: '',
  parentSchemaPath: '',
  req: { user: { id: 2, role }, context: {}, payload: { config: {} } },
})

async function readAs(role: 'admin' | 'editor') {
  const doc = project()
  const fieldPromises: Promise<void>[] = []
  afterReadTraverseFields({
    ...shared(role),
    currentDepth: 1,
    depth: 0,
    doc,
    siblingDoc: doc,
    fieldDepth: 0,
    fieldPromises,
    populationPromises: [],
    flattenLocales: true,
  } as never)
  while (fieldPromises.length) await Promise.all(fieldPromises.splice(0))
  return doc as Partial<ReturnType<typeof project>>
}

async function saveAsEditor(data: Record<string, unknown>) {
  const stored = project()
  await beforeValidateTraverseFields({
    ...shared('editor'),
    id: 1,
    operation: 'update',
    data,
    siblingData: data,
    doc: stored,
    docForHooks: stored,
    siblingDoc: stored,
  } as never)
  return data as ReturnType<typeof project>
}

describe('client money on a project', () => {
  it('is shown to an admin and not to an editor, payments and invoice totals alike', async () => {
    const forAdmin = await readAs('admin')
    const forEditor = await readAs('editor')

    expect(forAdmin.payments).toEqual(project().payments)
    expect(forAdmin.documents?.[0].amount).toBe(2000)

    expect(forEditor.payments).toEqual([])
    expect(forEditor.documents?.[0].amount).toBeUndefined()
    expect(forEditor.documents?.[0].title).toBe('Invoice 1')
  })

  it('stays as it was when an editor saves the project, whatever the save says about it', async () => {
    const saved = await saveAsEditor({
      status: 'delivered',
      payments: [],
      documents: [{ id: 'd1', title: 'Invoice 1', documentType: 'invoice', status: 'signed', amount: 1 }],
    })

    expect(saved.payments).toEqual(project().payments)
    expect(saved.documents[0]).toMatchObject({ status: 'signed', amount: 2000 })
    expect(saved.status).toBe('delivered')
  })
})
