import Link from 'next/link';
import Content from '@shared/components/Content';
import Layout from '@shared/components/Layout';
import PageHeader from '@shared/components/PageHeader';
import { ORGANIZATION } from '@features/ui/organization';
import { BUNDLES, DONATION } from '@features/adopt/adopt.mjs';
import PageHead from '@features/seo/PageHead';
import styles from '@features/legal/styles/Terms.module.css';

// Terms for "Adopt a solar cell". Adopting is a gift to Nordlys, and the name on the cell is a thank-you.
// The sections cover the points Vipps MobilePay asks for (parties, payment, delivery, withdrawal,
// returns, complaints, disputes) and end with a short privacy note. The Board approves changes to this text.
const UPDATED = '9 December 2026';
const { contact } = ORGANIZATION;
const email = <a href={`mailto:${ORGANIZATION.adoptEmail}`}>{ORGANIZATION.adoptEmail}</a>;
const kr = value => `${value.toLocaleString('nb-NO')} kr`;

export default function Terms() {
    return (
        <>
            <PageHead path="/terms" />
            <Layout current="Terms">
                <></>
                <PageHeader title="Terms" />
                <Content dark={false}>
                    <article className={styles.terms}>
                        <p className={styles.eyebrow}>Adopt a solar cell</p>
                        <h2 className={styles.title}>Terms and privacy</h2>
                        <p className={styles.lead}>
                            When you adopt solar cells on our car at <Link href="/adopt">nordlysntnu.no/adopt</Link>, or give an
                            amount of your own choice there, you give a gift to {ORGANIZATION.name}. These terms explain how it
                            works. Updated {UPDATED}.
                        </p>

                        <section>
                            <h3>1. Who we are</h3>
                            <p>The gift goes to {ORGANIZATION.name}, a student organisation at NTNU.</p>
                            <dl className={styles.facts}>
                                <div><dt>Organisation number</dt><dd>{ORGANIZATION.orgNumber}</dd></div>
                                <div><dt>Address</dt><dd>{ORGANIZATION.address.join(', ')}</dd></div>
                                <div><dt>Email</dt><dd>{email}</dd></div>
                                <div><dt>Phone</dt><dd><a href={`tel:${contact.tel}`}>{contact.phone}</a></dd></div>
                            </dl>
                            <p>The giver is the person who pays, with Vipps or by card.</p>
                        </section>

                        <section>
                            <h3>2. Your gift</h3>
                            <p>
                                Adopting a cell is a gift to Nordlys. The money goes to building and racing our solar car.
                                Each cell is one of the solar cells on the car, as the car is shown on the adopt page.
                            </p>
                            <p>
                                As a thank-you, the cells you choose are marked as adopted on the page, with your name if you
                                choose to show it. You do not buy the solar cell or any part of the car, and you get nothing else in return.
                                The cells stay marked for as long as the car is shown on the page.
                            </p>
                            <p>
                                You can also adopt cells as a gift to someone else. Then the diploma is made out to the person you
                                name, and their name is the one shown on the cells if you choose to show it. You are still the giver.
                            </p>
                            <p>
                                If you do not want a cell, you can give an amount of your own choice instead. Then no cell is marked
                                and there is no diploma. As a thank-you, your name is shown in the thank-you list on the adopt page,
                                under the supporters without a cell, if you choose to show it.
                            </p>
                            <p>
                                We can refuse or remove a name that is offensive, advertises something or belongs to someone else.
                                If we do, we give you your money back. Companies that want to be seen as sponsors can contact us
                                about a sponsorship agreement instead.
                            </p>
                        </section>

                        <section>
                            <h3>3. Amounts and payment</h3>
                            <p>
                                The amounts are {BUNDLES.map(bundle => `${kr(bundle.price)} for ${bundle.panels} cell${bundle.panels === 1 ? '' : 's'}`).join(', ')}.
                                Larger gifts get the lowest combination. A gift without a cell is the amount you choose, in whole
                                kroner, from {kr(DONATION.min)} to {kr(DONATION.max)}. The amount shown before you pay is the total,
                                with no fees.
                            </p>
                            <p>
                                You pay with Vipps. The amount is charged when you approve the payment in the Vipps app, and Vipps
                                shows a receipt in the app. If you do not have the Vipps app, you can pay by card (Visa or Mastercard)
                                on Vipps' card page instead; the amount is charged when you confirm the payment there. The cells
                                you choose are held for you while you pay, and are free again if you cancel or do not finish in time.
                                If the payment is cancelled, nothing is charged.
                            </p>
                        </section>

                        <section>
                            <h3>4. After you give</h3>
                            <p>
                                Your cells are marked as adopted on the page as soon as Vipps confirms the payment, usually within
                                a minute. A gift without a cell is counted in the thank-you list at the same time. Nothing is sent
                                by post.
                            </p>
                        </section>

                        <section>
                            <h3>5. Changing your mind</h3>
                            <p>
                                The right of withdrawal in the Norwegian Cancellation Act (angrerettloven) applies to purchases, not
                                to gifts. You can still change your mind within 14 days after you paid, also for a gift without a
                                cell. Send us an email at {email} with the cell numbers, or the amount and date of a gift without a
                                cell, or the Vipps receipt.
                            </p>
                            <p>We refund the full amount to you through Vipps, to the card or account you paid with, within 14 days after we hear from you, and remove your name from the cells or the thank-you list.</p>
                        </section>

                        <section>
                            <h3>6. Returns and refunds</h3>
                            <p>There is nothing physical to return. Refunds are made as described in section 5.</p>
                        </section>

                        <section>
                            <h3>7. Mistakes</h3>
                            <p>
                                If something is wrong, for example your name is missing or misspelt, the wrong cells are marked, or
                                you were charged twice, tell us at {email}. We fix the mistake or refund you.
                            </p>
                        </section>

                        <section>
                            <h3>8. Disagreements</h3>
                            <p>
                                Contact us first, and we will try to find a good solution. If we do not agree, you can ask
                                Forbrukerrådet for advice (<a href="https://www.forbrukerradet.no" target="_blank" rel="noopener noreferrer">forbrukerradet.no</a>).
                                Norwegian law applies.
                            </p>
                        </section>

                        <section>
                            <h3>9. Privacy</h3>
                            <p>{ORGANIZATION.name} is responsible for the personal data in an adoption. We store:</p>
                            <ul>
                                <li>the cells you adopted (none for a gift without a cell), the amount and when you paid;</li>
                                <li>your name, which we need for our accounts. It is public on the adopt page only if you choose to show it;</li>
                                <li>
                                    the name of the person you give the cells to, if you adopt them as a gift. It is on the diploma,
                                    and public on the adopt page only if you choose to show it. It is not part of our accounts;
                                </li>
                                <li>your email, if you gave it. It is never shown on the page;</li>
                                <li>the payment reference and payment status from Vipps;</li>
                                <li>a scrambled form of your IP address, only used to stop one person from holding too many cells at once.</li>
                            </ul>
                            <p>
                                Vipps does not give us your phone number, address, card or bank details. We use the data to show your
                                cells, keep our accounts, answer you, and, if you gave your email, to thank you and send you news about
                                the car. Your name, your email if you gave it, the amount and the cells are also listed in our accounts,
                                which only the people who keep them can see. We do not sell or share the data. Vipps MobilePay handles
                                the payment under its own terms.
                            </p>
                            <p>
                                Payment records, with your name, are kept as long as the accounting rules require. You can ask us at {email}
                                at any time to see or correct your data, to take your name off the page or to delete your email. The
                                person who got cells as a gift can ask us the same about their name. If you think we handle your data
                                wrongly, you can complain to Datatilsynet.
                            </p>
                        </section>
                    </article>
                </Content>
            </Layout>
        </>
    );
}
