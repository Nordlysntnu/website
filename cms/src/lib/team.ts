import { APIError, type PayloadRequest } from 'payload'
import { ALL_MEMBERS } from '../../../src/features/team/teamData.mjs'

// Team photos are stored as uploaded; the website gets web versions made when it is published (#174).
export const TEAM_PHOTO_DIR = 'team-photos'
export const TEAM_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const relationID = (value: unknown) => typeof value === 'object' && value && 'id' in value ? (value as { id: number }).id : value as number

/** IDs of photos that a member (also a draft) points to. */
export async function usedTeamPhotoIDs(req: PayloadRequest) {
  const members = await req.payload.find({ collection: 'team-members', depth: 0, pagination: false, overrideAccess: true, req })
  return [...new Set(members.docs.map(member => relationID(member.photo)).filter(Boolean))] as number[]
}

/** IDs of members that a project lists. */
export async function usedTeamMemberIDs(req: PayloadRequest) {
  const projects = await req.payload.find({ collection: 'team-projects', depth: 0, pagination: false, overrideAccess: true, req })
  return [...new Set(projects.docs.flatMap(project => (project.members ?? []).map(row => relationID(row.member))).filter(Boolean))] as number[]
}

type ProjectData = { groups?: { name?: string | null }[] | null; members?: { member?: unknown; groups?: string[] | null }[] | null }

/** Checks a project before it is saved, with messages an administrator can act on. Returns the problem or null. */
export function teamProjectProblem(data: ProjectData) {
  const groups = (data.groups ?? []).map(group => (group?.name ?? '').trim())
  if (groups.some(group => !group)) return 'Every group needs a name.'
  if (new Set(groups.map(group => group.toLowerCase())).size !== groups.length) return 'Two groups have the same name.'
  if (groups.some(group => group === ALL_MEMBERS || group === 'All active members')) return `"${ALL_MEMBERS}" is added by the website; leave it out of the groups.`
  const seen = new Set<unknown>()
  for (const [index, row] of (data.members ?? []).entries()) {
    const member = relationID(row.member)
    if (member == null) continue
    if (seen.has(member)) return `Member ${index + 1} in the list is already in this project. A person is listed once per year, with all their groups.`
    seen.add(member)
    const unknown = (row.groups ?? []).find(group => !groups.includes(group.trim()))
    if (unknown) return `Member ${index + 1} in the list is in the group "${unknown}", which is not one of this project's groups: ${groups.join(', ') || 'none yet'}.`
    if (!(row.groups ?? []).length) return `Member ${index + 1} in the list has no group.`
  }
  return null
}

export function checkTeamProject(data: ProjectData) {
  const problem = teamProjectProblem(data)
  if (problem) throw new APIError(problem, 400, undefined, true)
}
