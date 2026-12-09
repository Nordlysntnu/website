import { useEffect, useRef } from 'react';
import styles from './styles/NameDialog.module.css';

// Shown once after a paid adoption (#236). Every name waits for an administrator in the CMS before it shows
// on the car, and givers missed the sentence about it in the thank-you box. A native modal dialog: it keeps
// the focus inside, and Esc, the button or a click outside closes it. The body says where the name will show:
// on the cells, or in the thank-you list for a gift without a cell (#240).
export default function NameDialog({ open, body, text, onClose }) {
    const ref = useRef(null);

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || typeof dialog.showModal !== 'function') return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={ref}
            className={styles.dialog}
            aria-labelledby="adopt-name-dialog-title"
            aria-describedby="adopt-name-dialog-text"
            onClose={onClose}
            onClick={event => { if (event.target === ref.current) ref.current.close(); }}
        >
            <h3 id="adopt-name-dialog-title" className={styles.title}>{text.title}</h3>
            <p id="adopt-name-dialog-text" className={styles.text}>{body}</p>
            <form method="dialog">
                <button type="submit" className={styles.button} autoFocus>{text.ok}</button>
            </form>
        </dialog>
    );
}
