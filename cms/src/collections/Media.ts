import { requestPublication } from '../publishing/queue'
import { publicationConfig } from '../publishing/config'
import path from 'node:path'
import type { Access, CollectionConfig, PayloadRequest, Where } from 'payload'
import { editorField, editorsOnly, isEditor, isPublisher } from '../access'
import { postPhotoIDs } from '../lib/blog'
import { descriptionCheckHook, sizeHook, uploadedByHook, usedInHook } from '../lib/photo-details'
import { cmsRuntime } from '../lib/runtime'

async function publishedPhotoIDs(req: PayloadRequest) {
  const posts = await req.payload.find({ collection: 'posts', where: { _status: { equals: 'published' } },
    draft: false, depth: 0, pagination: false, overrideAccess: true, req })
  return [...new Set(posts.docs.flatMap(postPhotoIDs))]
}
const visibleMedia: Access = async ({ req }) => {
  if (isPublisher(req.user)) return true
  const ids = await publishedPhotoIDs(req)
  const publicPhotos: Where = { id: { in: ids } }
  return isEditor(req) ? { or: [publicPhotos, { ownerId: { equals: req.user!.id } }] } : publicPhotos
}
const editableMedia: Access = async ({ req }) => {
  if (isPublisher(req.user)) return true
  if (!isEditor(req)) return false
  const ids = await publishedPhotoIDs(req)
  const where: Where = { and: [{ ownerId: { equals: req.user!.id } }, { id: { not_in: ids } }] }
  return where
}
const deletableMedia: Access = async ({ req }) => {
  if (!isPublisher(req.user)) return false
  const ids = await publishedPhotoIDs(req)
  return { id: { not_in: ids } }
}
// Worked out when a member reads the photo (see lib/photo-details); never stored or written.
const computed = { read: editorField, create: () => false, update: () => false }

export const Media: CollectionConfig = {
  slug: 'media', labels: { singular: 'Photo', plural: 'Photos' },
  admin: {
    useAsTitle: 'alt', group: 'Content',
    // The file name column shows a preview, here and when choosing an existing photo for an article (#173).
    defaultColumns: ['filename', 'alt', 'size', 'usedIn', 'updatedAt'],
    components: { beforeList: ['/components/PhotoListNote#PhotoListNote'] },
  },
  access: { create: editorsOnly, read: visibleMedia, update: editableMedia, delete: deletableMedia },
  hooks: { afterChange: [async ({doc,req}) => {
    if (publicationConfig().enabled && !req.context.skipWebsitePublication && (await publishedPhotoIDs(req)).includes(doc.id)) {
      try { await requestPublication(req.payload,req) } catch(error) {req.payload.logger.error({err:error,msg:'Photo publication will be reconciled by the worker.'})}
    }
    return doc
  }], beforeChange: [({ data, operation, originalDoc, req }) => {
    if (operation === 'update' && !req.context.legacyImport) data.legacySource = null
    data.ownerId = operation === 'create' ? req.user?.id ?? null : originalDoc?.ownerId ?? null
    return data
  }] },
  upload: {
    staticDir: path.join(cmsRuntime().dataDir, 'uploads'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    imageSizes: [{ name: 'thumbnail', width: 640, height: 480, fit: 'inside', withoutEnlargement: true }],
    adminThumbnail: 'thumbnail',
  },
  fields: [
    { name:'legacySource', type:'text', unique:true, access:{read:()=>false,create:()=>false,update:()=>false}, admin:{hidden:true} },
    { name: 'alt', type: 'text', required: true, label: 'Description',
      admin: { description: 'What is in the photo, in one short sentence, for people using a screen reader. For example: "Three team members lift the solar panel onto the car". Avoid general text like "Nordlys team photo".',
        components: { Cell: '/components/PhotoCells#PhotoDescriptionCell' } } },
    { name: 'descriptionCheck', type: 'text', virtual: true, label: 'Description check', access: computed, hooks: { afterRead: [descriptionCheckHook] },
      admin: { readOnly: true, disableListColumn: true, disableListFilter: true, condition: (data) => Boolean(data?.descriptionCheck),
        description: 'Write what is in this photo in the Description field and save. The check updates after saving.' } },
    { name: 'ownerId', type: 'number', access: { read: ({ req }) => isEditor(req), create: () => false, update: () => false },
      admin: { hidden: true, disableListColumn: true, disableListFilter: true } },
    { name: 'uploadedBy', type: 'text', virtual: true, label: 'Uploaded by', access: computed, hooks: { afterRead: [uploadedByHook] },
      admin: { readOnly: true, position: 'sidebar', disableListFilter: true } },
    { name: 'usedIn', type: 'text', virtual: true, label: 'Used in', access: computed, hooks: { afterRead: [usedInHook] },
      admin: { readOnly: true, position: 'sidebar', disableListFilter: true, description: 'Published articles, and drafts you can open, that show this photo.' } },
    { name: 'size', type: 'text', virtual: true, label: 'Size', access: computed, hooks: { afterRead: [sizeHook] },
      admin: { hidden: true, disableListFilter: true } },
  ],
}
