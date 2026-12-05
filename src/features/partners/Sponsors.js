import styles from './styles/Sponsors.module.css';
import Content from '@shared/components/Content';
import Sponsor from './Sponsor';

export default function Sponsors({ sponsors, title, dark, platinum }) {
    return (
        <Content dark={dark}>
            <center>
                {platinum ? <h1 className={styles.title}>{title}</h1> : <h2 className={styles.title}>{title}</h2>}
            </center>
            <div className={platinum ? styles.platinumContainer : styles.container}>
                {
                    sponsors.map((sponsor) => {
                        return (
                            <Sponsor key={sponsor.id ?? sponsor.name} platinum={platinum ? platinum : false} name={sponsor.name} image={sponsor.image} link={sponsor.link} description={sponsor.description} />
                        )
                    })
                }
            </div>
        </Content>
    )
}
