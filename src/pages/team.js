import PageHead from '@features/seo/PageHead';
import Layout from '@shared/components/Layout';
import PageHeader from '@shared/components/PageHeader';
import Content from "@shared/components/Content";
import Link from 'next/link';
import ImageFrontBig from '../../public/members/group-photos/compressed/P2026_Group_fun.jpg';
import ImageBackBig from '../../public/members/group-photos/compressed/P2026_Group.jpg';
import ImageFrontSmall from '../../public/members/group-photos/compressed/P2026_Group_fun.jpg';
import ImageBackSmall from '../../public/members/group-photos/compressed/P2026_Group.jpg';
import styles from '@shared/styles/SubPart1.module.css';
import { useState, useEffect, useMemo } from 'react';
import TeamOverview from "@features/team/TeamOverview";
import { projects as builtInProjects } from "@features/team/data/projects";
import { buildProjects } from "@features/team/teamData.mjs";
import { readWebsiteTeam } from "@features/team/snapshot-team.mjs";

import DoubleImage from "@features/team/DoubleImage";

export async function getStaticProps() {
    // The published team from the CMS snapshot, or null for the JSON files in data/ (#174).
    return { props: { cmsTeam: await readWebsiteTeam() } };
}

export default function Team({ cmsTeam = null }) {
    const projects = useMemo(() => cmsTeam ? buildProjects(cmsTeam.profiles, cmsTeam.projects) : builtInProjects, [cmsTeam]);
    const activeGroups = projects[0].groups.filter(group => !["Technical advisors", "Alumni"].includes(group));
    const groupList = new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(activeGroups);
    const [size, setSize] = useState('big');
    const [imageFront, setImageFront] = useState(ImageFrontBig.src);
    const [imageBack, setImageBack] = useState(ImageBackBig.src);

    useEffect(() => {
        function handleResize() {
            if (window.innerWidth <= 600 && size === 'big') {
                setSize('small');
                setImageFront(ImageFrontSmall.src);
                setImageBack(ImageBackSmall.src);
            } else if (window.innerWidth > 600 && size === 'small') {
                setSize('big');
                setImageFront(ImageFrontBig.src);
                setImageBack(ImageBackBig.src);
            }
        }
        window.addEventListener('resize', handleResize)
        handleResize()
    })
    return (
        <>
        <PageHead path="/team" />
        <Layout current="Team">
            <></>
            <PageHeader title="Team" />
            <Content dark={true}>
                In September 2023, Norway’s first full solar racing team was formed. Nordlys brings together students across {groupList}. Our technical advisors support the team with experience from research, engineering and solar racing.
                <br />
                <br />
                Do you want to become part of the team?
                <br />
                <br />
                <Link href="/join" className={styles.link}>Apply here</Link>
            </Content>
            <TeamOverview projects={projects} />
            <Content dark={false}>
                <DoubleImage imageFront={imageFront} imageBack={imageBack} />
            </Content>
        </Layout>
        </>
    )
}