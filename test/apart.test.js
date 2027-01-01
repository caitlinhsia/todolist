// One long run of thoughts, pulled apart.
const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js');
const of = (x, ...want) => assert.deepEqual(L.apart(x), want.length ? want : [x], x);

test('a run of thoughts is split where each one starts', () => {
  of('math hw and call mom and also i need to email mr lee about the lab', 'math hw', 'call mom', 'email mr lee about the lab');
  of('ok so i have to do the essay due friday then study for bio quiz tmr oh and buy milk', 'do the essay due friday', 'study for bio quiz tmr', 'buy milk');
  of('um i need to clean my room, do laundry, finish the lab report by thurs, and text sam', 'clean my room', 'do laundry', 'finish the lab report by thurs', 'text sam');
  of('essay due fri plus bio lab plus i gotta call the dentist', 'essay due fri', 'bio lab', 'call the dentist');
  of('groceries, gym, essay, call mom', 'groceries', 'gym', 'essay', 'call mom');
  of('1. essay 2. quiz 3. gym', 'essay', 'quiz', 'gym');
  of('pay rent. call bank. need stamps', 'pay rent', 'call bank', 'need stamps');
});
test('one thing stays one thing', () => {
  for (const x of ['call mom, dad and grandma', 'wash and fold laundry', 'buy milk and eggs and bread', 'buy milk, eggs, bread', 'mac and cheese for dinner', 'watch pride and prejudice', 'email dr. lee and mr. mon', 'dinner friday, march 3, 2027 with sam', 'i should also call mom', 'wait until then to buy it', 'cancel disney plus', 'lab, 3pm', 'study french and spanish for the test on monday', 'so tired today']) of(x);
  assert.deepEqual(L.apart(''), []);
});

test('things with a day of their own are pulled apart', () => {
  of('ok so i need to email mr lee about the quiz and buy poster board also call grandma tmr at 5 and the essay is due fri and wash my gym clothes', 'email mr lee about the quiz', 'buy poster board', 'call grandma tmr at 5', 'the essay is due fri', 'wash my gym clothes');
  of('math hw due tmr english essay due fri and science quiz on wed', 'math hw due tmr', 'english essay due fri', 'science quiz on wed');
  of('history test is tues and math test is wed', 'history test is tues', 'math test is wed');
  for (const x of ['swim tues and thurs 4pm', 'meet sam mon at 5 and wed at 6', 'essay is due friday and it needs sources', 'call mom fri and dad sat', 'pills 8am and 8pm', 'essay due fri at 5 or due sat']) of(x);
});
test('"history test is tues" is called "history test"', () => {
  const W = require('../when.js'), p = x => { const r = W.parse(x, new Date(2027, 0, 4, 9).getTime(), {}); return `${r.text} ${r.due}`; };
  assert.equal(p('history test is tues'), 'history test 2027-01-05'); assert.equal(p('see what it is fri'), 'see what it is 2027-01-08'); assert.equal(p('see where the gym is'), 'see where the gym is ');
});
