// Ready-made small steps for common jobs, so breaking one down takes a tap instead of thinking.
// No page code in here, so it can be tested with `node --test`.
(root => {
  // [what it sounds like, steps, whether it's long]. The first that fits wins, so the narrower ones come first.
  const KITS = [
    // Before the ones for writing: reading through what's already written.
    [/^\s*(?:proof-?read|edit|revise|check)\s+(?:\S+\s+){0,3}(?:essay|paper|report|draft|letter|resume|résumé|cv)\b(?!\s+(?:cards?|grades?|picks?|scores?|towels?))/, ['Open it', 'Read it out loud, once', 'Fix what sounded odd', 'Check names and dates', 'Save it']],
    [/^(?!\s*(?:print|submit|send|read)\b).*(?:\bcover letter|\b(?:write|update|fix|finish|start|make|do)\b.*\b(?:resume|résumé|cv)\b)/, ['Open the last one, or a blank page', 'Write the job at the top', 'List three things you’ve done', 'Turn each into one sentence', 'Read it once', 'Save it with your name']],
    [/\bdiscussion (?:post|board|reply|response)s?\b/, ['Open the question', 'Write one thing you think', 'Add why, or an example', 'Reply to one other person', 'Post it']],
    [/\b(?:clean|tidy|scrub|wash)\b.*\b(?:bathroom|toilet|shower|bathtub)\b/, ['Clear things off the sink', 'Spray the sink, shower and toilet', 'Wipe the mirror and sink', 'Scrub the shower', 'Scrub the toilet', 'Empty the trash'], true],
    [/\b(?:clean|tidy)\b.*\b(?:kitchen|counters?)\b/, ['Put the dishes by the sink', 'Put food away', 'Wash the dishes, or load the dishwasher', 'Wipe the counters', 'Take the trash out'], true],
    [/\b(?:clean|tidy)\b.*\b(?:desk|table)\b/, ['Take cups and trash away', 'Put all the papers in one pile', 'Put pens and cables back', 'Wipe the top', 'Go through the pile']],
    [/\b(?:clean|tidy|declutter)\b(?!.*\b(?:inbox|emails?|files?|photos|car|code)\b).*\b(?:rooms?|bedroom|house|flat|apartment|floor|living room|dorm|up\s*$)(?![\w-])/, ['Put trash in a bag', 'Put clothes in the basket', 'Take dishes to the kitchen', 'Put away what’s on the floor', 'Make the bed'], true],
    [/^(?!\s*(?:buy|get|order|pick up|fold)\b).*\b(?:laundry|wash(?:ing)? (?:my |the )?clothes)\b/, ['Gather the clothes', 'Start the wash', 'Set a reminder for when it’s done', 'Move them to dry', 'Fold them', 'Put them away']],
    [/^\s*(?:fold|put away)\s+(?:my\s+|the\s+)?(?:laundry|clothes|washing)\b/, ['Put it all on the bed', 'Fold the big things', 'Pair the socks', 'Put one pile away', 'Put the rest away']],
    [/^(?!\s*(?:buy|order)\b).*\b(?:dishes|washing[- ]up|dishwasher)\b/, ['Put away what’s dry', 'Stack by the sink', 'Do cups and glasses', 'Do plates and silverware', 'Do pans', 'Wipe the sink']],
    // Not reporting something, a report card, or only handing one in.
    [/^(?!\s*(?:print|submit|send|sign|e-?mail|hand in|turn in|return|pick up|read|report|grade)\b).*(?:\bessay\b(?!\s+(?:grade|score)s?\b)|\b(?:write|finish|start|draft|do|work on)\b.*\b(?:paper|report)\b(?! card)|\b(?:research|term|final) paper\b(?! towels?)|\b(?:book|lab|field|science|history|research|project|weekly|monthly|final|school) report\b(?! card))/, ['Open a blank page and write the title', 'Read the question again', 'List three points, badly', 'Write a messy first paragraph', 'Write the rest, still messy', 'Read it once and fix what stands out'], true],
    // A paper to write goes above. These are the ones to show.
    [/^(?!\s*(?:print|submit|send|sign|hand in|turn in|return|pick up|watch|see|go to|buy)\b).*(?:\b(?:presentation|slides|slideshow|powerpoint|poster)\b|\b(?:school|science|history|english|math|art|group|class|final) project\b)/, ['Read what it asks for', 'Write down three things to show', 'Find one fact or picture for each', 'Make a rough version', 'Fix the part that bothers you most', 'Practice it once out loud']],
    [/\b(?:apply|application|college app|scholarship)\b/, ['Open the form', 'Fill in the easy boxes', 'List what else it asks for', 'Answer one question roughly', 'Read it through', 'Send it']],
    [/\bflash ?cards\b/, ['Get the notes out', 'Make five cards', 'Go through them once', 'Put the hard ones in a pile', 'Go through that pile again']],
    // Learning for one, not taking it, or booking it.
    [/^(?!\s*(?:take|sit|print|sign|return|book|buy|grade|schedule|sign up|register)\b).*\b(?:math|maths|algebra|geometry|calc(?:ulus)?|bio(?:logy)?|chem(?:istry)?|physics|science|history|english|spanish|french|vocab|spelling|ap|sat|act|driving|final|unit|chapter)\b.*\b(?:test|quiz|exam|midterm|final)s?\b|\bfinals\b/, ['Find out what’s on it', 'Get the notes out', 'Pick the part you know least', 'Read one page', 'Say it back without looking', 'Try three questions']],
    [/\b(?:study|revise|revision)\b(?!\s+(?:group|abroad|room|hall|lamp|guide|session with))/, ['Get the notes out', 'Pick one topic', 'Read one page', 'Say it back without looking', 'Try three questions']],
    [/\b(?:homework|hw|worksheets?|problem set|(?:math|maths|algebra|geometry|calc|physics|chem) (?:problems|p\.|pg|page|#))/, ['Get it out, with a pen', 'Read the first question', 'Do the easiest one', 'Do the next one', 'Check your name is on it']],
    [/^\s*(?:finish\s+|start\s+)?read(?:ing)?\b(?!.*\b(?:to|meter|e-?mails?|messages?|texts?)\b)/, ['Get it out, with something to mark your place', 'Read the headings and pictures', 'Read one page', 'Say what it was about', 'Read to the next stopping place']],
    [/^\s*practi[cs]e\s+(?:the\s+|my\s+)?(?:piano|guitar|violin|viola|cello|flute|clarinet|sax(?:ophone)?|trumpet|trombone|drums|ukulele|harp|oboe|bass|singing|instrument|music|scales|song)\b/, ['Get it out and set up', 'Play something easy', 'Play the hard part slowly, three times', 'Play it all the way through', 'Put it away']],
    [/\bpack(?:ing)?\b.*\b(?:lunch(?:es)?|snacks?|food)\b/, ['Get the box out', 'Main thing', 'Something crunchy or fruit', 'A drink', 'Put it by your bag']],
    [/\bpack(?:ing)?\b.*\b(?:school|back ?pack|book ?bag|school ?bag|gym bag)\b/, ['Get the bag out', 'Take out what you don’t need', 'Put in what’s for tomorrow', 'Charger, water and keys', 'Put it by the door']],
    [/\b(?:pack|packing)\b/, ['Get the bag out', 'Clothes', 'Toothbrush and medicine', 'Chargers', 'Keys, wallet and tickets']],
    [/\b(?:groceries|grocery|food shop(?:ping)?)\b/, ['Look in the fridge', 'Write down five things', 'Get bags', 'Go', 'Put the cold things away']],
    [/\b(?:call|phone|ring)\b.*\b(?:doctor|dentist|clinic|vet|bank|insurance|school|office|landlord)\b|\b(?:book|make|schedule)\b.*\b(?:appointments?|appt|doctor|dentist)\b/, ['Find the number', 'Write one line to say first', 'Find two times that suit you', 'Call', 'Put the date in your calendar']],
    [/\b(?:return|send back|mail|ship|post)\s+(?:\S+\s+){0,2}(?:package|parcel|order|shoes|clothes|amazon)\b/, ['Find it, and what it came in', 'Get the label or code', 'Pack it and tape it', 'Put it by the door', 'Drop it off']],
    [/\b(?:fill (?:out|in)|complete|do)\b.*\b(?:forms?|paperwork|fafsa|survey)\b|\brenew\b.*\b(?:passport|licen[cs]e|id|visa|registration)\b|\bfafsa\b/, ['Open it', 'List what it asks for', 'Find those things', 'Fill in the easy parts', 'Fill in the rest', 'Check it and send it']],
    [/^\s*(?:cook|make|prep)\s+(?:some\s+|the\s+)?(?:breakfast|lunch|dinner|supper|food)\b(?!\s+(?:reservations?|plans?|date))/, ['Pick something easy', 'Get everything out', 'Wash and cut', 'Cook it', 'Eat, then rinse the pan']],
    [/\bthank[- ]you (?:notes?|cards?|letters?)\b/, ['List who to thank', 'Get the cards and a pen', 'Write the easiest one', 'Write one more', 'Put names on the envelopes']],
    // Writing one, not going through a pile of them.
    [/^\s*(?:(?:send|write|reply to)\s+(?:an?\s+|the\s+|my\s+)?(?:[a-z.’']+\s+){0,2}e-?mail\b|e-?mail\s+(?!inbox)\S)/, ['Open a new email', 'Write what you need in one line', 'Add a hello and your name', 'Read it once', 'Send it']],
    [/\b(?:e-?mails?|inbox)\b/, ['Open your email', 'Delete what’s clearly nothing', 'Answer the quickest one', 'Answer the one that matters most', 'Close it']]
  ];
  const kit = text => { const t = ` ${String(text).toLowerCase()} `; return KITS.find(([like]) => like.test(t)); };
  const find = text => kit(text)?.[1] || null;
  // Only for a job too big to see the start of. The rest can still be broken down by hand.
  const long = text => { const k = kit(text); return k?.[2] ? k[1] : null; };
  const api = { KITS, find, long };
  root.Kits = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
