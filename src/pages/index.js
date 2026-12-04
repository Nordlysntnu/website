import { blogs } from '@shared/data/blog';
import { websiteBlogProps } from '@features/cms/snapshot-posts.mjs';
import PageHead from '@features/seo/PageHead';
import { jsonLd, organizationData } from '@features/seo/structured-data.mjs';
import { ORGANIZATION } from '@features/ui/organization';
import Logo from '@assets/symbols-and-logos/Logo.png';
import Landing from '@shared/components/Landing';
import Layout from '@shared/components/Layout';
import GoalPane from '@features/home/GoalPane';
import HomeStory from '@features/home/HomeStory';
import BlogPreview from '@features/home/BlogPreview';
import Disciplines from '@features/home/Disciplines';
import styles from '@features/home/styles/Home.module.css';

export async function getStaticProps() {
    return { props: await websiteBlogProps(blogs) };
}

// Name, logo, address and social media accounts for search engines (#212).
const organization = jsonLd(organizationData(ORGANIZATION, { logo: Logo.src }));

export default function Home({ cmsPosts = null, cmsError = null }) {
    return (
        <div className={styles.home}>
            <PageHead path="/" structuredData={organization} />
            <a className={styles.skipLink} href="#home-content">Skip to content</a>
            <Layout current="Home">
                <Landing />
                <GoalPane />
                <HomeStory />
                <BlogPreview cmsPosts={cmsPosts} cmsError={cmsError} />
                <Disciplines dark={true} />
            </Layout>
        </div>
    );
}
