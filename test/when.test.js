const test = require('node:test'), assert = require('node:assert');
const W = require('../when.js');
const now = new Date(2026, 5, 3, 10).getTime(); // Wednesday 3 June 2026
const p = (t, o) => W.parse(t, now, o);
const due = (t, d, text) => { const r = p(t); assert.equal(r.due, d, t); if (text !== undefined) assert.equal(r.text, text, t); return r; };

test('everyday words for days', () => {
  for (const w of ['today', 'tod', 'Today', 'tonight']) due(`math hw ${w}`, '2026-06-03', 'math hw');
  for (const w of ['tomorrow', 'tmr', 'TMR', 'tmrw', 'tommorow']) due(`math hw ${w}`, '2026-06-04', 'math hw');
  for (const w of ['thur', 'thurs', 'thu', 'thursday', 'on thursday', 'by thu', 'due thursday']) due(`math hw ${w}`, '2026-06-04', 'math hw');
  due('tmr call mum', '2026-06-04', 'call mum');
  due('gym wednesday', '2026-06-10', 'gym');
  due('gym sat', '2026-06-06', 'gym');
});
test('next, this and in', () => {
  due('dentist next tuesday', '2026-06-09', 'dentist');
  due('dentist next fri', '2026-06-12');
  due('dentist next week', '2026-06-08');
  due('dentist next month', '2026-07-01');
  due('clean this weekend', '2026-06-06', 'clean');
  due('pay in 3 days', '2026-06-06', 'pay');
  due('pay in 2 weeks', '2026-06-17');
  due('pay in a month', '2026-07-03');
  due('trip day after tomorrow', '2026-06-05', 'trip');
});
test('written dates, always the next one', () => {
  due('exam june 12', '2026-06-12', 'exam');
  due('exam 12 June', '2026-06-12', 'exam');
  due('exam jan 5', '2027-01-05');
  due('exam 6/20', '2026-06-20');
  assert.equal(p('exam 5/7', { dmy: true }).due, '2026-07-05');
  due('rent on the 1st', '2026-07-01', 'rent');
  due('exam 2026-09-01', '2026-09-01');
  due('party feb 30', '', 'party feb 30');
});
test('times', () => {
  const r = due('call mum tmr 5pm', '2026-06-04', 'call mum');
  assert.equal(r.at, '17:00');
  assert.equal(p('call at 5').at, '17:00');
  assert.equal(p('call 9:30 am').due, '2026-06-04', '9:30 has gone today');
  assert.equal(p('call 11am').due, '2026-06-03');
  assert.equal(p('call by 18:15').at, '18:15');
});
test('ordinary words are left alone', () => {
  for (const t of ['call tom', 'buy sun cream', 'the cat sat down', 'read may be fun', 'add 1/2 cup flour', 'march with band', 'watch the daily show', 'p5 code', 'read chapter 5', 'today']) {
    const r = p(t);
    assert.deepEqual([r.text, r.due, r.pri, r.repeat], [t, '', 0, null], t);
  }
  assert.deepEqual([p('SAT prep on sat', { not: ['date'] }).text, p('SAT prep on sat', { not: ['date'] }).due], ['SAT prep on sat', '']);
});
test('priority and topic', () => {
  const r = p('essay p1 #school tmr');
  assert.deepEqual([r.text, r.pri, r.topic, r.due], ['essay', 1, 'school', '2026-06-04']);
  assert.equal(p('essay p4').pri, 0);
  assert.equal(p('essay #my_room').topic, 'my room');
});
test('repeats', () => {
  const r = (t, text, d) => { const x = p(t); assert.equal(W.repeatText(x.repeat), text, t); assert.equal(x.due, d, t); return x; };
  assert.equal(r('water plants every day', 'Every day', '2026-06-03').text, 'water plants');
  assert.equal(r('gym every tue and thu', 'Every Tue, Thu', '2026-06-04').text, 'gym');
  r('gym every tuesday', 'Every Tuesday', '2026-06-09');
  r('school every weekday', 'Every weekday', '2026-06-03');
  r('bins every other week', 'Every other week', '2026-06-03');
  r('nails every 3 weeks', 'Every 3 weeks', '2026-06-03');
  r('rent every 1st', 'Every month', '2026-07-01');
  r('vitamins daily', 'Every day', '2026-06-03');
  assert.equal(p('gym every tue 6pm').at, '18:00');
});
test('the next time skips what was missed', () => {
  const R = t => p('x ' + t).repeat;
  assert.equal(W.next(R('every day'), '2026-05-20', now), '2026-06-04');
  assert.equal(W.next(R('every tue and thu'), '2026-06-02', now), '2026-06-04');
  assert.equal(W.next(R('every other week'), '2026-06-03', now), '2026-06-17');
  assert.equal(W.next(R('every other tuesday'), '2026-06-09', now), '2026-06-23');
  const m = W.repeat({ n: 1, unit: 'month' }, '2027-01-31'), jan = new Date(2027, 0, 31, 9).getTime();
  const feb = W.next(m, '2027-01-31', jan);
  assert.equal(feb, '2027-02-28');
  assert.equal(W.next(m, feb, new Date(2027, 1, 28, 9).getTime()), '2027-03-31');
});
test('a damaged repeat is refused or repaired', () => {
  assert.equal(W.repeat({ unit: 'hour' }), null);
  assert.deepEqual(W.repeat({ n: -2, unit: 'week', days: [9, 1, 1, 'x'] }), { n: 1, unit: 'week', days: [1], on: 0 });
});

test('a day and a plain time in the middle of a sentence', () => {
  // today is Wednesday, June 3, 2026
  for (const [t, text, d, at] of [['dinner fri at 7 with mia', 'dinner with mia', '2026-06-05', '19:00'], ['dinner tomorrow at 7 with mia', 'dinner with mia', '2026-06-04', '19:00'], ['dinner at 7 with mia tomorrow', 'dinner with mia', '2026-06-04', '19:00'], ['soccer every sat at 9 with leo', 'soccer with leo', '2026-06-06', '09:00'],
    ['every weekday 7:30 bus', 'bus', '2026-06-04', '07:30'], ['every day 7:30 reading', 'reading', '2026-06-03', '19:30'], ['every sunday 3:16 verse', '3:16 verse', '2026-06-07', ''],
    ['project due end of july', 'project', '2026-07-31', ''], ['project by the end of june', 'project', '2026-06-30', ''], ['midterms week of june 15', 'midterms week of june 15', '2026-06-15', ''], ['due week of 6/15', 'due week of 6/15', '2026-06-15', ''],
    ['dinner at 7 with mia', 'dinner with mia', '2026-06-03', '19:00'], ['meet leo at 4 for coffee', 'meet leo for coffee', '2026-06-03', '16:00'], ['movie at 9 with dad', 'movie with dad', '2026-06-03', '21:00'], ['movie sat at 9', 'movie', '2026-06-06', '21:00'], ['dinner at 8:30 friday', 'dinner', '2026-06-05', '20:30'], ['dinner at 7', 'dinner', '2026-06-03', '19:00'], ['practice at 9 and lunch', 'practice and lunch', '2026-06-04', '09:00'], ['arrive at 5 for sound check', 'arrive for sound check', '2026-06-03', '17:00'],
    ['call friday at 5 guys', 'call at 5 guys', '2026-06-05', ''], ['look at 3 for ideas friday', 'look at 3 for ideas', '2026-06-05', '']]) assert.deepEqual([p(t).text, p(t).due, p(t).at], [text, d, at], t);
  for (const t of ['look at 3 for ideas', 'buy eggs at 3 for a dollar', 'good at 2 and three times tables', 'lunch at 5 guys', 'jump street at 21 and older', 'free at 5 and under', 'report on the end of march', 'end of may', 'the week of may']) assert.deepEqual([p(t).text, p(t).due, p(t).at], [t, '', ''], t);
});
test('ranges keep their words', () => {
  for (const [t, at] of [['meeting from 5pm to 6pm', '17:00'], ['shift 5pm-6pm', '17:00'], ['shift 5-6pm', '17:00'], ['shift 11-1pm', '11:00']]) assert.deepEqual([p(t).text, p(t).at], [t, at]);
  due('trip june 5 to june 7', '2026-06-05', 'trip june 5 to june 7');
});
test('times in the middle, or before the day', () => {
  for (const [t, text, d, at] of [['call mum at 5 tomorrow', 'call mum', '2026-06-04', '17:00'], ['essay due 5pm', 'essay', '2026-06-03', '17:00'], ['dentist by 5:30', 'dentist', '2026-06-03', '17:30'], ['class at 9:15 room 4', 'class room 4', '2026-06-04', '09:15']])
    assert.deepEqual([p(t).text, p(t).due, p(t).at], [text, d, at], t);
});
test('more ordinary words are left alone', () => {
  for (const t of ['sit in the sun', 'see dr sun', 'put on sun cream', 'plan the weekend trip', 'meet on the 5th floor', 'buy everyday shoes', 'on SAT prep', 'study for SAT', 'daily planner setup']) assert.deepEqual([p(t).text, p(t).due], [t, ''], t);
  due('finish this today', '2026-06-03', 'finish this');
  due('work on this tomorrow', '2026-06-04', 'work on this');
  due('exam 31/12', '2026-12-31', 'exam');
});
test('a repeat whose time has gone today starts with the next one', () => {
  assert.equal(p('pills every day 8am').due, '2026-06-04');
  assert.equal(p('gym every wed 6am').due, '2026-06-10');
  assert.equal(p('pills daily 8pm').due, '2026-06-03');
});
test('finishing after midnight does not skip a day', () => {
  const r = p('x every day').repeat;
  assert.equal(W.next(r, '2026-06-03', new Date(2026, 5, 4, 1).getTime()), '2026-06-04');
  assert.equal(W.next(r, '2026-06-03', new Date(2026, 5, 4, 5).getTime()), '2026-06-05');
});

test('parts of the day set the day, not a time', () => {
  for (const [t, text, d] of [['call mum tomorrow morning', 'call mum', '2026-06-04'], ['tmr evening call mum', 'call mum', '2026-06-04'], ['call mum tomorrow afternoon!', 'call mum!', '2026-06-04'], ['call mum tonight', 'call mum', '2026-06-03'], ['call mum this evening', 'call mum', '2026-06-03'],
    ['book tomorrow evening class', 'book evening class', '2026-06-04'], ['good morning song', 'good morning song', ''], ['learn this morning song', 'learn this morning song', ''], ['tomorrow morning', 'tomorrow morning', '']])
    assert.deepEqual([p(t).text, p(t).due, p(t).at], [text, d, ''], t);
});
test('a part of the day settles am or pm', () => {
  for (const [t, at] of [['call at 8 tonight', '20:00'], ['run at 5 tomorrow morning', '05:00'], ['run tomorrow morning at 6:30', '06:30'], ['call at 8 tomorrow evening', '20:00'], ['call 9am tomorrow morning', '09:00'], ['call at 5 tomorrow', '17:00']]) assert.deepEqual([p(t).text, p(t).at], [t.split(' ')[0], at], t);
});
test('the many ways to say it repeats on a day', () => {
  for (const t of ['every thur', 'every thurs', 'Every Thursday', 'each thur', 'evry thur', 'everythur', 'repeat every thur', 'repeating thur', 'repeats on thursday', 'weekly on thur', 'thursdays', 'on thursdays']) {
    const r = due(`meet w/ caitlin ${t}`, '2026-06-04', 'meet w/ caitlin');
    assert.deepEqual(r.repeat?.days, [4], t);
  }
  assert.deepEqual(p('gym mondays and fridays').repeat.days, [1, 5]);
  assert.deepEqual(p('gym every mon/wed 6pm').repeat.days, [1, 3]);
  assert.equal(W.repeatText(p('gym thur every week').repeat, '2026-06-04'), 'Every Thursday');
  for (const t of ['give each friend a card', 'the everything bagel', 'weekly planner', 'repeat the dose', 'every satellite', 'watch mondays child', 'each sunflower', 'buy each 3 pens', 'everyday shoes']) assert.deepEqual([p(t).repeat, p(t).text], [null, t]);
});
test('more ways people say when', () => {
  const now = new Date(2026, 11, 26, 14).getTime(), p = x => { const { text, due, at, repeat } = W.parse(x, now); return [text, due, at, repeat ? repeat.days.join('') || repeat.unit : '']; };
  assert.deepEqual(p('call mum in 2 hours'), ['call mum', '2026-12-26', '16:00', '']);
  assert.deepEqual(p('check oven in half an hour'), ['check oven', '2026-12-26', '14:30', '']);
  assert.deepEqual(p('text sam in 11 hours'), ['text sam', '2026-12-27', '01:00', '']);
  assert.deepEqual(p('run 5k in 30 min'), ['run 5k in 30 min', '', '', '']);
  assert.deepEqual(p('gym mon wed fri'), ['gym', '2026-12-28', '', '135']);
  assert.deepEqual(p('practice tue thu 4pm'), ['practice', '2026-12-29', '16:00', '24']);
  assert.deepEqual(p('swim mon, wed, and fri'), ['swim', '2026-12-28', '', '135']);
  assert.equal(p('trip fri and sat')[3], '');
  assert.equal(p('movie fri sat')[3], '');
  assert.deepEqual(p('pay bill end of month'), ['pay bill', '2026-12-31', '', '']);
  assert.deepEqual(p('report by the end of the week'), ['report', '2027-01-01', '', '']);
  assert.deepEqual(p('email her eod'), ['email her', '2026-12-26', '', '']);
  assert.deepEqual(p('party sat 7:30pm'), ['party', '2026-12-26', '19:30', '']);
  assert.deepEqual(p('brunch sat 10am'), ['brunch', '2027-01-02', '10:00', '']);
  assert.deepEqual(p('write the end of the story'), ['write the end of the story', '', '', '']);
});
test('how long something takes', () => {
  const now = new Date(2026, 11, 26, 14).getTime(), p = (x, o) => { const { text, long, due, at } = W.parse(x, now, o); return [text, long, due, at]; };
  assert.deepEqual(p('read for 20 min'), ['read', 20, '', '']);
  assert.deepEqual(p('essay 1.5 hours tmr'), ['essay', 90, '2026-12-27', '']);
  assert.deepEqual(p('piano 45m'), ['piano', 45, '', '']);
  assert.deepEqual(p('meet sam at 5 for an hour'), ['meet sam', 60, '2026-12-26', '17:00']);
  assert.deepEqual(p('call mum in 20 min')[1], 0);
  for (const x of ['run 5k in 30 min', 'drink water every 20 min', 'watch the first 10 min', 'drive for 9 hours', '20 min', 'buy 5 m rope']) assert.deepEqual(p(x).slice(0, 2), [x, 0]);
  assert.deepEqual(p('read for 20 min', { not: ['long'] }), ['read for 20 min', 0, '', '']);
});
test('nothing is lost or left half said', () => {
  const now = new Date(2026, 11, 28, 10).getTime(), p = x => { const r = W.parse(x, now); return [r.text, r.due, r.at, r.topic]; };
  assert.deepEqual(p('dentist 5 jan 14:30'), ['dentist', '2027-01-05', '14:30', '']);
  assert.deepEqual(p('dentist 4:30 tomorrow'), ['dentist', '2026-12-29', '16:30', '']);
  assert.deepEqual(p('gym every mon 18:30'), ['gym', '2026-12-28', '18:30', '']);
  assert.deepEqual(p('read 3:16'), ['read 3:16', '', '', '']);
  assert.deepEqual(p('fix bug #42'), ['fix bug #42', '', '', '']);
  assert.deepEqual(p('sums #4maths'), ['sums', '', '', '4maths']);
  for (const x of ['shop sat or sun', 'call today or tomorrow at 5', 'report every second friday', 'club first monday of the month']) assert.deepEqual(p(x), [x, '', '', '']);
  assert.deepEqual(p('tidy or shop sat'), ['tidy or shop', '2027-01-02', '', '']);
  for (const x of ['stretch daily for 10 min', 'stretch daily 10 min']) { const r = W.parse(x, now); assert.deepEqual([r.text, r.repeat?.unit, r.long], ['stretch', 'day', 10]); }
  assert.equal(W.parse('sort the daily 5 news', now).repeat, null);
});
test('said to a phone rather than typed', () => {
  const now = new Date(2026, 11, 26, 10).getTime(), p = x => { const r = W.parse(x, now); return [r.text, r.due, r.at, r.long]; };
  assert.deepEqual(p('Call mum tomorrow at three.'), ['Call mum', '2026-12-27', '15:00', 0]);
  assert.deepEqual(p('Pick up my prescription at half past four'), ['Pick up my prescription', '2026-12-26', '16:30', 0]);
  assert.deepEqual(p('meet Sam at quarter to one tomorrow'), ['meet Sam', '2026-12-27', '12:45', 0]);
  assert.deepEqual(p('Dentist on January fifth at ten thirty a.m.'), ['Dentist', '2027-01-05', '10:30', 0]);
  assert.deepEqual(p('trip on the twenty first of March'), ['trip', '2027-03-21', '', 0]);
  assert.deepEqual(p('essay due on the third'), ['essay', '2027-01-03', '', 0]);
  assert.deepEqual(p('Homework in two days'), ['Homework', '2026-12-28', '', 0]);
  assert.deepEqual(p('Read for twenty five minutes'), ['Read', '', '', 25]);
  assert.deepEqual(p('Remind me to call the dentist on Monday at 9 a.m.'), ['Call the dentist', '2026-12-28', '09:00', 0]);
  assert.deepEqual(p('Add buy milk to my list'), ['Buy milk', '', '', 0]);
  // Numbers that aren't times stay as they were written.
  for (const x of ['read chapter three', 'Buy two tickets', 'the first of many', 'I may first call Sam', 'the one am i forgetting', 'give the ten to twelve pupils a book', 'Buy milk.']) assert.deepEqual(p(x), [x, '', '', 0]);
  assert.equal(p('Set up one on one with Lee at two thirty tomorrow')[0], 'Set up one on one with Lee');
  assert.equal(W.parse('call at three tomorrow', now, { not: ['date'] }).text, 'call at three tomorrow');
});
test('a short day beside a time counts, wherever it is', () => {
  const now = new Date(2026, 11, 28, 10).getTime(), p = x => { const r = W.parse(x, now); return [r.text, r.due, r.at]; };
  assert.deepEqual(p('Essay fri 3pm about bees'), ['Essay about bees', '2027-01-01', '15:00']);
  assert.deepEqual(p('Essay 3pm fri about bees'), ['Essay about bees', '2027-01-01', '15:00']);
  assert.deepEqual(p('wed at 3:30pm dentist'), ['dentist', '2026-12-30', '15:30']);
  assert.equal(p('see mon ami 3pm')[0], 'see mon ami'); assert.equal(p('sit in the sun 3pm')[0], 'sit in the sun'); assert.equal(p('SAT 3pm room 4')[0], 'SAT room 4');
  assert.equal(W.parse('call fri 3pm', now, { not: ['date'] }).text, 'call fri 3pm');
});

test('a part of the day beside a weekday or a repeat', () => {
  const now = new Date(2026, 5, 3, 13, 0).getTime(), read = x => { const r = W.parse(x, now, {}); return [r.text, r.due, r.at, r.repeat ? `${r.repeat.n} ${r.repeat.unit} ${r.repeat.days}` : '']; }; // a Wednesday
  for (const [x, ...want] of [
    ['take meds every morning', 'take meds in the morning', '2026-06-03', '', '1 day '], ['take meds each night', 'take meds at night', '2026-06-03', '', '1 day '], ['stretch every other night', 'stretch at night', '2026-06-03', '', '2 day '],
    ['take meds every morning at 8', 'take meds', '2026-06-04', '08:00', '1 day '], ['read every night at 9', 'read', '2026-06-03', '21:00', '1 day '], ['run every weekday morning', 'run in the morning', '2026-06-03', '', '1 week 1,2,3,4,5'],
    ['trash every sunday night', 'trash at night', '2026-06-07', '', '1 week 0'], ['swim every tue and thu evening', 'swim in the evening', '2026-06-04', '', '1 week 2,4'],
    ['clean room sat morning', 'clean room in the morning', '2026-06-06', '', ''], ['party on friday night!', 'party at night!', '2026-06-05', '', ''], ['call gran sat morning at 6', 'call gran', '2026-06-06', '06:00', ''],
    ['meet sam noon tomorrow', 'meet sam', '2026-06-04', '12:00', ''], ['essay due friday by noon', 'essay', '2026-06-05', '12:00', ''],
    // Left alone: a name, a verb, or two days that can't both be right.
    ['study for the friday night quiz', 'study for the friday night quiz', '', '', ''], ['SAT morning', 'SAT morning', '', '', ''], ['good morning song', 'good morning song', '', '', ''], ['high noon poster', 'high noon poster', '', '', ''], ['every morning', 'every morning', '', '', '']
  ]) assert.deepEqual(read(x), want, x);
});

test('the way students write things down', () => {
  const now = new Date(2026, 5, 3, 13, 0).getTime(), read = x => { const r = W.parse(x, now, {}); return [r.text, r.due, r.at, r.repeat ? `${r.repeat.n} ${r.repeat.unit} ${r.repeat.days}` : '', r.topic]; }; // a Wednesday
  for (const [x, ...want] of [
    // Problem numbers stay. They aren't topics.
    ['math p. 45 #1-20 due tmr', 'math p. 45 #1-20', '2026-06-04', '', '', ''], ['math #3a due tmr', 'math #3a', '2026-06-04', '', '', ''], ['math #1-20 odd #algebra', 'math #1-20 odd', '', '', '', 'algebra'], ['poster #10thgrade', 'poster', '', '', '', '10thgrade'],
    // The day beside a range of hours is the day.
    ['bday party sat 2-5pm', 'bday party 2-5pm', '2026-06-06', '14:00', '', ''], ['work sat from 2 to 5pm', 'work from 2 to 5pm', '2026-06-06', '14:00', '', ''], ['shift sun 9am-1pm', 'shift 9am-1pm', '2026-06-07', '09:00', '', ''],
    ['homework every weeknight', 'homework at night', '2026-06-03', '', '1 week 1,2,3,4,5', ''], ['clean fridge once a week', 'clean fridge', '2026-06-03', '', '1 week ', ''],
    ['workout MWF', 'workout', '2026-06-03', '', '1 week 1,3,5', ''], ['workout m/w/f 6am', 'workout', '2026-06-05', '06:00', '1 week 1,3,5', ''], ['class TTh 10am', 'class', '2026-06-04', '10:00', '1 week 2,4', ''], ['look up mwf', 'look up mwf', '', '', '', ''],
    ['tuesday: essay', 'essay', '2026-06-09', '', '', ''], ['fri - quiz', 'quiz', '2026-06-05', '', '', ''], ['college app - due dec 31', 'college app', '2026-12-31', '', '', ''], ['finish before friday', 'finish', '2026-06-05', '', '', ''],
    // The day before Friday isn't Friday, and neither is after it.
    ['pack day before friday', 'pack day before friday', '', '', '', ''], ['call after friday', 'call after friday', '', '', '', ''], ['monday - friday camp', 'monday - friday camp', '2026-06-08', '', '', '']
  ]) assert.deepEqual(read(x), want, x);
});

test('weeks from a day, midnight, misspelled days and dates before a time', () => {
  const t = new Date(2026, 11, 28, 15, 0).getTime(), p = x => { const r = W.parse(x, t); return [r.text, r.due, r.at]; };
  assert.deepEqual(p('essay due a week from today'), ['essay', '2027-01-04', '']);
  assert.deepEqual(p('2 weeks from friday trip'), ['trip', '2027-01-15', '']);
  assert.deepEqual(p('call a week from tomorrow'), ['call', '2027-01-05', '']);
  assert.deepEqual(p('finish by midnight'), ['finish', '2026-12-28', '23:59']);
  assert.deepEqual(p('essay due friday midnight'), ['essay', '2027-01-01', '23:59']);
  assert.deepEqual(p('midnight snack'), ['midnight snack', '', '']);
  assert.deepEqual(p('in an hour call mom'), ['call mom', '2026-12-28', '16:00']);
  assert.deepEqual(p('quiz wensday'), ['quiz', '2026-12-30', '']);
  assert.deepEqual(p('quiz thrusday 3pm'), ['quiz', '2026-12-31', '15:00']);
  assert.deepEqual(W.parse('gym every wensday', t).repeat.days, [3]);
  assert.deepEqual(p('sign up for the wensday club'), ['sign up for the wensday club', '', '']);
  assert.deepEqual(p('movie tonite'), ['movie', '2026-12-28', '']);
  assert.deepEqual(p('dentist 1/5 2:30'), ['dentist', '2027-01-05', '14:30']);
  assert.deepEqual(p('due 12/31/26 taxes'), ['taxes', '2026-12-31', '']);
  assert.deepEqual(p('add 1/2 cup sugar'), ['add 1/2 cup sugar', '', '']);
});

test('a day that is talked about keeps its place in the words', () => {
  const t = new Date(2026, 11, 28, 15, 0).getTime(), p = x => { const r = W.parse(x, t); return [r.text, r.due]; };
  assert.deepEqual(p('ask if saturday is still on'), ['ask if saturday is still on', '']);
  assert.deepEqual(p('saturday is moms birthday'), ['saturday is moms birthday', '2027-01-02']);
});

test('330pm, @ 3, the last day of the month and on weekends', () => {
  const t = new Date(2026, 11, 28, 10, 0).getTime(), p = x => { const r = W.parse(x, t); return [r.text, r.due, r.at]; };
  assert.deepEqual(p('call at 330pm'), ['call', '2026-12-28', '15:30']);
  assert.deepEqual(p('dentist tomorrow 1130 am'), ['dentist', '2026-12-29', '11:30']);
  assert.deepEqual(p('lab thurs @ 3'), ['lab', '2026-12-31', '15:00']);
  assert.deepEqual(p('call mom @3 tomorrow'), ['call mom', '2026-12-29', '15:00']);
  assert.deepEqual(p('rent last day of the month'), ['rent', '2026-12-31', '']);
  const w = W.parse('vacuum on weekends', t); assert.equal(w.text, 'vacuum'); assert.deepEqual(w.repeat.days, [0, 6]);
  // These aren't times or repeats.
  for (const x of ['buy eggs @ 3', 'read page 330', 'run 400 am I crazy', 'plan the last day of the month party', 'stop working on weekends so much', 'email sam@3dprint.com']) assert.deepEqual(p(x), [x, '', ''], x);
});

test('every first monday, and the last day of every month', () => {
  const t = new Date(2026, 11, 28, 10, 0).getTime(), p = x => W.parse(x, t); // a Monday, the last one of the month
  const run = (r, due, n) => { const out = []; for (let k = 0; k < n; k++) out.push(due = W.next(r, due, W.date(due).getTime() + 432e5)); return out; };
  for (const x of ['club every first monday', 'club every 1st mon', 'club first monday of every month', 'club on the first monday of each month', 'club every first monday of the month', 'club monthly on the first monday']) {
    const r = p(x); assert.deepEqual([r.text, r.due, r.repeat.which, r.repeat.days], ['club', '2027-01-04', 1, [1]], x);
    assert.deepEqual(run(r.repeat, r.due, 3), ['2027-02-01', '2027-03-01', '2027-04-05']); assert.equal(W.repeatText(r.repeat, r.due), 'First Monday of every month');
  }
  let r = p('pay sam every last friday 5pm'); assert.deepEqual([r.text, r.due, r.at], ['pay sam', '2027-01-29', '17:00']); assert.deepEqual(run(r.repeat, r.due, 3), ['2027-02-26', '2027-03-26', '2027-04-30']);
  assert.equal(p('x last monday of every month').due, '2026-12-28');
  for (const x of ['rent every last day of the month', 'rent last day of every month', 'rent on the last day of each month', 'rent end of every month']) {
    r = p(x); assert.deepEqual([r.text, r.due], ['rent', '2026-12-31'], x); assert.deepEqual(run(r.repeat, r.due, 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']); assert.equal(W.repeatText(r.repeat, r.due), 'Last day of every month');
  }
  r = p('club every first monday until march 10'); assert.equal(r.repeat.end, '2027-03-10'); assert.equal(r.repeat.which, 1); assert.equal(W.repeatText(r.repeat, r.due), 'First Monday of every month until Mar 10');
  // Every other one, as before, and things that only sound like it.
  assert.deepEqual(p('call every 2nd monday').repeat, { n: 2, unit: 'week', days: [1], on: 0 });
  assert.equal(p('read every last page').repeat, null); assert.equal(p('first monday back at school').repeat, null);
  // Nothing half right gets through.
  assert.equal(W.repeat({ n: 1, unit: 'month', days: [9], which: 1 }, '2027-01-04').which, undefined); assert.equal(W.repeat({ n: 1, unit: 'week', days: [1], which: 1 }, '2027-01-04').which, undefined);
});

test('said the way people say it', () => {
  const t = new Date(2026, 11, 28, 15, 0).getTime(), p = x => { const r = W.parse(x, t); return [r.text, r.due, r.at]; };
  for (const [x, ...want] of [
    ['Remind me tomorrow at 5 to call mom', 'Call mom', '2026-12-29', '17:00'], ['remind me on friday to pay rent', 'pay rent', '2027-01-01', ''], ['Remind me in 30 minutes to check the oven', 'Check the oven', '2026-12-28', '15:30'],
    ['Can you remind me to water the plants', 'Water the plants', '', ''], ['Set a reminder to take my meds at 8 p.m.', 'Take my meds', '2026-12-28', '20:00'], ['Don’t forget to feed the cat at 6', 'Feed the cat', '2026-12-28', '18:00'], ['I need to finish my essay by Friday', 'Finish my essay', '2027-01-01', ''], ['remember to text grandma', 'text grandma', '', ''],
    ['My essay is due on January 15th', 'My essay', '2027-01-15', ''], ['Submit project no later than Tuesday', 'Submit project', '2026-12-29', ''], ['Study for finals starting Monday', 'Study for finals', '2027-01-04', ''],
    ['essay (due fri)', 'essay', '2027-01-01', ''], ['due friday: essay', 'essay', '2027-01-01', ''], ['tomorrow: laundry, dishes', 'laundry, dishes', '2026-12-29', ''], ['hw due tmr 11:59', 'hw', '2026-12-29', '23:59']
  ]) assert.deepEqual(p(x), want, x);
  // Not a way of saying it: the words themselves.
  for (const x of ['ask who is due next', 'reminder app ideas', 'remind me why to try', 'song (due process)', 'i should', 'remember the milk']) assert.equal(p(x)[0], x, x);
  assert.deepEqual(W.spans('Remind me tomorrow at 5 to call mom', t), [[10, 23]]); assert.deepEqual(W.spans('My essay is due on January 15th', t).at(-1).at(-1), 31);
});

test('a search can ask for a day, a time or a priority', () => {
  const now = new Date(2026, 11, 28, 15).getTime(), f = q => { const a = W.sought(q, now); return a && [a.words, a.from, a.to, a.at, a.pri]; }; // a Monday
  for (const [q, ...want] of [
    ['friday', '', '2027-01-01', '2027-01-01', '', 0], ['fri essay', 'essay', '2027-01-01', '2027-01-01', '', 0], ['dentist tue', 'dentist', '2026-12-29', '2026-12-29', '', 0], ['due jan 4', '', '2027-01-04', '2027-01-04', '', 0],
    ['this week', '', '2026-12-28', '2027-01-03', '', 0], ['next week', '', '2027-01-04', '2027-01-10', '', 0], ['weekend', '', '2027-01-02', '2027-01-03', '', 0], ['january', '', '2027-01-01', '2027-01-31', '', 0], ['overdue', '', '0000-01-01', '2026-12-27', '', 0],
    ['2pm', '', '', '', '14:00', 0], ['tomorrow 2pm', '', '2026-12-29', '2026-12-29', '14:00', 0], ['p1 school', 'school', '', '', '', 1], ['low priority', '', '', '', '', 3], ['no date', '', '', '', '', 0]
  ]) assert.deepEqual(f(q), want, q);
  for (const q of ['', 'sunscreen', 'march band', 'high', '2', 'buy 2 apples', 'every day', 'essay', 'lateral']) assert.equal(f(q), null, q);
  const hit = (q, i) => W.fits({ due: '', at: '', pri: 0, state: 'later', ...i }, W.sought(q, now));
  assert.ok(hit('monday', { due: '2026-12-28' })); assert.ok(hit('monday', { due: '2027-01-04' })); assert.ok(!hit('monday', { due: '2026-12-30' })); assert.ok(!hit('next monday', { due: '2026-12-28' }));
  assert.ok(hit('today', { state: 'today' })); assert.ok(!hit('today', { due: '2026-12-29' })); assert.ok(!hit('friday', {})); assert.ok(hit('no date', {})); assert.ok(!hit('friday p1', { due: '2027-01-01' }));
});

test('a stretch of days or hours is for when it starts, and keeps its words', () => {
  const now = new Date(2026, 11, 29, 14).getTime(), p = x => { const r = W.parse(x, now); return [r.text, r.due, r.at]; }; // a Tuesday
  for (const [x, ...want] of [
    ['exam jan 5-7', 'exam jan 5-7', '2027-01-05', ''], ['jan 5-7 exam', 'jan 5-7 exam', '2027-01-05', ''], ['trip from jan 3 to jan 6', 'trip from jan 3 to jan 6', '2027-01-03', ''], ['conference jan 5 through 7', 'conference jan 5 through 7', '2027-01-05', ''], ['camp jan 30 – feb 2', 'camp jan 30 – feb 2', '2027-01-30', ''],
    ['winter break dec 20-jan 3', 'winter break dec 20-jan 3', '2026-12-29', ''], ['fair jan 5-7 9am', 'fair jan 5-7', '2027-01-05', '09:00'],
    ['class from 9 to 10:15 mon', 'class from 9 to 10:15', '2027-01-04', '09:00'], ['practice 3:30-5 tue', 'practice 3:30-5', '2026-12-29', '15:30'], ['tutoring wed 4:15 to 5', 'tutoring 4:15 to 5', '2026-12-30', '16:15'], ['lab fri from 9 to 10:15', 'lab from 9 to 10:15', '2027-01-01', '09:00'], ['class sat from 9 to 12', 'class from 9 to 12', '2027-01-02', '09:00'], ['work from 9 to 5 fri', 'work from 9 to 5', '2027-01-01', '09:00']
  ]) assert.deepEqual(p(x), want, x);
  for (const x of ['read john 3:16-18', 'read pages 5-7', 'count from 1 to 10', 'math 1-20 odd', 'won 3-2', 'chapters 3 to 5', 'read luke 5:10-12']) assert.deepEqual(p(x), [x, '', ''], x);
  assert.equal(p('read pages 5-7 fri')[2], ''); assert.equal(p('read john 3:16-18 sunday')[2], '');
});

test('a short day beside noon or a class period, and a day that only says the date again', () => {
  const now = new Date(2026, 11, 30, 15).getTime(), W = require('../when.js'), r = t => { const x = W.parse(t, now); return [x.text, x.due, x.at]; };
  for (const [t, ...want] of [
    ['lunch w sam sat noon', 'lunch w sam', '2027-01-02', '12:00'], ['chem quiz fri 3rd period', 'chem quiz 3rd period', '2027-01-01', ''], ['quiz fri period 3', 'quiz period 3', '2027-01-01', ''],
    ['hw 7 due mon 1/4 8am', 'hw 7', '2027-01-04', '08:00'], ['quiz tuesday jan 5', 'quiz', '2027-01-05', ''], ['quiz jan 5th, tuesday 3pm', 'quiz', '2027-01-05', '15:00'], ['hw due mon 1/4/27', 'hw', '2027-01-04', ''],
    ['due mon 1/4: essay', 'essay', '2027-01-04', ''], ['due 1/4: essay', 'essay', '2027-01-04', ''], ['jan 8: lab report', 'lab report', '2027-01-08', ''],
    ['quiz mon 1/5', 'quiz mon', '2027-01-05', ''], // that's a Tuesday, so the words stay to be seen
    ['ask dr sun jan 3', 'ask dr sun', '2027-01-03', ''], ['buy sun 1/2 cup', 'buy sun 1/2 cup', '', ''], ['we sat at noon', 'we sat', '2026-12-31', '12:00'], ['the sun noon', 'the sun noon', '', ''], ['3/4: done', '3/4: done', '', ''],
  ]) assert.deepEqual(r(t), want, t);
});

test('more ways a student might put it', () => {
  const now = new Date(2026, 11, 30, 15).getTime(); // Wednesday 30 December 2026
  const read = x => { const r = W.parse(x, now, {}); return [r.text, r.due, r.at]; };
  for (const [x, ...want] of [
    ['wake up at 6 tomorrow', 'wake up', '2026-12-31', '06:00'], ['wake up at 6:30', 'wake up', '2026-12-31', '06:30'], ['wake up at 6pm', 'wake up', '2026-12-30', '18:00'], ['wake up from nap at 5', 'wake up from nap', '2026-12-30', '17:00'], ['wake up 7 people', 'wake up 7 people', '', ''],
    ['finish slides tonight by 10', 'finish slides', '2026-12-30', '22:00'], ['essay friday by 5', 'essay', '2027-01-01', '17:00'], ['read by 5 people today', 'read by 5 people', '2026-12-30', ''], ['read chapter by 5', 'read chapter by 5', '', ''],
    ['birthday party 1/9 from 2 to 5', 'birthday party from 2 to 5', '2027-01-09', '14:00'], ['party 1/9 2-5pm', 'party 2-5pm', '2027-01-09', '14:00'], ['party 1/9 2:30-5', 'party 2:30-5', '2027-01-09', '14:30'], ['add 1/2 2-3 times', 'add 1/2 2-3 times', '', ''],
    ['drivers ed 1/11-1/15', 'drivers ed 1/11-1/15', '2027-01-11', ''], ['camp 12/28 - 1/3', 'camp 12/28 - 1/3', '2026-12-30', ''], ['trip 1/2 to 1/4', 'trip 1/2 to 1/4', '2027-01-02', ''], ['sugar 1/2 - 3/4', 'sugar 1/2 - 3/4', '', ''], ['1/2 - 3/4 cup flour', '1/2 - 3/4 cup flour', '', ''],
    ['track practice 3:30-5:30 weekdays', 'track practice 3:30-5:30', '2026-12-30', '15:30'], ['read 3-5 every day', 'read 3-5', '2026-12-30', ''],
    ['scholarship due in 3 wks', 'scholarship', '2027-01-20', ''], ['email prof b4 friday', 'email prof', '2027-01-01', ''], ['photos b4 and after', 'photos b4 and after', '', ''],
  ]) assert.deepEqual(read(x), want, x);
  const dmy = W.parse('camp 28/12 - 3/1', now, { dmy: true }); assert.equal(dmy.due, '2026-12-30');
});

test('holidays by name', () => {
  const now = new Date(2026, 11, 30, 15).getTime(), read = (x, o = {}) => { const r = W.parse(x, now, o); return [r.text, r.due, r.at]; };
  for (const [x, ...want] of [
    ['finish cards by valentine’s day', 'finish cards', '2027-02-14', ''], ['essay due before thanksgiving', 'essay', '2027-11-25', ''], ['call grandma on easter', 'call grandma', '2027-03-28', ''], ['essay by valentines day at 5pm', 'essay', '2027-02-14', '17:00'], ['paper by new year\'s', 'paper', '2027-01-01', ''],
    ['bake cookies the day before christmas', 'bake cookies', '2027-12-24', ''], ['egg hunt the week before easter', 'egg hunt', '2027-03-21', ''], ['project due the day after labor day', 'project', '2027-09-07', ''],
    ['costume for halloween', 'costume for halloween', '2027-10-31', ''], ['gift for mother’s day', 'gift for mother’s day', '2027-05-09', ''], ['plan party for new year\'s eve', 'plan party for new year\'s eve', '2026-12-31', ''],
    ...['buy christmas gifts', 'watch halloween', 'read the night before christmas', 'shop for christmas dinner', 'mlk day off', 'clean up after halloween'].map(x => [x, x, '', ''])
  ]) assert.deepEqual(read(x), want, x);
  assert.deepEqual([2024, 2025, 2026, 2028, 2030].map(y => W.parse('x on easter', new Date(y, 0, 2).getTime(), {}).due), ['2024-03-31', '2025-04-20', '2026-04-05', '2028-04-16', '2030-04-21']);
  // Mother's Day isn't the same day everywhere.
  assert.deepEqual(read('gift by mothers day', { dmy: true }), ['gift by mothers day', '', '']); assert.equal(read('cards by christmas', { dmy: true })[1], '2027-12-25');
});

test('the morning, a day in brackets, the 16th, @ 3 and the school bus', () => {
  const at = h => new Date(2027, 0, 4, h, 10).getTime(), p = (t, h = 21) => { const r = W.parse(t, at(h), {}); return [r.text, r.due, r.at]; }; // a Monday
  for (const [t, ...want] of [
    ['pack bag in the morning', 'pack bag in the morning', '2027-01-05', ''], ['in the morning pack bag', 'in the morning pack bag', '2027-01-05', ''], ['why am i tired in the morning', 'why am i tired in the morning', '', ''],
    ['run in the morning at 7', 'run in the morning', '2027-01-05', '07:00'], ['(tues) return book', 'return book', '2027-01-05', ''], ['spanish quiz (wed)', 'spanish quiz', '2027-01-06', ''], ['quiz (fri 2pm)', 'quiz', '2027-01-08', '14:00'], ['ask mom (sun) hat', 'ask mom (sun) hat', '', ''],
    ['bday party the 16th', 'bday party', '2027-01-16', ''], ['king henry the 8th', 'king henry the 8th', '', ''], ['walk to the 5th', 'walk to the 5th', '', ''],
    ['dentist jan 14 @ 3', 'dentist', '2027-01-14', '15:00'], ['meet sam @ 4:30', 'meet sam', '2027-01-05', '16:30'], ['eggs @ 3', 'eggs @ 3', '', ''],
    ['bus 7:15', 'bus', '2027-01-05', '07:15'], ['bus home 7:10', 'bus home', '2027-01-05', '19:10'], ['late bus 5:15', 'late bus', '2027-01-05', '17:15'],
  ]) assert.deepEqual(p(t), want, t);
  assert.equal(p('pack bag in the morning', 1)[1], '2027-01-04', 'still up at one'); assert.equal(p('pack bag in the morning', 9)[1], '2027-01-05');
});

test('a weekday said with its number, hours of work, and the eight o’clock still to come', () => {
  const p = (t, h = 16) => { const r = W.parse(t, new Date(2027, 0, 4, h, 10).getTime(), {}); return [r.text, r.due, r.at]; }; // a Monday
  for (const [t, ...want] of [
    ['field trip wednesday the 20th', 'field trip', '2027-01-20', ''], ['trip wed 20th at 9', 'trip', '2027-01-20', '09:00'], ['read the 20th page wed', 'read the 20th page', '2027-01-06', ''],
    ['work 5 to 9 friday', 'work 5 to 9', '2027-01-08', '17:00'], ['shift sat 9 to 5', 'shift 9 to 5', '2027-01-09', '09:00'], ['read 5 to 9 friday', 'read 5 to 9', '2027-01-08', ''], ['dinner 6', 'dinner', '2027-01-04', '18:00'],
    ['study at 8', 'study', '2027-01-04', '20:00'], ['text sam at 9 today', 'text sam', '2027-01-04', '21:00'], ['quiz at 9', 'quiz', '2027-01-05', '09:00'], ['call dad at 10', 'call dad', '2027-01-05', '10:00'], ['meds at 8 tomorrow', 'meds', '2027-01-05', '08:00'],
  ]) assert.deepEqual(p(t), want, t);
  assert.deepEqual(p('study at 8', 7).slice(1), ['2027-01-04', '08:00']); assert.deepEqual(p('study at 8', 21).slice(1), ['2027-01-05', '08:00']); assert.deepEqual(p('call dad at 10', 19).slice(1), ['2027-01-04', '22:00']);
});

test('more ways to say how often, and trips that run over several days', () => {
  const p = t => { const r = W.parse(t, new Date(2027, 0, 4, 16, 10).getTime(), {}); return [r.text, r.due, r.repeat ? W.repeatText(r.repeat, r.due) : '']; }; // a Monday
  for (const [t, ...want] of [
    ['birthday sam every march 3', 'birthday sam', '2027-03-03', 'Every year'], ['gym every m w f', 'gym', '2027-01-04', 'Every Mon, Wed, Fri'], ['every morning stretch', 'stretch in the morning', '2027-01-04', 'Every day'],
    ['pack lunch every school day', 'pack lunch', '2027-01-04', 'Every weekday'], ['essay about school days', 'essay about school days', '', ''], ['walk every day except sunday', 'walk', '2027-01-04', 'Every Mon, Tue, Wed, Thu, Fri, Sat'], ['walk daily except weekends', 'walk', '2027-01-04', 'Every weekday'],
    ['antibiotics every day for 10 days', 'antibiotics', '2027-01-04', 'Every day until Jan 13'], ['every day for 2 weeks antibiotics', 'antibiotics', '2027-01-04', 'Every day until Jan 17'], ['read every day for 20 min', 'read', '2027-01-04', 'Every day'], ['save for 2 weeks trip', 'save for 2 weeks trip', '', ''],
    ['piano mon-thurs 5pm', 'piano', '2027-01-04', 'Every Mon, Tue, Wed, Thu'], ['trip fri to sun', 'trip fri-sun', '2027-01-08', ''], ['trip mon to fri', 'trip mon-fri', '2027-01-11', ''], ['email everyone except mia', 'email everyone except mia', '', ''],
  ]) assert.deepEqual(p(t), want, t);
});

test('priorities in words, lengths in hours and minutes, and "by tonight"', () => {
  const p = t => { const r = W.parse(t, new Date(2027, 0, 4, 16, 10).getTime(), {}); return [r.text, r.due, r.pri, r.long || 0]; };
  for (const [t, ...want] of [
    ['essay, due jan 20, high priority', 'essay', '2027-01-20', 1, 0], ['essay jan 20 medium priority', 'essay', '2027-01-20', 2, 0], ['essay (low priority)', 'essay', '', 3, 0], ['low priority stuff', 'low priority stuff', '', 0, 0], ['is this high priority', 'is this high priority', '', 0, 0],
    ['study 1h30m', 'study', '', 0, 90], ['study 2 hours 15 min fri', 'study', '2027-01-08', 0, 135], ['study half an hour', 'study', '', 0, 30], ['study an hour and a half', 'study', '', 0, 90],
    ['finish essay by tonight', 'finish essay', '2027-01-04', 0, 0], ['stop by tonight', 'stop by', '2027-01-04', 0, 0],
  ]) assert.deepEqual(p(t), want, t);
  { const r = W.parse('birthday sam every march 3 high priority', new Date(2027, 0, 4).getTime(), { not: ['pri'] }); assert.deepEqual([r.text, r.pri, !!r.repeat], ['birthday sam high priority', 0, true]); }
});
test('loose ways of saying when: this week, in a few days, twice a day', () => {
  const L = require('../logic.js'), mon = new Date(2026, 11, 28, 15).getTime(), one = (x, now = mon) => { const s = L.empty(now); return L.capture(s, x, now, {}, { each: true }).map(i => [i.text, i.due, i.repeat?.unit || ''].join('|')); };
  for (const [said, want] of [['clean room this week', 'clean room|2027-01-01|'], ['essay due this month', 'essay|2026-12-31|'], ['email mr lee in a few days', 'email mr lee|2026-12-31|'], ['call mom in a couple of weeks', 'call mom|2027-01-11|'], ['project due the day after tomorrow', 'project|2026-12-30|'],
    ['plan this week', 'plan this week||'], ['meals for this week', 'meals for this week||'], ['what is due this week', 'what is due this week||'], ['buy a few things', 'buy a few things||']]) assert.deepEqual(one(said), [want]);
  assert.deepEqual(one('clean room this week', new Date(2027, 0, 2, 15).getTime()), ['clean room|2027-01-03|']);
  assert.deepEqual(one('brush teeth twice a day'), ['brush teeth in the morning|2026-12-28|day', 'brush teeth at night|2026-12-28|day']);
  const s = L.empty(mon); assert.deepEqual(L.capture(s, 'meds twice daily for 10 days', mon, {}, { each: true }).map(i => i.repeat.end), ['2027-01-06', '2027-01-06']);
});
