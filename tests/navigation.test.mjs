import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const navBar = readFileSync(new URL('../src/features/ui/NavBar.js', import.meta.url), 'utf8');
const footer = readFileSync(new URL('../src/features/ui/Footer.js', import.meta.url), 'utf8');

// The wiki is for members only, so it belongs in the footer, not the top menu (#106, #133).
test('the member wiki is linked from the footer, not the top menu', () => {
  assert.doesNotMatch(navBar, /wiki/i);
  assert.match(footer, /href="https:\/\/wiki\.nordlysntnu\.no"[^>]*>Member wiki/);
});

// "Adopt a solar cell" is linked once adoption is live (#176). The page itself says when it is still closed.
test('the adopt page is in the top menu and the footer', () => {
  assert.match(navBar, /\["Adopt", "\/adopt"\]/);
  assert.match(footer, /\['Adopt a cell', '\/adopt'\]/);
});

// "Support us" goes straight to the box for an amount of your own choice (#240), whose id is the anchor.
test('the front page and the footer link to the gift without a cell', () => {
  const home = readFileSync(new URL('../src/features/home/HomeStory.js', import.meta.url), 'utf8');
  const donation = readFileSync(new URL('../src/features/adopt/Donation.js', import.meta.url), 'utf8');
  assert.match(footer, /\['Support us', '\/adopt#gi'\]/);
  assert.match(home, /href="\/adopt#gi"[^>]*>Support us/);
  assert.match(donation, /export const DONATION_ANCHOR = 'gi'/);
});
