import type { Access, CollectionConfig } from 'payload'
import { isAdministrator } from '../access'
import { usedTeamMemberIDs } from '../lib/team'
import { afterPostChange, afterPostDelete } from '../publishing/queue'
import { teamEmail, teamLink, teamPhone } from '../../../src/features/team/team-cms.mjs'

const administrators: Access = ({ req }) => isAdministrator(req.user)
const check = (test: (value: string) => unknown, message: string) => (value: string | null | undefined) => !value?.trim() || test(value) ? true : message

/**
 * People on the website's team page (#174). One profile per person, kept when they return another year; which
 * years, groups and roles they have is set under Team projects. Administrators only for now.
 */
export const TeamMembers: CollectionConfig = {
  slug: 'team-members',
  labels: { singular: 'Team member', plural: 'Team members' },
  admin: {
    useAsTitle: 'name', group: 'Team',
    defaultColumns: ['name', 'photo', 'email', '_status', 'updatedAt'],
    listSearchableFields: ['name', 'email'],
    description: 'One profile per person, also when they return another year. Roles and groups are set per year under Team projects. Save a draft while you work; the website changes when you publish.',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
  },
  defaultSort: 'name',
  access: {
    read: administrators, create: administrators, update: administrators, readVersions: administrators,
    // A member that a project lists stays, so a published project never points to nobody.
    delete: async ({ req }) => isAdministrator(req.user) ? { id: { not_in: await usedTeamMemberIDs(req) } } : false,
  },
  versions: { drafts: true, maxPerDoc: 20 },
  hooks: { afterChange: [afterPostChange], afterDelete: [afterPostDelete] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'photo', type: 'upload', relationTo: 'team-photos',
      admin: { description: 'A portrait, ideally 4:5. Without one the website shows "Photo coming soon".' } },
    { type: 'row', fields: [
      { name: 'email', type: 'text', validate: check(teamEmail, 'Write a full email address.') },
      { name: 'phone', type: 'text', validate: check(teamPhone, 'Write the number with digits only, for example +4712345678.'),
        admin: { description: 'Can be hidden per year under Team projects.' } },
    ] },
    { name: 'linkedin', type: 'text', label: 'LinkedIn', validate: check(teamLink, 'Write the address of the LinkedIn profile.'),
      admin: { description: 'For example https://www.linkedin.com/in/name' } },
    { type: 'row', fields: [
      { name: 'photoCredit', type: 'text', admin: { description: 'Only when the photo needs a credit, for example NTNU.' } },
      { name: 'photoSource', type: 'text', validate: check(teamLink, 'Write the full address of the page the photo is from.'),
        admin: { description: 'The credit links here.', condition: (_, sibling) => Boolean(sibling?.photoCredit) } },
    ] },
  ],
}
