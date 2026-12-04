import { useEffect, useMemo, useState } from 'react';
import { BODY_PATH, CANOPY, CAR, MODULE_FRAMES, PANELS } from './adopt.mjs';
import { DIRECTIONS, neighbour } from './keyboard.mjs';
import { TEXT } from './text.mjs';
import styles from './styles/CarPanels.module.css';

export function describePanel(panel, selected, taken, text = TEXT.en.car) {
    const owner = taken.get(panel.id);
    if (owner?.held) return text.held(panel.id);
    if (owner) return owner.name ? text.adoptedBy(panel.id, owner.name) : text.adopted(panel.id);
    return selected.has(panel.id) ? text.chosen(panel.id) : text.free(panel.id);
}

export default function CarPanels({ selected, taken, onToggle, disabled, text = TEXT.en.car }) {
    const [focusId, setFocusId] = useState(PANELS[0].id);
    const [infoId, setInfoId] = useState(null);
    const info = useMemo(() => PANELS.find(panel => panel.id === infoId), [infoId]);
    // On narrow screens the car stands upright, as in the team's drawing, so the panels are big enough to tap.
    const [upright, setUpright] = useState(false);
    useEffect(() => {
        const query = window.matchMedia('(max-width: 600px)');
        const update = () => setUpright(query.matches);
        update();
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);

    function handleKey(event, panel) {
        if (DIRECTIONS[event.key]) {
            event.preventDefault();
            const next = neighbour(panel, event.key, upright);
            setFocusId(next.id);
            setInfoId(next.id);
            event.currentTarget.ownerSVGElement.querySelector(`[data-panel="${next.id}"]`)?.focus();
        } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!taken.has(panel.id) && !disabled) onToggle(panel.id);
        }
    }

    return (
        <figure className={styles.figure}>
            <svg
                className={styles.car}
                viewBox={upright ? `0 0 ${CAR.width} ${CAR.length}` : `0 0 ${CAR.length} ${CAR.width}`}
                role="group"
                aria-label={text.groupLabel}
            >
                <defs>
                    <linearGradient id="adopt-cell" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#2a3d70" />
                        <stop offset="1" stopColor="#16244a" />
                    </linearGradient>
                    <linearGradient id="adopt-canopy" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#5d6f99" />
                        <stop offset="1" stopColor="#1f2d52" />
                    </linearGradient>
                </defs>
                <g transform={upright ? undefined : `translate(0 ${CAR.width}) rotate(-90)`}>
                    <path className={styles.body} d={BODY_PATH} />
                    {MODULE_FRAMES.map(module => (
                        <rect key={module.id} className={styles.module} x={module.x + 1} y={module.y + 1} width={module.w - 2} height={module.h - 2} rx="3" />
                    ))}
                    <ellipse className={styles.canopy} cx={CANOPY.cx} cy={CANOPY.cy} rx={CANOPY.rx} ry={CANOPY.ry} fill="url(#adopt-canopy)" />
                    <ellipse className={styles.shine} cx={CANOPY.cx - 18} cy={CANOPY.cy - 60} rx={CANOPY.rx * 0.4} ry={CANOPY.ry * 0.35} />
                    {PANELS.map(panel => {
                        const owner = taken.get(panel.id);
                        const chosen = selected.has(panel.id);
                        const state = owner ? (owner.held ? styles.held : styles.adopted) : chosen ? styles.chosen : styles.free;
                        // Each giver's own colour (#221); a CMS without colours keeps the pink of .adopted.
                        const colour = owner && !owner.held && owner.color ? { fill: owner.color } : undefined;
                        return (
                            <rect
                                key={panel.id}
                                data-panel={panel.id}
                                className={`${styles.panel} ${state}`}
                                x={panel.x + 2}
                                y={panel.y + 2}
                                width={panel.w - 4}
                                height={panel.h - 4}
                                rx="2"
                                style={colour}
                                role="checkbox"
                                aria-checked={chosen}
                                aria-disabled={!!owner || disabled}
                                aria-label={describePanel(panel, selected, taken, text)}
                                tabIndex={panel.id === focusId ? 0 : -1}
                                onClick={() => { setFocusId(panel.id); if (!owner && !disabled) onToggle(panel.id); }}
                                onKeyDown={event => handleKey(event, panel)}
                                onFocus={() => setInfoId(panel.id)}
                                onMouseEnter={() => setInfoId(panel.id)}
                                onMouseLeave={() => setInfoId(null)}
                            />
                        );
                    })}
                </g>
            </svg>
            <figcaption className={styles.caption}>
                <ul className={styles.legend}>
                    <li><span className={`${styles.swatch} ${styles.free}`} />{text.legend[0]}</li>
                    <li><span className={`${styles.swatch} ${styles.chosen}`} />{text.legend[1]}</li>
                    <li><span className={`${styles.swatch} ${styles.adopted}`} />{text.legend[2]}</li>
                </ul>
                <p className={styles.info} aria-live="polite">
                    {info ? describePanel(info, selected, taken, text) : text.pointAt}
                </p>
            </figcaption>
        </figure>
    );
}
