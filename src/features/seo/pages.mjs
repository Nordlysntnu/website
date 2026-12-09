// The title and description of every page, for search results and shared links (#208, #213).
// All the wording is in this file so Marketing can check it in one place.
// Rules (tests/seo.test.mjs checks them): every title is unique and says "Nordlys NTNU", and every
// description is 70-160 characters and says what the page really shows. The site is in English, but
// Norwegian search words (solcellebil, solcellebil-lag) are worked in where they fit.
// Pages with `robots` are kept out of search engines: they get no canonical address and no share card.

// The picture shown when a page is shared, unless the page has its own: Lumholtz at Dragvoll.
export const DEFAULT_IMAGE = { url: '/blog/dragvoll1.jpg', width: 2048, height: 1365, alt: 'Lumholtz, the solar race car of Nordlys NTNU, at Dragvoll' };
const TEAM_IMAGE = { url: '/members/group-photos/compressed/P2026_Group.jpg', width: 5198, height: 3903, alt: 'The Nordlys NTNU team in 2026' };

export const PAGES = {
    '/': {
        title: 'Nordlys NTNU – Norway’s first solar racing team',
        description: 'Nordlys NTNU is Norway’s first solar racing team (Norges første solcellebil-lag): students in Trondheim who build and race the solar car Lumholtz.',
    },
    '/about': {
        title: 'About us · Nordlys NTNU',
        description: 'Who we are: NTNU students who raced the solar car Lumholtz 480 km in Belgium in 2026, and now aim for the World Solar Challenge in Australia in 2027.',
    },
    '/team': {
        title: 'Team · Nordlys NTNU',
        description: 'Meet the NTNU students behind Norway’s first solar racing team: every group, its members and our technical advisors, year by year.',
        image: TEAM_IMAGE,
    },
    '/partners': {
        title: 'Partners · Nordlys NTNU',
        description: 'The sponsors and partners behind Norway’s first solar racing car, from CSEM and Holmefjord to Kongsberg Maritime, and how to become one.',
    },
    '/join': {
        title: 'Join us · Nordlys NTNU',
        description: 'Apply to Nordlys NTNU. Students from every study programme and year are welcome: choose up to three groups and help build our solar car (solcellebil).',
        image: TEAM_IMAGE,
    },
    // The page itself switches to Norwegian for Norwegian browsers; see adopt/text.mjs.
    '/adopt': {
        title: 'Adopt a solar cell · Nordlys NTNU',
        description: 'Adopt a solar cell (adopter en solcelle) on Lumholtz, the solar car of Nordlys NTNU. Choose your cells, give with Vipps or a card and see your name on the car.',
    },
    '/blog': {
        title: 'Blog · Nordlys NTNU',
        description: 'Test days, competitions, events and everyday life in Norway’s first solar racing team.',
    },
    '/terms': {
        title: 'Terms and privacy · Nordlys NTNU',
        description: 'Terms and privacy for adopting a solar cell on the Nordlys NTNU car: how the gift and the Vipps payment work, refunds and how we handle your data.',
    },

    // Kept out of search engines.
    // The diploma's title has the giver's name and language; see adopt/text.mjs.
    '/adopt/diploma': {
        description: 'Your diploma for adopting solar cells on Lumholtz, the solar car of Nordlys NTNU. Print it or save it as a PDF.',
        robots: 'noindex, nofollow',
    },
    '/cv': {
        title: 'CV portal · Nordlys NTNU',
        description: 'Partner login for the Nordlys NTNU CV portal, where our partners find the CVs of our team members.',
        robots: 'noindex, nofollow',
    },
    '/memberlogin': {
        title: 'Member login · Nordlys NTNU',
        description: 'Member login for the Nordlys NTNU CV portal, where team members upload their CVs for our partners.',
        robots: 'noindex, nofollow',
    },
    // An unfinished page for one team group, not linked from the site.
    '/[group]': {
        title: 'Team group · Nordlys NTNU',
        description: 'One of the groups in Nordlys NTNU. See every group and its members on our team page instead.',
        robots: 'noindex',
    },
    '/404': {
        title: 'Page not found · Nordlys NTNU',
        description: 'This page does not exist on the Nordlys NTNU website. Go back to the home page of Norway’s first solar racing team.',
        robots: 'noindex',
    },
};
