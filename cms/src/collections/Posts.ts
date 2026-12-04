import { afterPostChange, afterPostDelete } from '../publishing/queue'
import { APIError, type CollectionConfig } from 'payload'
import { isEditor, editorsOnly, editorField, editDraftsOrPublish, publishedOrEditor, publishersOnly, publishField } from '../access'
import { departments } from '../lib/blog'
import { applyReviewWorkflow } from '../lib/review-workflow'
import { applySchedule } from '../lib/schedule'

const internalReceipt = { read: editorField, create: () => false, update: () => false }

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Blog post', plural: 'Blog posts' },
  admin: {
    useAsTitle: 'title',
    group: 'Content',
    defaultColumns: ['title', 'department', 'review', '_status', 'publishAt', 'updatedAt'],
    description: 'Write, preview and send for review. Publishers can leave feedback or publish the approved article.',
    components: { beforeList: ['/components/WorkflowLinks#WorkflowLinks'] },
    preview: (data) => `/preview/${data.id ?? 'new'}`,
    livePreview: {
      url: ({ data }) => `/preview/${data.id ?? 'new'}`,
      breakpoints: [
        { label: 'Mobile', name: 'mobile', width: 390, height: 844 },
        { label: 'Desktop', name: 'desktop', width: 1280, height: 900 },
      ],
    },
  },
  access: {
    create: ({ req, data }) => isEditor(req) && (req.user?.role !== 'marketing' || data?._status !== 'published'),
    read: publishedOrEditor,
    update: editDraftsOrPublish,
    delete: publishersOnly,
    readVersions: ({ req }) => req.user?.role === 'marketing' ? { 'version.ownerId': { equals: req.user.id } } : publishersOnly({ req }),
  },
  versions: { drafts: { autosave: { interval: 1500 } }, maxPerDoc: 30 },
  hooks: {
    afterChange: [afterPostChange], afterDelete: [afterPostDelete],
    beforeOperation: [({ args, operation, req }) => {
      if (req.user?.role === 'marketing' && operation === 'restoreVersion') {
        throw new APIError('Ask a leader to restore a previous version.', 403)
      }
      if (req.user?.role === 'marketing' && (operation === 'create' || operation === 'update')) {
        if (args.data?._status === 'published') {
          throw new APIError('Only a leader can publish a blog post.', 403)
        }
        // Protect the published copy even if a client forgets ?draft=true.
        args.draft = true
        args.data = { ...args.data, _status: 'draft' }
      }
      if (operation === 'create' || operation === 'update') req.context.websiteDraftSave = Boolean(args.draft) && args.data?._status !== 'published'
      return args
    }],
    beforeChange: [({ data, req }) => {
      if (req.user?.role === 'marketing') data._status = 'draft'
      return data
    }, applyReviewWorkflow, applySchedule],
  },
  fields: [
    { name:'legacyKey', type:'text', unique:true, access:{ create:()=>false, update:()=>false }, admin:{hidden:true} },
    {
      name: 'title', type: 'text', required: true,
      label: 'Article title',
      admin: { description: 'The headline shown on the blog card and article page.' },
    },
    { name: 'summary', type: 'textarea', label: 'Short introduction', maxLength: 320,
      admin: { description: 'A short introduction for the blog card and the top of the article. Optional.' } },
    { name: 'coverImage', type: 'upload', relationTo: 'media', label: 'Cover photo',
      admin: { description: 'Shown above the article and on its blog card. If empty, the first gallery or body photo is used. Blog cards crop the photo: open it (pencil icon) and drag the focal point onto what must stay visible. The website gets a lighter copy of every photo, so upload the best original you have.' } },
    { name: 'content', type: 'richText', required: true, label: 'Article body',
      admin: { description: 'Write the article here. Use the toolbar for headings and links. To add a photo, paste it, drop it into the text or use + → Upload. Point at a photo to choose its size and position (small left/right photos have text around them), write the caption under it, and drag the handle on the left to move it.' } },
    // A list of photos, not an array of rows, so writers can drop many photos at once (#181).
    {
      name: 'gallery', type: 'upload', relationTo: 'media', hasMany: true, maxRows: 12, label: 'Photos',
      admin: { description: 'Optional photo gallery at the end of the article, up to 12 photos. Drop or choose several photos at once, and drag them to change their order.' },
    },
    { name: 'authorName', type: 'text', label: 'Author', maxLength: 100,
      admin: { position: 'sidebar', description: 'Public byline. Leave blank if the post is from the whole team.' } },
    { name: 'department', type: 'select', label: 'Group', defaultValue: 'Team',
      options: departments.map((value) => ({ label: value, value })), admin: { position: 'sidebar' } },
    {
      name: 'publishedAt', type: 'date', required: true, label: 'Post date',
      defaultValue: () => new Date().toISOString(),
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly' }, description: 'Only the month and year appear on the blog.' },
    },
    {
      name: 'imageFit', type: 'select', defaultValue: 'contain', required: true,
      options: [{ label: 'Show the whole photo', value: 'contain' }, { label: 'Fill the frame (crop)', value: 'cover' }],
      admin: { hidden: true },
    },
    { name: 'articleChecklist', type: 'ui', admin: { position: 'sidebar', components: { Field: '/components/ArticleChecklist#ArticleChecklist' } } },
    // Shown once the article is published: its public link, a LinkedIn text and LinkedIn's share window.
    { name: 'shareArticle', type: 'ui', admin: { position: 'sidebar', components: { Field: {
      path: '/components/ShareArticle#ShareArticle', clientProps: { websiteURL: process.env.NORDLYS_WEBSITE_URL || 'https://www.nordlysntnu.no' } } } } },
    {
      name: 'review', type: 'select', defaultValue: 'writing', required: true,
      label: 'Review',
      options: [{ label: 'In progress', value: 'writing' }, { label: 'Ready for review', value: 'ready' }, { label: 'Changes requested', value: 'changes' }],
      access: { read: editorField },
      admin: { position: 'sidebar', components: { Field: '/components/ReviewAction#ReviewAction', Cell: '/components/ReviewCell#ReviewCell' } },
    },
    // Scheduled publishing (#96): the website publisher service publishes the latest draft at this time.
    { name: 'publishAt', type: 'date', label: 'Publish at', index: true,
      access: { read: editorField, create: publishField, update: publishField },
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime', timeIntervals: 15, displayFormat: 'd MMM yyyy, HH:mm' },
        description: 'Publishers: pick a time and use Save draft. The article is published then, as it is at that moment. Clear the time and save to cancel. If a writer changes the draft, the time is removed and you are told.' } },
    { name: 'scheduledBy', type: 'number', access: internalReceipt, admin: { hidden: true } },
    { name: 'scheduledByName', type: 'text', access: internalReceipt, admin: { hidden: true } },
    { name: 'reviewNote', type: 'textarea', maxLength: 2000, access: { read: editorField, create: publishField, update: publishField }, admin: { hidden: true } },
    { name: 'ownerId', type: 'number', access: internalReceipt, admin: { hidden: true } },
    { name: 'ownerName', type: 'text', access: internalReceipt, admin: { hidden: true } },
    { name: 'reviewerId', type: 'number', access: { read: editorField }, admin: { hidden: true } },
    { name: 'reviewerName', type: 'text', access: internalReceipt, admin: { hidden: true } },
    { name: 'activity', type: 'json', access: internalReceipt, admin: { hidden: true } },
    { name: 'submittedAt', type: 'date', access: internalReceipt, admin: { hidden: true } },
    { name: 'submittedBy', type: 'text', access: internalReceipt, admin: { hidden: true } },
    { name: 'reviewedAt', type: 'date', access: internalReceipt, admin: { hidden: true } },
    { name: 'reviewedBy', type: 'text', access: internalReceipt, admin: { hidden: true } },
    { name: 'lastEditedBy', type: 'text', access: internalReceipt, admin: { hidden: true } },
    {
      name: '_status', type: 'select', label: 'Status', defaultValue: 'draft',
      options: [{ label: 'Draft', value: 'draft' }, { label: 'Published', value: 'published' }],
      access: { create: publishField, update: publishField },
      admin: { hidden: true },
    },
  ],
}
