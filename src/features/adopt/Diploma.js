import { Great_Vibes } from 'next/font/google';
import Logo from '@assets/symbols-and-logos/Logo.png';
import { ORGANIZATION } from '@features/ui/organization';
import { BODY_PATH, CANOPY, CAR, MODULE_FRAMES, PANELS, cellArea } from './adopt.mjs';
import { TEXT } from './text.mjs';
import styles from './styles/Diploma.module.css';

// The project leader's name over the signature line (#206), in a script font so it reads like a signature.
const signatureFont = Great_Vibes({ subsets: ['latin'], weight: '400' });

// The giver's diploma (#200), after Miriam's design in Canva: two A4 landscape pages, a donor certificate
// and a thank-you with the team photo and the car. Sizes are in container units (cqw), so the pages look
// the same on screen and when printed or saved as PDF.

// Lumholtz on its side with the nose to the right, as on the adopt page on wide screens.
function DiplomaCar({ cells, label }) {
    const mine = new Set(cells);
    return (
        <svg className={styles.car} viewBox={`0 0 ${CAR.length} ${CAR.width}`} role="img" aria-label={label}>
            <g transform={`translate(0 ${CAR.width}) rotate(-90)`}>
                <path d={BODY_PATH} fill="#ffffff" stroke="#c9cfdc" strokeWidth="3" />
                {MODULE_FRAMES.map(module => (
                    <rect key={module.id} x={module.x + 1} y={module.y + 1} width={module.w - 2} height={module.h - 2} rx="3" fill="#dfe3ec" />
                ))}
                <ellipse cx={CANOPY.cx} cy={CANOPY.cy} rx={CANOPY.rx} ry={CANOPY.ry} fill="#2a3d70" />
                <ellipse cx={CANOPY.cx - 18} cy={CANOPY.cy - 60} rx={CANOPY.rx * 0.4} ry={CANOPY.ry * 0.35} fill="#ffffff" opacity="0.18" />
                {PANELS.map(panel => (
                    <rect key={panel.id} x={panel.x + 2} y={panel.y + 2} width={panel.w - 4} height={panel.h - 4} rx="2"
                        fill={mine.has(panel.id) ? '#ce1046' : '#1d2d57'} />
                ))}
            </g>
        </svg>
    );
}

// The Nordlys mark with the name beside it, in navy for the light page.
function Brand() {
    return (
        <div className={styles.brand}>
            <img src={Logo.src} alt="" />
            <span><strong>Nordlys</strong> Solar Racing</span>
        </div>
    );
}

// sheetsRef gets the element around the two pages, for "Download as PDF" (#231).
export default function Diploma({ data, text = TEXT.en, sheetsRef }) {
    const t = text.diploma;
    const cells = data.cells ?? [];
    const count = cells.length;
    // A gift (#204) is made out to the recipient (name), with the giver (from) where the amount usually is.
    const gift = Boolean(data.from);
    // Long names get a smaller size so they stay on one line.
    const nameSize = data.name.length > 28 ? styles.nameLong : data.name.length > 18 ? styles.nameMedium : '';
    return (
        <div className={styles.sheets} ref={sheetsRef}>
            <section className={styles.sheet} aria-label={t.certificate}>
                <div className={`${styles.frame} ${styles.certificate}`}>
                    <p className={styles.donor}>{gift ? t.gift : t.donor}</p>
                    <h1 className={styles.title}>{t.certificate}</h1>
                    <div className={styles.ornament} aria-hidden="true"><span /><b>✦</b><span /></div>
                    <p className={styles.presented}>{t.presentedTo}</p>
                    <p className={`${styles.name} ${nameSize}`}>{data.name}</p>
                    <p className={styles.for}>{gift ? t.giftedBy(count) : t.forAdopting(count)}</p>
                    {gift
                        ? <p className={`${styles.amount} ${styles.giver} ${data.from.length > 24 ? styles.giverLong : ''}`}>{data.from}</p>
                        : <p className={styles.amount}>{text.picker.kr(data.amount)}</p>}
                    <div className={styles.signatures}>
                        <div>
                            <p className={`${styles.signature} ${signatureFont.className}`}>{ORGANIZATION.contact.name}</p>
                            <span className={styles.line} />
                            <p>{t.projectLeader}</p>
                            <p className={styles.muted}>{t.team}</p>
                        </div>
                        <div>
                            <p className={styles.dateValue}>{t.formatDate(data.paidAt)}</p>
                            <span className={styles.line} />
                            <p>{t.date}</p>
                        </div>
                    </div>
                    <Brand />
                </div>
            </section>

            <section className={styles.sheet} aria-label={t.thankYou}>
                <div className={`${styles.frame} ${styles.thanks}`}>
                    <div className={styles.left}>
                        <h2 className={styles.heading}>{gift ? t.dear(data.name) : t.thanks(data.name)}</h2>
                        <p className={styles.lead}>{gift ? t.giftLead(data.from, count) : t.forSupporting}</p>
                        <p>{gift ? t.giftStory : t.story}</p>
                        <p>{t.from}</p>
                        <p className={styles.thankYou}>{t.thankYou}</p>
                        <img className={styles.photo} src="/blog/iesc-2026/01-team-belgium.webp" alt={t.photoAlt} />
                    </div>
                    <div className={styles.right}>
                        <h2 className={styles.heading}>{t.yourCells(count)}</h2>
                        <p className={styles.cells}>{gift ? t.giftCellIs(cells) : t.cellIs(cells)}</p>
                        <p>{t.sits(count, t.area[cellArea(cells)])}</p>
                        <DiplomaCar cells={cells} label={t.carLabel} />
                        <p>{gift ? t.giftPurpose(count) : t.purpose(count)}</p>
                        <Brand />
                    </div>
                </div>
            </section>
        </div>
    );
}
