import PageHead from '@features/seo/PageHead';
import Layout from '@shared/components/Layout';
import PageHeader from '@shared/components/PageHeader';
import Content from "@shared/components/Content";
import Sponsors from "@features/partners/Sponsors"
import { partnerSections } from '@features/partners/partners.mjs';
import { readWebsitePartners } from '@features/partners/snapshot-partners.mjs';
import { partnerList } from '@features/partners/partner-list.mjs';
import Link from 'next/link';
import styles from '@features/partners/styles/partners.module.css';
import CSEM from '@features/partners/sponsor-logos/CSEM.svg';
import Aiko from '@features/partners/sponsor-logos/Aiko.png';
import SKF from '@features/partners/sponsor-logos/SKF.svg';
import Batemo from '@features/partners/sponsor-logos/Batemo.svg';
import Trainor from '@features/partners/sponsor-logos/Trainor.png';
import IMS from '@features/partners/sponsor-logos/IMS.png';
import EDR from '@features/partners/sponsor-logos/EDR.png';
import Altium from '@features/partners/sponsor-logos/Altium.png';
import CLEVR from '@features/partners/sponsor-logos/CLEVR.svg';

// Logos for the built-in list, which the page shows until the CMS publishes partners (#175).
const logos = {
  'CSEM.svg': CSEM, 'Aiko.png': Aiko, 'SKF.svg': SKF, 'Batemo.svg': Batemo, 'Trainor.png': Trainor, 'IMS.png': IMS,
  'EDR.png': EDR, 'Altium.png': Altium, 'CLEVR.svg': CLEVR,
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
      <PageHead path="/partners" />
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
