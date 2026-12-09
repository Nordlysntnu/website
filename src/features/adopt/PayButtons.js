import { TEXT } from './text.mjs';
import styles from './styles/AdoptPicker.module.css';

// The ways to pay, the same for cells and for a gift without a cell (#240): Vipps' own button when it can be
// used (their brand rules), a plain fallback if their script is blocked, and "Pay by card" (#238) when the CMS
// says card payment is on. While a payment opens, a line says which one.
export default function PayButtons({ text = TEXT.en, vippsButton, total, card, sending, onPay, hintId }) {
    const t = text.picker;
    if (sending) return <p className={styles.payState}>{sending === 'card' ? t.openingCard : t.opening}</p>;
    return (
        <>
            {/* The component has its own <button> inside, so keyboard and screen readers work without extra roles. */}
            {vippsButton === 'ready' ? <div className={styles.vippsOfficial}>
                <vipps-mobilepay-button brand="vipps" language={text === TEXT.nb ? 'no' : 'en'} verb="donate" stretched="true" rounded="true" onClick={() => onPay('wallet')} />
            </div>
                : vippsButton === 'loading' ? <div className={styles.vippsOfficial} style={{ minHeight: 44 }} aria-busy="true" />
                : <button type="button" className={styles.vipps} onClick={() => onPay('wallet')}>
                    {total ? t.payAmount(total) : t.pay}
                </button>}
            {/* Secondary to Vipps' own button, which stays the main way to give. Vipps' card page takes Visa and Mastercard. */}
            {card && (
                <>
                    <button type="button" className={styles.cardPay} onClick={() => onPay('card')} aria-describedby={hintId}>
                        <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" focusable="false">
                            <rect x="1" y="1" width="20" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                            <path d="M1 5.5h20" stroke="currentColor" strokeWidth="2.2" />
                            <path d="M4.5 11h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                        {t.payCard}
                    </button>
                    <p id={hintId} className={`${styles.hint} ${styles.cardHint}`}>{t.cardHint}</p>
                </>
            )}
        </>
    );
}
