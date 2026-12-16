// The partners page shows this list until a CMS snapshot has partners, and `npm run import:partners` in cms/
// imports it once, with the logo files from ./sponsor-logos (#175). The shown entries are the current sponsors,
// with the tier and link they have in the CMS (#254). Hidden entries are earlier partners, with tier, link and
// text from the page's Git history. Descriptions use blank lines between paragraphs.
export const partnerList = [
    // Current sponsors, shown on the page.
    { name: 'CSEM', tier: 'platinum', link: 'https://www.csem.ch/en/', logo: 'CSEM.svg',
        description: 'Founded in 1984 and headquartered in Neuchâtel, CSEM is an internationally recognized innovation specialist with over 600 employees across six locations in Switzerland and more than 200 registered patents. They develop disruptive technologies with a high societal impact in the fields of precision manufacturing, digitalization, ultra-low-power electronics, optical elements, AI, and sustainable energy. They then transfer these innovations to industry partners in a variety of sectors, including renewable energy, healthcare, watchmaking, and aerospace, or encourage start-up creations.\n\nCSEM is contributing to our cars by integrating AIKOs high-efficiency solar cells into ultra light-weight and flexible solar modules.' },
    { name: 'AIKO', tier: 'platinum', link: 'https://aikosolar.com/', logo: 'Aiko.png' },
    { name: 'SKF', tier: 'gold', link: 'https://skf.com/no', logo: 'SKF.svg' },
    { name: 'Batemo', tier: 'gold', link: 'https://www.batemo.com/', logo: 'Batemo.svg',
        description: 'Batemo is the global technology leader for the development of lithium-ion battery simulation software. They combine the three technological assets of battery modeling, battery parameterization and battery data, which makes their products unique worldwide. They have had hundreds of battery cells in their lab, measured them over the entire operating range, completely disassembled and modeled them.\n\nTogether with Batem we can accurately simulate and predict the performance of our battery modules.' },
    { name: 'Trainor', tier: 'silver', link: 'https://www.trainor.no/', logo: 'Trainor.png' },
    { name: 'IMS', tier: 'silver', link: 'https://imstec.no/', logo: 'IMS.png' },
    { name: 'EDR', tier: 'silver', link: 'https://edrmedeso.com/', logo: 'EDR.png' },
    { name: 'Altium', tier: 'silver', link: 'https://www.altium.com/', logo: 'Altium.png' },
    { name: 'CLEVR', tier: 'silver', link: 'https://www.clevr.com/', logo: 'CLEVR.svg' },

    // Earlier partners, hidden.
    { name: 'Holmefjord', tier: 'platinum', link: 'https://www.holmefjord.no/', logo: 'Holmefjord.png', hidden: true,
        description: 'Founded by Jørgen Holmefjord in 1984, Holmefjord is one of the leading providers of signals cabling in Norway, and deliver cabling and related equipment to various industries, such as communication, electronics, automation, and data centers.\n\nHolmefjord contributes to Nordlys by delivering high-quality cabling that we use to deliver power and signals between different systems within our car.' },
    { name: 'Kongsberg Maritime', tier: 'gold', link: 'https://www.kongsberg.com/maritime/', logo: 'KongsbergMaritime.png', hidden: true },
    { name: '3d-connexions', tier: 'gold', link: 'https://3dconnexion.com/no', logo: '3dconnexion.png', hidden: true },
    { name: 'Melbye', tier: 'silver', link: 'https://melbye.no', logo: 'melbye.png', hidden: true },
    { name: 'IFE', tier: 'silver', link: 'https://ife.no', logo: 'IFE.png', hidden: true },
    { name: 'Tampnet', tier: 'silver', link: 'https://www.tampnet.com/', logo: 'Tampnet.png', hidden: true },
    { name: 'Newtracks', tier: 'silver', link: 'https://www.newtracks.no', logo: 'newtracks.avif', hidden: true },
    { name: 'CNC Consult', tier: 'bronze', link: 'https://cncc.no', logo: 'cncc.png', hidden: true },
    { name: 'Easycomposites', tier: 'other', link: 'https://www.easycomposites.eu', logo: 'Easycomposites.png', hidden: true },
    { name: 'NTNU', tier: 'other', link: 'https://www.ntnu.no', logo: 'NTNU.png', hidden: true },
    { name: 'Ansys', tier: 'other', link: 'https://www.ansys.com/', logo: 'Ansys.png', hidden: true },
    { name: 'ME Racing', tier: 'other', link: 'https://meracing.com', logo: 'meracing.png', hidden: true },
    { name: 'Diab Group', tier: 'other', link: 'https://diabgroup.com', logo: 'Diab_Group.webp', hidden: true },
    { name: 'Alf I. Larsen', tier: 'other', link: 'https://ail.no', logo: 'AIL.png', hidden: true },
    { name: 'Aneo', tier: 'platinum', link: 'http://www.aneo.com', logo: 'Aneo.svg', hidden: true,
        description: 'Sustainability and renewable energy is in focus when Aneo contributes to the global energy transition by enabling the switch from fossil fuels. Aneo is a Nordic renewable group working to provide more renewable energy, electrification and energy efficency. With offices in Trondheim, Oslo, Bergen, Stavanger, Gjøvik and Stockholm, the company develops and implement renewable power projects ranging from industrial solar systems to electrical vehicle charging systems.\n\nAneo is contributing to project 2025 by funding the on-board energy control systems of our solar car. Through their day-to-day expertise, Aneo is helping Nordlys get the most out of our high voltage components, without which the solar car would cease to drive.' },
    { name: 'Bryn Aarflot', tier: 'platinum', link: 'https://baa.no/', logo: 'BrynAarflot.png', hidden: true,
        description: 'Bryn Aarflot specializes in creating value through intellectual property (IP) law in Norway, featuring a team of top-tier patent attorneys and specialized IP lawyers. Recognized as a leading IP firm, they provide full-scale support from the initial ideation to the enforcement of IP rights.\n\nThe firm distinguishes itself by offering a comprehensive range of IP services. As platinum sponsors of Nordlys, Bryn Aarflot extends its commitment to IP value creation through educational workshops, equipping NTNU students with vital skills for their solar race project and professional futures.' },
    { name: 'Easyform', tier: 'platinum', link: 'http://easyform.no/', logo: 'Easyform.png', hidden: true,
        description: 'Easy Form AS was established in 2005 and has developed into a complete advisor and design provider, offering everything from design and engineering services to finished composite products. Easy Form has two of Europe\'s largest 5-axis CNC milling machines for machining large complex surfaces. Among other things, Easy Form is known for having built the first all-electric ferry made of composite materials, capable of transporting hazardous cargo, \'MF Barmøy.\'' },
    { name: 'Rejlers', tier: 'gold', link: 'https://rejlers.no/', logo: 'Rejlers.png', hidden: true },
    { name: 'Freber', tier: 'gold', link: 'https://www.freber.no/', logo: 'Freber.png', hidden: true },
    { name: 'Elprint', tier: 'gold', link: 'https://elprint.no/', logo: 'Elprint.svg', hidden: true },
    { name: 'Prototal', tier: 'silver', link: 'https://www.prototal.no/', logo: 'Prototal.png', hidden: true },
    { name: 'FREJA', tier: 'silver', link: 'https://no.freja.com/', logo: 'FREJA.svg', hidden: true },
    { name: 'InterPersonell', tier: 'bronze', link: 'https://interpersonell.no/', logo: 'InterPersonell.svg', hidden: true },
    { name: 'Biesterfeld', tier: 'bronze', link: 'https://biesterfeld.no/', logo: 'Biesterfeld.png', hidden: true },
    { name: 'Hydro', tier: 'bronze', link: 'https://www.hydro.com/no/no/', logo: 'Hydro.png', hidden: true },
    { name: 'Bredengen', tier: 'bronze', link: 'https://www.bredengen.no/', logo: 'Bredengen.png', hidden: true },
    { name: 'Valvoline', tier: 'bronze', link: 'https://valvoline.no', logo: 'Valvoline.png', hidden: true },
    { name: 'Verktøyboden', tier: 'bronze', link: 'https://verktoyboden.no/', logo: 'Verktøyboden.png', hidden: true },
    { name: 'Kärcher', tier: 'bronze', link: 'https://karcher.com/no', logo: 'Kaercher.png', hidden: true },
    { name: 'Permabond', tier: 'bronze', link: 'https://permabond.no', logo: 'Permabond.png', hidden: true },
    { name: 'Equinor', tier: 'other', link: 'http://www.Equinor.com', logo: 'Equinor.png', hidden: true },
];

/**
 * The list's position of each partner within its tier, in steps of ten so a partner fits between two others.
 * @param {{ tier: string }[]} list
 */
export function partnerOrder(list = partnerList) {
    const seen = {};
    return list.map((partner) => (seen[partner.tier] = (seen[partner.tier] || 0) + 10));
}
