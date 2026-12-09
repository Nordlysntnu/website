import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import CarPanels from './CarPanels';
import Donation from './Donation';
import Givers from './Givers';
import NameDialog from './NameDialog';
import PayButtons from './PayButtons';
import { BUNDLES, DONATION, EMAIL_MAX, MAX_PANELS_PER_ORDER, NAME_MAX, PANELS, cleanEmail, cleanName, pickNearby, priceFor } from './adopt.mjs';
import { PREVIEW, checkStatus, loadPanels, startCheckout } from './api';
import { rememberCheckout, rememberedCheckout } from './checkout-memory';
import { TEXT } from './text.mjs';
import styles from './styles/AdoptPicker.module.css';

// The smallest bigger order that costs the same or less, to suggest it.
function betterDeal(count, total) {
    for (let more = count + 1; more <= Math.min(count + 9, MAX_PANELS_PER_ORDER); more++) {
        const offer = priceFor(more);
        if (offer.total <= total) return offer;
    }
    return null;
}

// Vipps asks merchants to use their own button (https://developer.vippsmobilepay.com/docs/buttons-and-widgets/buttons/).
// It is a web component from their CDN; we start the payment ourselves when it is clicked. If the
// script does not load within a few seconds (blocked, offline), a plain fallback button is shown instead.
const VIPPS_BUTTON_SCRIPT = 'https://cdn.vippsmobilepay.com/js/button/button.js';
function useVippsButton(enabled) {
    const [state, setState] = useState(enabled ? 'loading' : 'fallback'); // loading | ready | fallback
    useEffect(() => {
        if (!enabled || typeof window === 'undefined' || !window.customElements) { setState('fallback'); return; }
        if (window.customElements.get('vipps-mobilepay-button')) { setState('ready'); return; }
        if (!document.querySelector(`script[src="${VIPPS_BUTTON_SCRIPT}"]`)) {
            const script = document.createElement('script');
            script.src = VIPPS_BUTTON_SCRIPT;
            script.async = true;
            document.head.appendChild(script);
        }
        let done = false;
        const timer = setTimeout(() => { if (!done) setState('fallback'); }, 5000);
        window.customElements.whenDefined('vipps-mobilepay-button').then(() => { done = true; clearTimeout(timer); setState('ready'); });
        return () => { done = true; clearTimeout(timer); };
    }, [enabled]);
    return state;
}

// The popup about name approval (#236) is not shown to someone who kept the name private. Unknown (another tab
// or phone) counts as shown.
const choseToShowName = reference => rememberedCheckout(reference)?.showName !== false;

// The limits a CMS that takes gifts without a cell (#240) sends; null from an older CMS, which hides the box.
const donationLimits = value => (value && Number.isInteger(value.min) && Number.isInteger(value.max) && value.min <= value.max ? value : null);

export default function AdoptPicker({ text = TEXT.en }) {
    const t = text.picker;
    const router = useRouter();
    const [selected, setSelected] = useState([]);
    const [taken, setTaken] = useState(new Map());
    const [service, setService] = useState('loading'); // loading | open | closed | offline | preview
    const [notice, setNotice] = useState(''); // key: previewNotice
    const [name, setName] = useState('');
    // A gift (#204): the recipient's name goes on the diploma and the car, the giver's stays in the accounts.
    // Offered only when the CMS says it stores a recipient, so the page and the CMS can be updated apart.
    const [gifts, setGifts] = useState(false);
    const [gift, setGift] = useState(false);
    const [giftTo, setGiftTo] = useState('');
    const [showName, setShowName] = useState(true);
    const [email, setEmail] = useState('');
    // "Pay by card" (#238), for givers without the Vipps app. Shown only when the CMS says card payment is on.
    const [card, setCard] = useState(false);
    // "Give an amount of your choice" (#240): the CMS's limits, and the paid gifts for the thank-you list.
    const [donations, setDonations] = useState(null);
    const [donors, setDonors] = useState([]);
    const [sending, setSending] = useState(null); // null, or the method being opened: wallet | card
    // Messages are kept as keys, so they follow the language switch.
    const [error, setError] = useState(null); // { key, status? }
    const [payment, setPayment] = useState(null); // { state: checking | paid | cancelled | failed | unknown, panels, giftTo?, donation? }
    const [nameDialog, setNameDialog] = useState(false);
    const vippsButton = useVippsButton(!PREVIEW);

    const selectedSet = useMemo(() => new Set(selected), [selected]);
    const price = priceFor(selected.length);
    const deal = selected.length > 0 ? betterDeal(selected.length, price.total) : null;
    const free = PANELS.filter(panel => !taken.has(panel.id));
    const isGift = gifts && gift;

    async function refresh() {
        if (PREVIEW) { setService('preview'); setGifts(true); setCard(true); setDonations(DONATION); return; }
        try {
            const data = await loadPanels();
            setGifts(data.gifts === true);
            setCard(data.card === true);
            setDonations(donationLimits(data.donations));
            setDonors(Array.isArray(data.donors) ? data.donors : []);
            setTaken(new Map(data.taken.map(panel => [panel.id, panel])));
            setSelected(current => current.filter(id => !data.taken.some(panel => panel.id === id)));
            setService(data.open ? 'open' : 'closed');
        } catch {
            setService('offline');
        }
    }

    useEffect(() => { refresh(); }, []);

    // Back from Vipps: check the payment until it is settled.
    useEffect(() => {
        const reference = router.query.reference;
        if (PREVIEW || !router.isReady || typeof reference !== 'string') return;
        let stopped = false;
        setPayment({ state: 'checking' });
        (async () => {
            for (let attempt = 0; attempt < 30 && !stopped; attempt++) {
                try {
                    const result = await checkStatus(reference);
                    if (result.status !== 'pending') {
                        setPayment({ state: result.status, panels: result.panels, giftTo: result.giftTo, donation: result.donation, reference });
                        if (result.status === 'paid' && choseToShowName(reference)) setNameDialog(true);
                        refresh();
                        return;
                    }
                } catch {
                    // Keep trying; the network may be slow right after the redirect.
                }
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
            if (!stopped) setPayment({ state: 'unknown', donation: rememberedCheckout(reference)?.donation });
        })();
        router.replace('/adopt', undefined, { shallow: true, scroll: false });
        return () => { stopped = true; };
    }, [router.isReady]);

    const toggle = id => {
        setError(null);
        setNotice('');
        setSelected(current => {
            if (current.includes(id)) return current.filter(other => other !== id);
            if (current.length >= MAX_PANELS_PER_ORDER) {
                setError({ key: 'maxPanels' });
                return current;
            }
            return [...current, id];
        });
    };

    // Chooses free cells next to each other, keeping cells already chosen (#198).
    const pickFor = count => {
        setError(null);
        setSelected(pickNearby(count, selected, new Set(taken.keys())));
    };

    // Each button starts its own payment, as Vipps recommends: someone who cancels one can come back and pick the other.
    async function pay(method) {
        setError(null);
        setNotice('');
        // The name is required for the accounts (#195); the CMS checks it too.
        if (!cleanName(name)) {
            setError({ key: 'missingName' });
            document.getElementById('adopt-name')?.focus();
            return;
        }
        if (isGift && !cleanName(giftTo)) {
            setError({ key: 'missingGiftTo' });
            document.getElementById('adopt-gift-to')?.focus();
            return;
        }
        const buyerEmail = cleanEmail(email);
        if (buyerEmail === null) {
            setError({ key: 'badEmail' });
            return;
        }
        if (PREVIEW) {
            setNotice('previewNotice');
            return;
        }
        setSending(method);
        try {
            const { reference, redirectUrl } = await startCheckout({ panels: selected, name, showName, email: buyerEmail, giftTo: isGift ? giftTo : undefined, method });
            rememberCheckout(reference, { showName });
            window.location.assign(redirectUrl);
        } catch (problem) {
            setError({ key: 'request', status: problem.status });
            setSending(null);
            refresh();
        }
    }

    const errorText = !error ? ''
        : error.key === 'maxPanels' ? t.maxPanels(MAX_PANELS_PER_ORDER)
        : error.key === 'request' ? t.errors[error.status] ?? t.status.offline
        : t[error.key];
    const statusText = service === 'open' ? '' : t.status[service];

    return (
        <div className={styles.container}>
            {payment && (
                <div className={`${styles.result} ${payment.state === 'paid' ? styles.resultPaid : ''}`} role="status">
                    {payment.state === 'checking' && <p>{t.checking}</p>}
                    {payment.state === 'paid' && payment.donation && (
                        // A gift without a cell (#240) has no diploma.
                        <>
                            <h3 className={styles.resultTitle}>{t.thanks}</h3>
                            <p>{t.donation.paid(payment.donation)}</p>
                        </>
                    )}
                    {payment.state === 'paid' && !payment.donation && (
                        <>
                            <h3 className={styles.resultTitle}>{t.thanks}</h3>
                            <p>{payment.giftTo ? t.paidGift(payment.panels, payment.giftTo) : t.paid(payment.panels)}</p>
                            {/* The diploma page (#200); the reference only this browser knows opens it. */}
                            <Link className={styles.diplomaLink} href={{ pathname: '/adopt/diploma', query: { reference: payment.reference } }}>
                                {payment.giftTo ? t.giftDiplomaLink : t.diplomaLink}
                            </Link>
                        </>
                    )}
                    {['cancelled', 'failed', 'unknown'].includes(payment.state) && <p>{(payment.donation && t.donation[payment.state]) || t[payment.state]}</p>}
                    <button type="button" className={styles.link} onClick={() => setPayment(null)}>{t.close}</button>
                </div>
            )}

            <NameDialog
                open={nameDialog}
                body={payment?.donation ? t.nameDialog.donationBody : t.nameDialog.body(payment?.panels?.length ?? 1)}
                text={t.nameDialog}
                onClose={() => setNameDialog(false)}
            />

            <CarPanels selected={selectedSet} taken={taken} onToggle={toggle} disabled={service === 'loading'} text={text.car} />

            <div className={styles.columns}>
                <section className={styles.bundles} aria-labelledby="adopt-bundles">
                    <h3 id="adopt-bundles" className={styles.heading}>{t.prices}</h3>
                    <ul className={styles.bundleList}>
                        {BUNDLES.map(bundle => (
                            <li key={bundle.panels} className={styles.bundle}>
                                <span className={styles.bundleTier}>{t.tiers[bundle.panels]}</span>
                                <span className={styles.bundleCount}>{t.panels(bundle.panels)}</span>
                                <span className={styles.bundlePrice}>{t.kr(bundle.price)}</span>
                                {bundle.panels > 1 && <span className={styles.bundleSave}>{t.save(bundle.panels * BUNDLES[0].price - bundle.price)}</span>}
                                <button type="button" className={styles.pick} onClick={() => pickFor(bundle.panels)} disabled={free.length < bundle.panels}>
                                    {t.pick(bundle.panels)}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <p className={styles.note}>{t.note}</p>
                </section>

                <section className={styles.summary} aria-labelledby="adopt-summary">
                    <h3 id="adopt-summary" className={styles.heading}>{t.yourPanels}</h3>
                    {selected.length === 0 ? (
                        <p className={styles.empty}>{t.none}</p>
                    ) : (
                        <>
                            <ul className={styles.chips}>
                                {selected.map(id => (
                                    <li key={id}>
                                        <button type="button" className={styles.chip} onClick={() => toggle(id)} aria-label={t.remove(id)}>
                                            {id}<span aria-hidden="true">×</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <dl className={styles.lines}>
                                {price.parts.map(part => (
                                    <div key={part.panels} className={styles.line}>
                                        <dt>{part.times} × {t.panels(part.panels)}</dt>
                                        <dd>{t.kr(part.times * part.price)}</dd>
                                    </div>
                                ))}
                                <div className={`${styles.line} ${styles.total}`}>
                                    <dt>{t.total}</dt>
                                    <dd>{t.kr(price.total)}</dd>
                                </div>
                            </dl>
                            {price.saved > 0 && <p className={styles.saved}>{t.saved(price.saved)}</p>}
                            {deal && (
                                <p className={styles.deal}>
                                    {t.tip(deal.count - selected.length, deal.total)}{' '}
                                    <button type="button" className={styles.link} onClick={() => pickFor(deal.count)}>{t.addThem}</button>
                                </p>
                            )}
                            <button type="button" className={styles.link} onClick={() => setSelected([])}>{t.clearAll}</button>
                        </>
                    )}

                    {gifts && (
                        <>
                            <label className={`${styles.check} ${styles.giftCheck}`}>
                                <input
                                    type="checkbox"
                                    checked={gift}
                                    onChange={event => { setGift(event.target.checked); if (error?.key === 'missingGiftTo') setError(null); }}
                                    aria-describedby="adopt-gift-hint"
                                />
                                <span>{t.isGift}</span>
                            </label>
                            <p id="adopt-gift-hint" className={styles.hint}>{t.isGiftHint}</p>
                        </>
                    )}

                    <label className={styles.label} htmlFor="adopt-name">{t.nameLabel}</label>
                    <input
                        id="adopt-name"
                        className={styles.input}
                        type="text"
                        maxLength={NAME_MAX}
                        value={name}
                        onChange={event => { setName(event.target.value); if (error?.key === 'missingName') setError(null); }}
                        placeholder={t.namePlaceholder}
                        autoComplete="name"
                        required
                        aria-invalid={error?.key === 'missingName' || undefined}
                        aria-describedby="adopt-name-hint"
                    />
                    <p id="adopt-name-hint" className={styles.hint}>{isGift ? t.giverHint : t.nameHint}</p>
                    {isGift && (
                        <>
                            <label className={styles.label} htmlFor="adopt-gift-to">{t.giftToLabel}</label>
                            <input
                                id="adopt-gift-to"
                                className={styles.input}
                                type="text"
                                maxLength={NAME_MAX}
                                value={giftTo}
                                onChange={event => { setGiftTo(event.target.value); if (error?.key === 'missingGiftTo') setError(null); }}
                                placeholder={t.giftToPlaceholder}
                                autoComplete="off"
                                required
                                aria-invalid={error?.key === 'missingGiftTo' || undefined}
                            />
                        </>
                    )}
                    <label className={styles.check}>
                        <input type="checkbox" checked={showName} onChange={event => setShowName(event.target.checked)} />
                        <span>{isGift ? t.showGiftName : t.showName}</span>
                    </label>
                    <p className={styles.hint}>
                        {isGift ? (showName ? t.showGiftNameHint : t.hideGiftNameHint) : (showName ? t.showNameHint : t.hideNameHint)}
                    </p>

                    <label className={styles.label} htmlFor="adopt-email">{t.emailLabel}</label>
                    <input
                        id="adopt-email"
                        className={styles.input}
                        type="email"
                        maxLength={EMAIL_MAX}
                        value={email}
                        onChange={event => { setEmail(event.target.value); setError(null); }}
                        placeholder={t.emailPlaceholder}
                        autoComplete="email"
                    />
                    <p className={styles.hint}>{t.emailHint}</p>

                    {sending ? <PayButtons text={text} sending={sending} />
                        : selected.length === 0 ? <p className={styles.payState}>{t.choosePanels}</p>
                        // Closed, offline or still loading: the status line below says why there is no button.
                        : ['open', 'preview'].includes(service) && (
                            <PayButtons text={text} vippsButton={vippsButton} total={price.total} card={card} onPay={pay} hintId="adopt-card-hint" />
                        )}
                    <div aria-live="polite">
                        {errorText && <p className={styles.error}>{errorText}</p>}
                        {notice && <p className={styles.notice}>{t[notice]}</p>}
                        {statusText && !notice && <p className={styles.hint}>{statusText}</p>}
                    </div>
                    {!PREVIEW && <p className={styles.hint}>{t.held}</p>}
                    <p className={styles.hint}>
                        {t.terms[0]}<Link href="/terms" className={styles.inlineLink}>{t.terms[1]}</Link>{t.terms[2]}
                    </p>
                </section>
            </div>

            {/* An amount without a cell (#240), for those who do not want one. Only while giving is open. */}
            {donations && ['open', 'preview'].includes(service) && (
                <Donation text={text} limits={donations} card={card} vippsButton={vippsButton} />
            )}

            {/* Thank-you list (#202), once the page knows which cells are taken. */}
            {['open', 'closed'].includes(service) && <Givers taken={taken} donors={donors} text={text} />}
        </div>
    );
}
