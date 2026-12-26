// A small picture for a to-do, chosen from its own words, so a list can be scanned without reading. Nothing to pick: no match and no topic, no picture.
(root => {
  // Whole words, each in one place only.
  const WORDS = {
    phone: 'call calling phone facetime voicemail',
    pill: 'pill pills medicine medication meds prescription pharmacy vitamins vitamin',
    tooth: 'dentist dental orthodontist teeth tooth braces floss',
    heart: 'doctor doctors gp therapy therapist hospital clinic vaccine physio',
    gift: 'gift gifts present birthday bday card wrap',
    flask: 'science biology chemistry physics lab experiment',
    sums: 'math maths algebra geometry calculus statistics stats sums equations',
    globe: 'geography history spanish french german japanese chinese mandarin language languages duolingo',
    paw: 'dog dogs cat cats vet pet pets hamster rabbit litter',
    plant: 'garden plant plants weed weeds mow lawn flowers',
    dumbbell: 'gym workout exercise run running jog swim swimming yoga stretch football soccer basketball tennis practice training',
    shirt: 'laundry washing clothes iron ironing uniform shirt fold dry-cleaning dressed pyjamas pajamas shoes socks',
    basket: 'groceries grocery shop shopping buy supermarket',
    pot: 'cook cooking dinner lunch breakfast meal recipe bake baking food eat snack',
    broom: 'clean cleaning tidy hoover vacuum sweep mop dust dishes bins bin trash rubbish recycling declutter',
    bag: 'pack packing backpack bag suitcase luggage',
    coin: 'pay bill bills rent money bank budget tax taxes invoice refund insurance',
    tool: 'fix repair mend tyre tire bike car mechanic install assemble replace',
    plane: 'flight flights trip holiday vacation travel passport visa hotel airport train',
    note: 'piano guitar violin drums music song sing choir band',
    brush: 'art draw drawing paint painting sketch poster design',
    mail: 'email emails mail reply text message letter post parcel package',
    book: 'read reading book books chapter library novel',
    pen: 'essay write writing homework assignment coursework worksheet notes report application apply form english journal',
    cap: 'study revise revision exam test quiz class school college uni university lecture project presentation',
    people: 'meet meeting friend friends party visit interview mum mom dad grandma grandad family',
    screen: 'computer laptop website online code coding backup upload download password research',
    bed: 'sleep bed nap bedtime',
    glass: 'drink glass tea coffee',
    drop: 'wash shower bath',
    lamp: 'lights lamp bulb'
  };
  const DRAW = {
    phone: '<path d="M6 4h3l1.500 4.500-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z"/>',
    pill: '<path d="M5.500 12.500l7-7a4.200 4.200 0 0 1 6 6l-7 7a4.200 4.200 0 0 1-6-6zM9 9l6 6"/>',
    tooth: '<path d="M12 6c-2-1.500-6-2-6.500 2-.4 3 1.200 4 1.500 7 .3 2.500.6 5 2 5 1.700 0 1.300-5 3-5s1.300 5 3 5c1.400 0 1.700-2.500 2-5 .3-3 1.900-4 1.500-7C18 4 14 4.500 12 6z"/>',
    heart: '<path d="M12 20s-7.500-4.600-7.500-10A4 4 0 0 1 12 7.600 4 4 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>',
    gift: '<path d="M4.500 9h15v4h-15zM6 13h12v7H6zM12 9v11M12 9S7.500 9 7.500 6.500 12 5.500 12 9zM12 9s4.500 0 4.500-2.500S12 5.500 12 9z"/>',
    flask: '<path d="M9 4h6M10 4v6l-5 8.500A1 1 0 0 0 6 20h12a1 1 0 0 0 1-1.500L14 10V4M7.500 15h9"/>',
    sums: '<path d="M4.500 8h6M7.500 5v6M14 8h5.500M5.500 14l4 4M9.500 14l-4 4M14 14.500h5.500M14 18h5.500"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16"/>',
    paw: '<path d="M12 12c-3 0-5.500 3-5 5.500.6 2.500 3 1 5 1s4.400 1.500 5-1C17.500 15 15 12 12 12z"/><path d="M5 11v.5M9 6.500V7M15 6.500V7M19 11v.5" stroke-width="3.200"/>',
    plant: '<path d="M12 20v-9M12 14c0-4-3-6-7-6 0 4 3 6 7 6zM12 11c0-4 3-6 7-6 0 4-3 6-7 6zM8 20h8"/>',
    dumbbell: '<path d="M8.500 12h7M8.500 7v10M5.500 9v6M15.500 7v10M18.500 9v6"/>',
    shirt: '<path d="M9 4.500L4 7.500l1.800 3.500L8 10v9.500h8V10l2.200 1L20 7.500l-5-3a3 3 0 0 1-6 0z"/>',
    basket: '<path d="M4 10h16l-2 9.500H6zM8 10l3-5.500M16 10l-3-5.500"/>',
    pot: '<path d="M5.500 10h13v7a2.500 2.500 0 0 1-2.500 2.500H8A2.500 2.500 0 0 1 5.500 17zM3 12h2.500M18.500 12H21M9.500 7V4.500M14.500 7V4.500"/>',
    broom: '<path d="M18.500 4.500L12 12M9 10.500l5 4.500-3 5-7.500-2.500zM8 18.500l1.500-2"/>',
    bag: '<path d="M6 11a6 6 0 0 1 12 0v9H6zM9.500 5.500V4h5v1.500M9 14.500h6V20"/>',
    coin: '<path d="M4 7h16v10H4z"/><circle cx="12" cy="12" r="2.200"/><path d="M7 10v.1M17 14v.1"/>',
    tool: '<path d="M19.500 8.500a4.500 4.500 0 0 1-6 4L7.500 19a2 2 0 0 1-3-3L11 10a4.500 4.500 0 0 1 5.500-5.800L14 7l3 3z"/>',
    plane: '<path d="M20 4L4 10.500l5.500 3L20 4zM20 4l-6 16-4.500-6.500"/>',
    note: '<path d="M9.500 17V6l9-1.500v11"/><circle cx="7" cy="17" r="2.500"/><circle cx="16" cy="15.500" r="2.500"/>',
    brush: '<path d="M19.500 4.500L11 13M11 13c2 1 2 3 .5 4.500S7 20 4.500 19c1.500-1 1-2.500 2-4.500S9.500 12 11 13z"/>',
    mail: '<path d="M4 6.500h16v11H4zM4 7l8 6 8-6"/>',
    book: '<path d="M12 7c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5.500C17 5 14 5.500 12 7zM12 7v12.500"/>',
    pen: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3"/>',
    cap: '<path d="M2.500 9.500L12 5l9.500 4.500L12 14zM6.500 11.500V16c3 2.500 8 2.500 11 0v-4.500"/>',
    people: '<circle cx="9" cy="8.500" r="3"/><path d="M3.500 19a5.500 5.500 0 0 1 11 0M15.500 6a3 3 0 0 1 0 5.500M17 14a5.500 5.500 0 0 1 3.500 5"/>',
    screen: '<path d="M5 5.500h14v10H5zM3 19h18"/>',
    bed: '<path d="M18.500 14A7.500 7.500 0 1 1 10 5.500a6 6 0 0 0 8.500 8.500z"/>',
    glass: '<path d="M6.500 4.500h11L16 19.500H8zM7.300 11c2-1.200 3.200 1 5 0s2.600-.8 4.400 0"/>',
    drop: '<path d="M12 4c3.500 4.200 5.500 7 5.500 9.800a5.500 5.500 0 0 1-11 0C6.500 11 8.500 8.200 12 4zM9.500 14a2.700 2.700 0 0 0 2.500 2.700"/>',
    lamp: '<path d="M9 16.500c0-2-2.500-3.200-2.500-6.500a5.500 5.500 0 0 1 11 0c0 3.300-2.500 4.500-2.500 6.500zM10 20h4"/>'
  };
  const by = new Map();
  for (const [k, words] of Object.entries(WORDS)) for (const w of words.split(' ')) if (!by.has(w)) by.set(w, k);
  // The name of the picture for some words, or ''. The first word that has one wins, because to-dos start with what you do.
  function pictureOf(text) {
    const words = String(text).toLowerCase().replace(/['’]s?\b/g, '').match(/[\p{L}-]+/gu) || [];
    if (words[0] === 'book') words.shift(); // “Book a haircut” isn't reading
    if (words.length < 4 && words.at(-1) === 'water') return 'glass'; // “Get water”, but not “Water the plants”
    return by.get(words.find(w => by.has(w))) || '';
  }
  // The first of these words to have a picture gives it: a to-do's own, then its topic's. With a topic but no picture, the
  // topic's first letter stands in. colour is the topic's number on the map, so the same colour means the same thing in both.
  function draw(text, topic = '', colour) {
    const k = pictureOf(text) || pictureOf(topic), letter = k ? '' : (String(topic).match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase();
    return k || letter ? `<svg class="pic${topic && Number.isInteger(colour) ? ` map-c${colour}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${k ? DRAW[k] : `<text x="12" y="19" text-anchor="middle">${letter}</text>`}</svg>` : '';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { pictureOf, draw, WORDS, DRAW };
  else root.Pictures = { draw };
})(globalThis);
