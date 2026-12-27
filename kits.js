// Ready-made small steps for common jobs, so breaking one down takes a tap instead of thinking.
// No page code in here, so it can be tested with `node --test`.
(root => {
  // [what it sounds like, steps, whether it's long]. The first that fits wins, so the narrower ones come first.
  const KITS = [
    [/\b(?:clean|tidy|scrub|wash)\b.*\b(?:bathroom|toilet|shower|bathtub)\b/, ['Clear things off the sink', 'Spray the sink, shower and toilet', 'Wipe the mirror and sink', 'Scrub the shower', 'Scrub the toilet', 'Empty the trash'], true],
    [/\b(?:clean|tidy)\b.*\b(?:kitchen|counters?)\b/, ['Put the dishes by the sink', 'Put food away', 'Wash the dishes, or load the dishwasher', 'Wipe the counters', 'Take the trash out'], true],
    [/\b(?:clean|tidy)\b.*\b(?:desk|table)\b/, ['Take cups and trash away', 'Put all the papers in one pile', 'Put pens and cables back', 'Wipe the top', 'Go through the pile']],
    [/\b(?:clean|tidy|declutter)\b(?!.*\b(?:inbox|emails?|files?|photos|car|code)\b).*\b(?:rooms?|bedroom|house|flat|apartment|floor|living room|dorm|up\s*$)(?![\w-])/, ['Put trash in a bag', 'Put clothes in the basket', 'Take dishes to the kitchen', 'Put away what’s on the floor', 'Make the bed'], true],
    [/\b(?:laundry|wash(?:ing)? (?:my |the )?clothes)\b/, ['Gather the clothes', 'Start the wash', 'Set a reminder for when it’s done', 'Move them to dry', 'Fold them', 'Put them away']],
    [/\b(?:dishes|washing[- ]up|dishwasher)\b/, ['Put away what’s dry', 'Stack by the sink', 'Do cups and glasses', 'Do plates and silverware', 'Do pans', 'Wipe the sink']],
    // Not reporting something, a report card, or only handing one in.
    [/^(?!\s*(?:print|submit|send|sign|e-?mail|hand in|turn in|return|pick up|read|report|grade)\b).*(?:\bessay\b|\b(?:write|finish|start|draft|do|work on)\b.*\b(?:paper|report)\b(?! card)|\b(?:book|lab|field|science|history|research|project|weekly|monthly|final|school) report\b(?! card))/, ['Open a blank page and write the title', 'Read the question again', 'List three points, badly', 'Write a messy first paragraph', 'Write the rest, still messy', 'Read it once and fix what stands out'], true],
    [/\b(?:study|revise|revision)\b/, ['Get the notes out', 'Pick one topic', 'Read one page', 'Say it back without looking', 'Try three questions']],
    [/\b(?:homework|worksheet|problem set)\b/, ['Get it out, with a pen', 'Read the first question', 'Do the easiest one', 'Do the next one', 'Check your name is on it']],
    [/\b(?:pack|packing)\b/, ['Get the bag out', 'Clothes', 'Toothbrush and medicine', 'Chargers', 'Keys, wallet and tickets']],
    [/\b(?:groceries|grocery|food shop(?:ping)?)\b/, ['Look in the fridge', 'Write down five things', 'Get bags', 'Go', 'Put the cold things away']],
    [/\b(?:call|phone|ring)\b.*\b(?:doctor|dentist|clinic|vet|bank|insurance|school|office|landlord)\b|\bbook\b.*\b(?:appointment|doctor|dentist)\b/, ['Find the number', 'Write one line to say first', 'Find two times that suit you', 'Call', 'Put the date in your calendar']],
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
