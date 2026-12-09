import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PayButtons from './PayButtons';
import { DONATION, EMAIL_MAX, NAME_MAX, cleanEmail, cleanName, parseKroner } from './adopt.mjs';
import { PREVIEW, startDonation } from './api';
import { rememberCheckout } from './checkout-memory';
import { TEXT } from './text.mjs';
import styles from './styles/Donation.module.css';
import form from './styles/AdoptPicker.module.css';

// "Don't want a cell? Give an amount of your choice" (#240). The same checkout as the cells, with the amount the
// giver chooses instead of cells. The CMS checks the amount again and sends its limits with the cells, so this box
// is only shown by a CMS that takes these gifts. The front page and the footer link here with /adopt#gi.
export const DONATION_ANCHOR = 'gi';

export default function Donation({ text = TEXT.en, limits = DONATION, card, vippsButton }) {
    const t = text.picker;
    const d = t.donation;
    const [amountText, setAmountText] = useState('');
    const [name, setName] = useState('');
    const [showName, setShowName] = useState(true);
    const [email, setEmail] = useState('');
    const [sending, setSending] = useState(null); // null, or the method being opened: wallet | card
    const [error, setError] = useState(null); // { key, status? }
    const [notice, setNotice] = useState(false);
    const ref = useRef(null);

    const amount = parseKroner(amountText);
    const problem = !amountText.trim() ? 'missing'
        : Number.isNaN(amount) ? 'notWhole'
        : amount < limits.min ? 'tooSmall'
        : amount > limits.max ? 'tooBig'
        : null;
    const presets = DONATION.presets.filter(value => value >= limits.min && value <= limits.max);

    // The box appears once the CMS has answered, after the browser looked for #gi, so jump to it then. Instant, like
    // an ordinary link to an anchor: the page's smooth scrolling can stop halfway while the page is still loading.
    useEffect(() => {
        if (window.location.hash === `#${DONATION_ANCHOR}`) ref.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }, []);

    const choose = value => {
        setAmountText(String(value));
        setError(null);
        setNotice(false);
    };

    async function pay(method) {
        setError(null);
        setNotice(false);
        if (problem) {
            setError({ key: problem });
            document.getElementById('adopt-gi-amount')?.focus();
            return;
        }
        // The name is required for the accounts (#195), as for cells; the CMS checks it too.
        if (!cleanName(name)) {
            setError({ key: 'missingName' });
            document.getElementById('adopt-gi-name')?.focus();
            return;
        }
        const giverEmail = cleanEmail(email);
        if (giverEmail === null) {
            setError({ key: 'badEmail' });
            document.getElementById('adopt-gi-email')?.focus();
            return;
        }
        if (PREVIEW) {
            setNotice(true);
            return;
        }
        setSending(method);
        try {
            const { reference, redirectUrl } = await startDonation({ amount, name, showName, email: giverEmail, method });
            rememberCheckout(reference, { showName, donation: amount });
            window.location.assign(redirectUrl);
        } catch (failure) {
            setError({ key: 'request', status: failure.status });
            setSending(null);
        }
    }

    const errorText = !error ? ''
        : error.key === 'request' ? d.errors[error.status] ?? t.errors[error.status] ?? t.status.offline
        : error.key === 'tooSmall' ? d.tooSmall(limits.min)
        : error.key === 'tooBig' ? d.tooBig(limits.max)
        : d[error.key] ?? t[error.key];
    const amountError = ['missing', 'notWhole', 'tooSmall', 'tooBig'].includes(error?.key);

    return (
        <section id={DONATION_ANCHOR} ref={ref} className={styles.donation} aria-labelledby="adopt-donation">
            <div className={styles.intro}>
                <h3 id="adopt-donation" className={styles.heading}>{d.heading}</h3>
                <p className={styles.lead}>{d.lead(limits.min)}</p>
            </div>

            <div className={styles.form}>
                <fieldset className={styles.amounts}>
                    <legend className={form.label}>{d.amounts}</legend>
                    <div className={styles.presets}>
                        {presets.map(value => (
                            <button
                                key={value}
                                type="button"
                                className={styles.preset}
                                aria-pressed={amount === value}
                                onClick={() => choose(value)}
                            >
                                {t.kr(value)}
                            </button>
                        ))}
                    </div>
                    <label className={form.label} htmlFor="adopt-gi-amount">{d.other}</label>
                    <div className={styles.amountField}>
                        <input
                            id="adopt-gi-amount"
                            className={`${form.input} ${styles.amountInput}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={9}
                            value={amountText}
                            onChange={event => { setAmountText(event.target.value); if (amountError) setError(null); }}
                            placeholder={d.otherPlaceholder}
                            aria-invalid={amountError || undefined}
                            aria-describedby="adopt-gi-range"
                        />
                        <span className={styles.unit} aria-hidden="true">kr</span>
                    </div>
                    <p id="adopt-gi-range" className={form.hint}>{d.range(limits.min, limits.max)}</p>
                </fieldset>

                <div className={styles.details}>
                    <label className={form.label} htmlFor="adopt-gi-name">{t.nameLabel}</label>
                    <input
                        id="adopt-gi-name"
                        className={form.input}
                        type="text"
                        maxLength={NAME_MAX}
                        value={name}
                        onChange={event => { setName(event.target.value); if (error?.key === 'missingName') setError(null); }}
                        placeholder={t.namePlaceholder}
                        autoComplete="name"
                        required
                        aria-invalid={error?.key === 'missingName' || undefined}
                        aria-describedby="adopt-gi-name-hint"
                    />
                    <p id="adopt-gi-name-hint" className={form.hint}>{t.nameHint}</p>
                    <label className={form.check}>
                        <input type="checkbox" checked={showName} onChange={event => setShowName(event.target.checked)} />
                        <span>{d.showName}</span>
                    </label>
                    <p className={form.hint}>{showName ? d.showNameHint : d.hideNameHint}</p>

                    <label className={form.label} htmlFor="adopt-gi-email">{t.emailLabel}</label>
                    <input
                        id="adopt-gi-email"
                        className={form.input}
                        type="email"
                        maxLength={EMAIL_MAX}
                        value={email}
                        onChange={event => { setEmail(event.target.value); if (error?.key === 'badEmail') setError(null); }}
                        placeholder={t.emailPlaceholder}
                        autoComplete="email"
                        aria-invalid={error?.key === 'badEmail' || undefined}
                    />
                    <p className={form.hint}>{t.emailHint}</p>

                    {!sending && problem === 'missing'
                        ? <p className={form.payState}>{d.chooseAmount}</p>
                        : <PayButtons text={text} vippsButton={vippsButton} total={problem ? null : amount} card={card} sending={sending} onPay={pay} hintId="adopt-gi-card-hint" />}
                    <div aria-live="polite">
                        {errorText && <p className={form.error}>{errorText}</p>}
                        {notice && <p className={form.notice}>{t.previewNotice}</p>}
                    </div>
                    <p className={form.hint}>
                        {t.terms[0]}<Link href="/terms" className={form.inlineLink}>{t.terms[1]}</Link>{t.terms[2]}
                    </p>
                </div>
            </div>
        </section>
    );
}
