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
