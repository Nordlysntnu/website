import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Diploma from '@features/adopt/Diploma';
import { loadDiploma } from '@features/adopt/api';
import { diplomaPdf, pdfFileName, saveFile } from '@features/adopt/diploma-pdf.mjs';
import { TEXT } from '@features/adopt/text.mjs';
import useAdoptLanguage from '@features/adopt/useAdoptLanguage';
import PageHead from '@features/seo/PageHead';
import styles from '@features/adopt/styles/DiplomaPage.module.css';

// The giver's diploma (#200): /adopt/diploma?reference=… from the thank-you box after paying and from the
// diploma email. "Download as PDF" saves a PDF with two A4 landscape pages, made in the browser (#231), so it
// is the same on phones and PCs. If that fails, the print window opens; the page also prints as two A4
// landscape sheets without the buttons. Kept out of search engines.
export default function DiplomaPage() {
    const router = useRouter();
    const [language, setLanguage] = useAdoptLanguage();
    const text = TEXT[language];
    const t = text.diploma;
    const other = language === 'nb' ? 'en' : 'nb';
    const [state, setState] = useState({ status: 'loading' });
    // 'idle', 'making' while the PDF is made, or 'print' when the print window was opened instead.
    const [saving, setSaving] = useState('idle');
    const sheetsRef = useRef(null);

    useEffect(() => {
        if (!router.isReady) return;
        const reference = router.query.reference;
        if (typeof reference !== 'string') {
            setState({ status: 'missing' });
            return;
        }
        let stopped = false;
        loadDiploma(reference)
            .then(data => { if (!stopped) setState({ status: 'ready', data }); })
            .catch(() => { if (!stopped) setState({ status: 'missing' }); });
        return () => { stopped = true; };
    }, [router.isReady, router.query.reference]);

    const ready = state.status === 'ready';
    const kind = ready ? (state.data.from ? t.giftTitle : t.title).split(' · ')[0] : '';
    // The browser suggests the page title as the file name when printing to PDF.
    const title = ready ? `${kind} – ${state.data.name} · Nordlys NTNU` : t.title;

    async function download() {
        setSaving('making');
        try {
            const pdf = await diplomaPdf([...sheetsRef.current.children], title);
            saveFile(pdf, pdfFileName(`${kind} – ${state.data.name} – Nordlys NTNU`));
            setSaving('idle');
        } catch (error) {
            // The print window can still save a PDF, so the giver is never left without one.
            console.error('Could not make the diploma PDF.', error);
            setSaving('print');
            window.print();
        }
    }

    return (
        <>
            <PageHead path="/adopt/diploma" title={title} />
            <Head>
                {/* A4 landscape without margins, where the browser allows it (#223). The paper around the sheets
                    stays white, also in dark mode, and the local test banner (only on a laptop) is left out. */}
                <style dangerouslySetInnerHTML={{ __html: '@page { size: A4 landscape; margin: 0; } @media print { html, body { background: #ffffff !important; color-scheme: light !important; } #__next > aside { display: none !important; } }' }} />
            </Head>
            <main className={styles.page}>
                <div className={styles.toolbar}>
                    <Link href="/adopt" className={styles.back}>← {t.back}</Link>
                    {ready && (
                        <div className={styles.actions}>
                            <button type="button" className={styles.download} onClick={download} disabled={saving === 'making'}>
                                {saving === 'making' ? t.making : t.download}
                            </button>
                            <p className={styles.hint} role="status">{saving === 'print' ? t.printHint : t.downloadHint}</p>
                        </div>
                    )}
                    <button type="button" className={styles.language} lang={other} aria-label={text.page.switchLabel} onClick={() => setLanguage(other)}>
                        {text.page.switchTo}
                    </button>
                </div>
                {state.status === 'loading' && <p className={styles.message} role="status">{t.loading}</p>}
                {state.status === 'missing' && <p className={styles.message} role="status">{t.missing}</p>}
                {ready && <Diploma data={state.data} text={text} sheetsRef={sheetsRef} />}
            </main>
        </>
    );
}
