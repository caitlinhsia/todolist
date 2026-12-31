const test = require('node:test'), assert = require('node:assert');
const K = require('../kits.js'), first = t => K.find(t)?.[0];

test('school work has ready-made steps that fit it', () => {
  for (const [start, ...said] of [
    ['Get it out, with a pen', 'math hw', 'spanish homework', 'math p. 45 #1-20'],
    ['Find out what’s on it', 'bio test', 'study for bio test', 'vocab quiz', 'ap bio exam', 'finals'],
    ['Get it out, with something to mark your place', 'read chapter 4', 'finish reading gatsby'],
    ['Read what it asks for', 'science project', 'history presentation', 'final project'],
    ['Open a blank page and write the title', 'history report', 'write final paper'],
    ['Open the form', 'college app'], ['Get it out and set up', 'practice piano'], ['Get the box out', 'pack lunch'], ['Open it', 'proofread my essay', 'fill out fafsa', 'renew passport'], ['Open the question', 'discussion post for english'],
    ['Open a blank page and write the title', 'research paper'], ['Open the last one, or a blank page', 'write cover letter', 'update resume'], ['Find the number', 'make a doctor appointment'], ['Find it, and what it came in', 'return package'], ['Pick something easy', 'make dinner'], ['Put it all on the bed', 'fold laundry'],
    ['Open your notes from the lab', 'finish lab writeup', 'write lab conclusion', 'lab report'], ['Say the main point in one line', 'practice speech', 'write my graduation speech'], ['Pick five', 'memorize spanish vocab', 'learn my lines', 'memorize the formulas'], ['Phone away, timer out', 'sat practice test', 'do a practice exam'],
    ['Get it out, with a pen', 'annotate the poem', 'analyze the article'], ['Get it open, with your notes', 'watch lecture 4', 'take notes on video'], ['Open it and run it', 'code the login page', 'debug my program'], ['Take everything out', 'organize backpack', 'clean out my locker'], ['Put the clothes on', 'go to the gym', 'gym', 'workout'],
    ['Find the bill', 'pay phone bill', 'pay rent'], ['Pick a day and a place', 'plan birthday party'], ['Find out what’s on it', 'vocab quiz', 'study for spelling test']
  ]) for (const x of said) assert.equal(first(x), start, x);
});

test('the bigger jobs at school have steps of their own', () => {
  for (const [start, ...said] of [
    ['Look up what’s missing', 'catch up on missing work', 'catch up on math', 'make up missing assignments', 'makeup homework'], ['Read the rules and the due date', 'science fair project'], ['Open a blank page and paste your links', 'annotated bibliography', 'works cited page'],
    ['Read the question twice', 'history dbq', 'apush leq'], ['Write your side in one line', 'debate speech', 'prep for debate'], ['Put all the clips in one place', 'edit video'], ['Put them all in one place', 'organize notes'], ['Write three things they like', 'birthday gift for mom', 'present for dad'],
    ['Phone down', 'get ready for school'], ['Find the page', 'sign up for sat'], ['Open the form', 'college applications', 'finish common app'], ['Open a new email', 'email teacher about missing work']
  ]) for (const x of said) assert.equal(first(x), start, x);
  for (const x of ['catch up with sam', 'work late', 'late fee', 'do my makeup', 'submit missing work', 'go to science fair', 'buy science fair board', 'send bibliography to group', 'debate club', 'debate whether to go', 'make video call', 'video games', 'present for class', 'get ready for party', 'sign up sheet']) assert.equal(first(x), undefined, x);
});

test('one email is written, a pile of them is gone through', () => {
  for (const x of ['email mr lee', 'send an email to mom', 'reply to dads email']) assert.equal(first(x), 'Open a new email', x);
  for (const x of ['emails', 'check email', 'clear inbox', 'reply to emails']) assert.equal(first(x), 'Open your email', x);
});

test('nothing is offered where the steps would be wrong', () => {
  for (const x of ['take covid test', 'test the smoke alarm', 'read to my brother', 'print slides', 'watch presentation', 'delete app', 'bread', 'practice', 'return library book', 'buy laundry detergent', 'study group', 'make lunch plans', 'check report card', 'check essay grade', 'resume guitar lessons', 'research paper towels','group project meeting', 'submit lab report', 'buy gym shoes', 'gym membership refund', 'speech therapy', 'pay attention', 'code of conduct', 'learn to drive', 'lines', 'ask about party plans', 'print lab report', 'buy bag', 'review dates for trip', 'code red drill', 'practice act', 'do words with friends', 'finish lesson plan', 'code review for sam', 'plan party outfit', 'take the practice test back']) assert.equal(K.find(x), null, x);
});

test('every step is short enough to read at a glance', () => {
  for (const [, steps] of K.KITS) { assert.ok(steps.length >= 4 && steps.length <= 6); for (const x of steps) assert.ok(x.length <= 50, x); }
});
