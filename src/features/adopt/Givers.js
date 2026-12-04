import { BUNDLES, PANELS, giversFrom, tierFor } from './adopt.mjs';
import { TEXT } from './text.mjs';
import styles from './styles/Givers.module.css';

// The thank-you list under the car (#202), after Chalmers Solar Team's adopt page: how much of the car is
// adopted, and every approved name grouped by the size of the gift. Built from the cells the page already
// loaded, so names show only after an administrator approved them (and the giver chose to show them).
export default function Givers({ taken, text = TEXT.en }) {
    const t = text.picker;
    const total = PANELS.length;
    const { adopted, givers, unnamed } = giversFrom([...taken.values()]);
    const share = adopted ? Math.max(1, Math.round((adopted / total) * 100)) : 0;
    const groups = [...BUNDLES].reverse()
        .map(bundle => ({ min: bundle.panels, givers: givers.filter(giver => tierFor(giver.cells) === bundle.panels) }))
        .filter(group => group.givers.length);

    return (
        <section className={styles.givers} aria-labelledby="adopt-givers">
            <h3 id="adopt-givers" className={styles.heading}>{t.givers}</h3>
            <div className={styles.progress}>
                <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={adopted} aria-label={t.adoptedOf(adopted, total)}>
                    <span style={{ width: `${share}%` }} />
                </div>
                <p className={styles.count}>{t.adoptedOf(adopted, total)}</p>
            </div>
            {adopted === 0 ? <p className={styles.empty}>{t.noGivers}</p> : (
                <>
                    {groups.map(group => (
                        <div key={group.min} className={styles.group}>
                            <h4 className={styles.tier}>{t.tierHeading(t.tiers[group.min], group.min)}</h4>
                            <ul className={styles.names}>
                                {group.givers.map(giver => (
                                    <li key={giver.name}>
                                        <span className={styles.name}>
                                            {giver.color && <span className={styles.colour} style={{ background: giver.color }} aria-hidden="true" />}
                                            {giver.name}
                                        </span>
                                        <span className={styles.cells}>{t.panels(giver.cells)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                    {unnamed > 0 && <p className={styles.unnamed}>{t.unnamed(unnamed)}</p>}
                </>
            )}
        </section>
    );
}
