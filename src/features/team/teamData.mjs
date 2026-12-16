export const ALL_MEMBERS = 'All members';

const membershipMarkers = new Set(['All active members']);
const groupAliases = new Map([
  ['aero- and composites', 'aero & composites'],
  ['chassis', 'aero & composites'],
  // Renamed to plural in Nov 2026; keep old links working.
  ['technical advisor', 'technical advisors'],
]);

function normalizeGroupName(name) {
  const normalized = name.trim().toLowerCase();
  return groupAliases.get(normalized) ?? normalized;
}

export function buildProjects(profiles, definitions) {
  const profilesById = new Map();
  for (const profile of profiles) {
    if (!Number.isSafeInteger(profile.id) || profile.id <= 0 || profilesById.has(profile.id)) {
      throw new Error(`Member IDs must be unique positive integers: ${profile.id}`);
    }
    profilesById.set(profile.id, profile);
  }

  if (definitions.length === 0) {
    throw new Error('At least one team project is required');
  }

  const years = new Set();
  return definitions.map(definition => {
    if (!Number.isSafeInteger(definition.year) || years.has(definition.year)) {
      throw new Error(`Project years must be unique integers: ${definition.year}`);
    }
    years.add(definition.year);

    const groups = new Set(definition.groups);
    if (groups.size !== definition.groups.length || definition.groups.some(group =>
      typeof group !== 'string' || !group.trim() || group === ALL_MEMBERS || membershipMarkers.has(group)
    )) {
      throw new Error(`Invalid group list for Project ${definition.year}`);
    }

    const memberIds = new Set();
    const members = definition.members.map(membership => {
      const profile = profilesById.get(membership.id);
      if (!profile) {
        throw new Error(`Unknown member ${membership.id} in Project ${definition.year}`);
      }
      if (memberIds.has(membership.id)) {
        throw new Error(`Duplicate member ${membership.id} in Project ${definition.year}`);
      }
      memberIds.add(membership.id);

      if (!Array.isArray(membership.group) || membership.group.some(group =>
        !groups.has(group) && !membershipMarkers.has(group)
      )) {
        throw new Error(`Unknown group for member ${membership.id} in Project ${definition.year}`);
      }

      return { ...profile, ...membership };
    });

    return { ...definition, members };
  }).sort((a, b) => b.year - a.year);
}

export function getProjectGroups(project) {
  return [ALL_MEMBERS, ...project.groups];
}

// Groups that are not student groups (#256). "All members" leaves out Alumni (former members) and shows
// Technical advisors and Alumni Board last. The intro on the team page names none of them.
const LAST_IN_ALL_MEMBERS = new Set(['technical advisors', 'alumni board']);
const NOT_IN_ALL_MEMBERS = new Set(['alumni']);
const NOT_STUDENT_GROUPS = new Set([...LAST_IN_ALL_MEMBERS, ...NOT_IN_ALL_MEMBERS, 'member representatives']);

/** The groups under "All members", in menu order, with Technical advisors and Alumni Board last. */
export function getAllMembersGroups(project) {
  const shown = project.groups.filter(group => !NOT_IN_ALL_MEMBERS.has(normalizeGroupName(group)));
  const last = group => LAST_IN_ALL_MEMBERS.has(normalizeGroupName(group));
  return [...shown.filter(group => !last(group)), ...shown.filter(last)];
}

/** The student groups of a project, for the intro on the team page. */
export function getStudentGroups(project) {
  return project.groups.filter(group => !NOT_STUDENT_GROUPS.has(normalizeGroupName(group)));
}

export function selectProject(projects, yearQuery, groupQuery) {
  const year = typeof yearQuery === 'string' || typeof yearQuery === 'number'
    ? Number(yearQuery)
    : NaN;
  const requestedProject = projects.find(project => project.year === year);
  if (requestedProject) return requestedProject;

  // Existing links without a year still open a project that contains the group.
  if (yearQuery === undefined && typeof groupQuery === 'string') {
    const group = normalizeGroupName(groupQuery);
    const matchingProject = projects.find(project =>
      project.groups.some(name => normalizeGroupName(name) === group)
    );
    if (matchingProject) return matchingProject;
  }

  return projects[0];
}

export function selectGroup(project, groupQuery) {
  if (typeof groupQuery !== 'string') return ALL_MEMBERS;
  const group = normalizeGroupName(groupQuery);
  return getProjectGroups(project).find(name => normalizeGroupName(name) === group) ?? ALL_MEMBERS;
}

export function getGroupMembers(project, group) {
  const hasPhoto = member => Boolean(member.image)
    && !/(photo-coming-soon|missing[-_ ]?picture|placeholder)/i.test(member.image);

  return project.members
    .filter(member => member.group.includes(group))
    .sort((first, second) => Number(!hasPhoto(first)) - Number(!hasPhoto(second)));
}
