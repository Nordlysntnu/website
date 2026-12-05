import Link from 'next/link';
import PageHead from '@features/seo/PageHead';
import Content from '@shared/components/Content';
import Layout from '@shared/components/Layout';
import PageLanding from '@shared/components/PageLanding';
import LandingImage from '@assets/other/Stars.png';
import styles from '@features/error/styles/404.module.css';

export default function PageNotFound() {
    return(
        <>
        <PageHead path="/404" />
        <Layout current="">
            <PageLanding title="Page not found :/" text="This website is not finished, and the page you searched for may be under development" image={LandingImage.src} />
            <Content dark={true}>
                <div className={styles.container}>
                    <Link className={styles.link} href="/">Back to home</Link>
                </div>
            </Content>
        </Layout>
      </>
    )
}