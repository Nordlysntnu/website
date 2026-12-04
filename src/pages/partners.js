import Head from 'next/head';
import Layout from '@shared/components/Layout';
import PageHeader from '@shared/components/PageHeader';
import Content from "@shared/components/Content";
import Sponsors from "@features/partners/Sponsors"
import { partnerSections } from '@features/partners/partners.mjs';
import { readWebsitePartners } from '@features/partners/snapshot-partners.mjs';
import { partnerList } from '@features/partners/partner-list.mjs';
import Trainor from '@features/partners/sponsor-logos/Trainor.png';
import Link from 'next/link';
import styles from '@features/partners/styles/partners.module.css';
import Holmefjord from '@features/partners/sponsor-logos/Holmefjord.png';
import IFE from '@features/partners/sponsor-logos/IFE.png';
import Aiko from '@features/partners/sponsor-logos/Aiko.png';
import Easycomposites from '@features/partners/sponsor-logos/Easycomposites.png';
import KongsbergMaritime from '@features/partners/sponsor-logos/KongsbergMaritime.png';
import CSEM from '@features/partners/sponsor-logos/CSEM.svg';
import SKF from '@features/partners/sponsor-logos/SKF.svg';
import NTNU from '@features/partners/sponsor-logos/NTNU.png';
import Altium from '@features/partners/sponsor-logos/Altium.png';
import Ansys from '@features/partners/sponsor-logos/Ansys.png';
import EDR from '@features/partners/sponsor-logos/EDR.png';
import CNC from '@features/partners/sponsor-logos/cncc.png';
import Melbye from '@features/partners/sponsor-logos/melbye.png';
import IMS from '@features/partners/sponsor-logos/IMS.png';
import Connexion from '@features/partners/sponsor-logos/3dconnexion.png';
import Tampnet from '@features/partners/sponsor-logos/Tampnet.png';
import AIL from '@features/partners/sponsor-logos/AIL.png';
import Newtracks from '@features/partners/sponsor-logos/newtracks.avif';
import Meracing from '@features/partners/sponsor-logos/meracing.jpg';
import Diab from '@features/partners/sponsor-logos/Diab_Group.webp';

// Logos for the built-in list, which the page shows until the CMS publishes partners (#175).
const logos = {
  'CSEM.svg': CSEM, 'Holmefjord.png': Holmefjord, 'KongsbergMaritime.png': KongsbergMaritime, '3dconnexion.png': Connexion,
  'Trainor.png': Trainor, 'melbye.png': Melbye, 'IMS.png': IMS, 'IFE.png': IFE, 'Aiko.png': Aiko, 'SKF.svg': SKF,
  'Tampnet.png': Tampnet, 'newtracks.avif': Newtracks, 'cncc.png': CNC, 'Easycomposites.png': Easycomposites, 'NTNU.png': NTNU,
  'Altium.png': Altium, 'Ansys.png': Ansys, 'EDR.png': EDR, 'meracing.jpg': Meracing, 'Diab_Group.webp': Diab, 'AIL.png': AIL,
}
const builtInPartners = partnerList.filter(partner => !partner.hidden)
  .map(({ name, tier, link, logo, description }, order) => ({ name, tier, order, link, description: description || '', logo: logos[logo].src }))

export async function getStaticProps() {
  // Published partners from the CMS snapshot, or null for the built-in list.
  return { props: { cmsPartners: await readWebsitePartners() } };
}

export default function About({ cmsPartners = null }) {
  const sections = partnerSections(cmsPartners ?? builtInPartners)
  return (
      <>
      <Head>
        <title>Nordlys</title>
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <Layout current="Partners">
        <></>
        <PageHeader title="Partners" />
            <Content dark={true}>
                As a volunteer student organization, we wouldn't be able to do anything without the great support from our sponsors. Either supporting us with components, expertise, services or money, we are very grateful for the trust and possibilities they give. Together we make history!
                <br />
                <br />
                Do you want to join us building Norway's first solar racing car? <Link href="/join" className={styles.link}>Contact us</Link>
            </Content>
            {sections.map(({ tier, title, partners }) => {
              const platinum = tier === 'platinum'
              return <Sponsors key={tier} sponsors={partners.map(partner => ({ ...partner, image: partner.logo }))} title={title} dark={!platinum} platinum={platinum} />
            })}
      </Layout>
    </>
  )
}
