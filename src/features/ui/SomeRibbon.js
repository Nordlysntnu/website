import Link from 'next/link';
import styles from './styles/SomeRibbon.module.css';
import { ORGANIZATION } from './organization';
import Instagram from '@assets/symbols-and-logos/Instagram.svg';
import Facebook from '@assets/symbols-and-logos/Facebook.svg';
import Linkedin from '@assets/symbols-and-logos/Linkedin.svg';

export default function SomeRibbon() {
    return (
        <div className={styles.container}>
            <div className={styles.innerContainer}>
                <Link className={styles.icon} target="_blank" href={ORGANIZATION.social.instagram}>
                    <img src={Instagram.src} />
                </Link>
                <Link className={styles.icon} target="_blank" href={ORGANIZATION.social.linkedin}>
                    <img src={Linkedin.src} />
                </Link>
                <Link className={styles.icon} target="_blank" href={ORGANIZATION.social.facebook}>
                    <img src={Facebook.src} />
                </Link>
            </div>
        </div>
    )
}