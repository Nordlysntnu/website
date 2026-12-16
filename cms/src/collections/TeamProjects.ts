import type { Access, CollectionConfig } from 'payload'
import { isAdministrator } from '../access'
import { checkTeamProject } from '../lib/team'
import { afterPostChange, afterPostDelete } from '../publishing/queue'

const administrators: Access = ({ req }) => isAdministrator(req.user)

/**
 * One project year on the website's team page (#174): its groups in menu order and who is in which group with
 * which role. The newest year opens first. Administrators only for now.
 */
export const TeamProjects: CollectionConfig = {
  slug: 'team-projects',
  labels: { singular: 'Team project', plural: 'Team projects' },
  admin: {
    useAsTitle: 'name', group: 'Team',
    defaultColumns: ['name', 'year', '_status', 'updatedAt'],
    description: 'One per project year. The groups are the menu on the team page, in this order. Members are shown in list order within each group (leaders first); drag rows to change it. Save a draft while you work; the website changes when you publish.',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
  },
  defaultSort: '-year',
  access: { read: administrators, create: administrators, update: administrators, delete: administrators, readVersions: administrators },
  versions: { drafts: true, maxPerDoc: 20 },
  hooks: {
    // Drafts may be half done; the checks run when the year is published.
    beforeChange: [({ data }) => { if (data._status !== 'draft') checkTeamProject(data); return data }],
    afterChange: [afterPostChange], afterDelete: [afterPostDelete],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'year', type: 'number', required: true, unique: true, min: 2020, max: 2100,
        validate: (value: number | null | undefined) => Number.isInteger(value) ? true : 'Write the year, for example 2028.' },
      { name: 'name', type: 'text', required: true, admin: { description: 'Shown on the page, for example Project 2028.' } },
    ] },
    { name: 'groups', type: 'array', labels: { singular: 'Group', plural: 'Groups' },
      admin: { description: 'The menu on the team page, in this order. "All members" is added by the website and lists the groups in this order, with Technical advisors and Alumni Board last and Alumni left out. The intro on the page names the other groups, except Member representatives.', initCollapsed: true },
      fields: [{ name: 'name', type: 'text', required: true }] },
    { name: 'members', type: 'array', labels: { singular: 'Member', plural: 'Members' },
      admin: { description: 'Everyone in this project year, once each. Members without a photo are shown last in their group.',
        components: { RowLabel: '/components/TeamMemberRowLabel#TeamMemberRowLabel' } },
      fields: [
        { type: 'row', fields: [
          { name: 'member', type: 'relationship', relationTo: 'team-members', required: true },
          { name: 'title', type: 'text', admin: { description: 'For example Group Leader Software or Electrical Member.' } },
        ] },
        { name: 'groups', type: 'text', hasMany: true, required: true,
          admin: { description: 'Write the group names exactly as under Groups, for example Board and Business.' } },
        { name: 'hidePhone', type: 'checkbox', label: 'Hide phone number this year', defaultValue: false },
      ] },
  ],
}
