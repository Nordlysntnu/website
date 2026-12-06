import React, { useState, useEffect } from 'react';
import TeamGroup from './TeamGroup';
import { projects as builtInProjects } from './data/projects';
import {
  ALL_MEMBERS,
  getGroupMembers,
  getProjectGroups,
  selectGroup,
  selectProject,
} from './teamData.mjs';
import styles from './styles/TeamOverview.module.css';
import SubPart1 from '@shared/components/SubPart1';
import { useRouter } from 'next/router';

const groupDescriptions = {
  'Board': (
    <p>
      <b>The Board</b> of Nordlys is the deciding and guiding force of our organization, consisting of group leaders and exceptional students. Every major decision goes either thru, or is made by the board, which makes its members exposed to great responsibility. With this responsibility also comes power, which the board members are expected to handle with care and respect. The board is the very pilar of which the other groups stand, and what nurtures their ability to grow and preform.
    </p>
  ),
  'Electrical': (
    <p>
      <b>The Electrical group</b> is responsible for every electrical component of the car. They design, implement, and monitor complex electrical systems to ensure optimal energy efficiency and reliability. As a top two group size-wise within Nordlys, the electrical group is a major part of the organization. Preforming electrical components is vital in a good solar car, which causes the members focus in details to be unprecedented. The electrical group is fundamentally important in our chase to become world-leading in our field.
    </p>
  ),
  'Mechanical': (
    <p>
      <b>The Mechanical group</b> is responsible for every non-electrical, physical component in the car. From suspension to roll cage, the mechanical group does it all. The significant drive to make the cars lighter and sturdier than ever before, pushes the mechanical group to the edge as they balance reliability, sturdiness, weight and performance. As a top two group size-wise within Nordlys, the mechanical group is undeniably vital in the ultimate performance of our car.
    </p>
  ),
  'Software': (
    <p>
      <b>The Software group</b> is responsible for analyzing data and developing race plant to maximise the car’s performance during competition. The group uses insight in weather patterns, energy consumption, and road conditions to create plans for the most efficient way to complete a competition. The Software group is also responsible for Nordlys’ servers and website.
    </p>
  ),
  'Marketing': (
    <p>
      <b>The Marketing group</b> shapes the public image of Nordlys, aiming to build awareness and excitement in our team’s mission. Through social media, stands, financial connections and web solutions the brand group works towards gaining sponsorships, recruiting talent and improving the overall brand of Nordlys. As in-house talent and sponsorships are vital for our organization’s survival, the brand makes up an important supporting pilar in our organization.
    </p>
  ),
  'Logistics': (
    <p>
      <b>The Logistics group</b> is responsible for all transportation and logistics related to the competition in a cost-effective manner. This includes everything from transportation planning, customs clearance, documentation, equipment handling, supply chain logistics, and compliance with various regulations that must be followed. The team also ensures that every piece of equipment, from the solar car itself to the smallest tools, arrives on time and in perfect condition. They manage both international and domestic logistics, coordinating with shipping companies, airlines, and local service providers to streamline the process. The group is essential in allowing the rest of the team to focus solely on the competition without having to worry about the practicalities of transport and logistics. Their work guarantees that all resources are in the right place at the right time, enabling the team to perform at their best.
    </p>
  ),
  //'Technical advisors': <p></p>,
  /*'Alumni': (
    <p>
      <b>The Alumni</b> consists of former Nordlys members. We are proud to present our former members who all contributed to shaping Nordlys into the organization it is today.
    </p>
  )*/
  //'All active members': <p> </p>
};

// projects: the team from the CMS snapshot when the page has it (#174), otherwise the JSON files in data/.
const TeamOverview = ({ projects = builtInProjects }) => {
  const router = useRouter();
  const project = selectProject(projects, router.query.year, router.query.group);
  const selectedGroup = selectGroup(project, router.query.group);
  const teamGroups = getProjectGroups(project);
  const currentYearIndex = projects.findIndex(item => item.year === project.year);

  const [isMobile, setIsMobile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const updateSelection = (nextProject, nextGroup) => {
    router.push({
      pathname: router.pathname,
      query: {
        ...router.query,
        year: String(nextProject.year),
        group: nextGroup.toLowerCase(),
      },
    }, undefined, { shallow: true, scroll: false });
    setMenuOpen(false);
  };

  const handleGroupChange = group => updateSelection(project, group);
  const changeYear = offset => {
    const nextProject = projects[currentYearIndex + offset];
    if (nextProject) {
      updateSelection(nextProject, selectGroup(nextProject, selectedGroup));
    }
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 1225);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const groupsToShow = project.groups.filter(
    group => !['Alumni', 'Technical advisors'].includes(group)
  );

  return (
    <div className={styles.container}>
      <nav className={styles.navbar}>
        {isMobile && (
          <div
            className={styles.mobileToggle}
            role="button"
            tabIndex={0}
            aria-label="Choose team group"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(open => !open)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setMenuOpen(open => !open);
              }
            }}
          >
            <span>
              {selectedGroup}
              <span
                className={styles.arrow}
                style={{ transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
              >
                ▼
              </span>
            </span>
          </div>
        )}
        {(!isMobile || menuOpen) && (
          <ul className={isMobile ? styles.mobileNav : styles.navList}>
            {teamGroups.map(group => (
              <li
                key={group}
                onClick={() => handleGroupChange(group)}
                className={selectedGroup === group ? styles.active : ''}
              >
                {group}
              </li>
            ))}
          </ul>
        )}
      </nav>

      <div className={styles.headerSection}>
        {selectedGroup !== ALL_MEMBERS && (
          <h2 className={styles.groupTitle}>{selectedGroup}</h2>
        )}

        <div className={styles.yearNav}>
          <button
            className={styles.prevButton}
            onClick={() => changeYear(1)}
            disabled={currentYearIndex === projects.length - 1}
            aria-label="Previous project year"
          >
            ◀
          </button>
          <h3 className={styles.yearTitle}>{project.name}</h3>
          <button
            className={styles.nextButton}
            onClick={() => changeYear(-1)}
            disabled={currentYearIndex === 0}
            aria-label="Next project year"
          >
            ▶
          </button>
        </div>

        {project.members.length === 0 ? (
          <p className={styles.emptyState}>Team overview coming soon.</p>
        ) : selectedGroup === ALL_MEMBERS ? (
          <div>
            {groupsToShow.map(group => {
              const groupMembers = getGroupMembers(project, group);
              if (groupMembers.length === 0) return null;
              return (
                <div key={group}>
                  <h3 className={styles.groupTitle}>{group}</h3>
                  <TeamGroup members={groupMembers} />
                </div>
              );
            })}
          </div>
        ) : (
          <TeamGroup members={getGroupMembers(project, selectedGroup)} />
        )}
      </div>

      {groupDescriptions[selectedGroup] && (
        <SubPart1
          dark={true}
          image={`/images/compressed/${selectedGroup}team.jpg`}
          title={selectedGroup}
          text={groupDescriptions[selectedGroup]}
          link=""
          linkText=""
        />
      )}
    </div>
  );
};

export default TeamOverview;
