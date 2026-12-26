// The nightly check, used the way a person would. The clock starts on Thursday 21 January 2027, 9:00.
const D = '2027-01-21', N = '2027-01-22';
const base = () => ({
  v: 1, goals: { g1: { name: 'Work', title: 'Trend pages in the pack', total: 16, color: '#58A6FF', order: 1, u: 1 } },
  days: { '2027-01-20': { items: [{ t: 'Draft the outline', g: 'g1', at: '08:00', u: 1 }], u: 1 }, [D]: { items: [{ t: 'Start the report', g: 'g1', at: '08:00', u: 1 }], u: 1 } },
  tactics: { t1: { w: '2027-01-17', t: 'Prepare "the" <b>meeting</b>', g: 'g1', u: 1 }, t2: { w: '2027-01-17', t: 'Do my workout', g: '', u: 1 } },
});
const put = (o) => window.__remote('users/test/thirteen/state', JSON.parse(JSON.stringify(o)));

export async function run(h) {
  const { mode, $, text, view, press, type, choose, check, saved, settle, sleep } = h, phone = /phone/.test(mode);
  const act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  const pick = (a, label) => { const b = [...view().querySelectorAll(`[data-act="${a}"]`)].find((x) => x.textContent === label); if (!b) throw new Error(`no ${label}`); b.click(); };
  const fits = (name) => { for (const w of phone ? [320, 375, 414] : [0]) { if (w) view().style.maxWidth = w + 'px'; const out = [...view().querySelectorAll('.t13c *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline' && !/INPUT/.test(e.tagName)); check(`${name} fits${w ? ' at ' + w + 'px' : ''}`, view().scrollWidth <= view().clientWidth + 1 && !out.length, out.map((e) => e.outerHTML.slice(0, 90)).join()); view().style.maxWidth = ''; } };
  put(base()); await settle();

  // morning
  check('by day the check waits lower down', !!$('.t13-checkcard') && !$('.t13-checkcard.first'));
  act('ckgo'); await settle();
  check('Start runs two minutes and answers the first question', /1:5\d|2:00/.test(text()) && saved().checks[D].s === true && saved().checks[D].n === 0, JSON.stringify(saved().checks));
  fits('the timer');
  act('ckback'); act('ckback'); await settle();
  check('drifts are counted, not scolded', /Drifted 2 times. You came back./.test(text()) && saved().checks[D].n === 2);
  put(saved()); await sleep(50);
  check('a sync does not stop the timer', !!$('[data-clock]'));
  act('ckhome'); check('the timer can be left and found again', /Back to the timer/.test(text()));
  act('ckgo'); check('the same timer, not a new one', /Drifted 2 times/.test(text()));
  window.__addDays(3 / 1440); await sleep(1200);
  check('when the time is up it says so', /You started. Keep going, or stop here/.test(text()));
  act('ckhome');

  // evening
  window.__addDays(0.5);
  window.go('t13');
  check('in the evening it leads the page', !!$('.t13-checkcard.first'));
  act('ckopen');
  check('the morning filled in two answers', $('[data-act="ckstart"][data-v="1"]').getAttribute('aria-pressed') === 'true' && $('[data-act="ckdrift"][data-v="2"]').getAttribute('aria-pressed') === 'true' && /Filled in from this morning/.test(text()));
  check('it says what is missing', /Still to tap: must-do, time, how sure/.test(text()) && !$('[data-act="ckdone"]'), text());
  check('the picks are today’s unfinished job and the tactics', view().querySelectorAll('[data-act="ckjob"]').length === 3 && !view().querySelector('.t13c-opt b'));
  fits('the questions');
  pick('ckjob', 'Prepare "the" <b>meeting</b>');
  $('[data-act="ckjob"][aria-pressed="true"]').focus(); pick('cktime', '08:00');
  check('a job with quotes in it does not break the page', /Still to tap: how sure/.test(text()), text());
  act('cksure', 8); act('ckdone'); await settle();
  const next = () => saved().days[N].items[0];
  check('a sure night asks nothing more', /That’s it. Tomorrow:/.test(text()) && !!$('.t13-check.dark'));
  check('tomorrow is planned with its goal and tactic', next().t === 'Prepare "the" <b>meeting</b>' && next().g === 'g1' && next().w === 't1' && next().at === '08:00' && saved().checks[D].sure === 8, JSON.stringify(next()));
  check('the week shows today as started', $('.t13c-week div:last-child i').className === 'yes' && $('.t13c-week div:first-child i').className === '');
  fits('the night screen');

  // unsure: one question, own words
  act('ckedit'); act('cksure', 4); act('ckdone');
  check('under 7 asks for a smaller first move', /You said 4 out of 10/.test(text()) && /smaller first move/.test(text()));
  fits('the question');
  let f = $('form[data-form="ckown"]'); f.elements.t.value = 'Write <i>one</i> question'; f.requestSubmit(); await settle();
  check('own words become the first move', next().f === 'Write <i>one</i> question' && /First move: Write <i>one<\/i> question/.test(text()) && !$('.t13c-mid i'));
  act('ckhome'); check('done shows on the home page', /Tonight’s checkDone. 08:00 Prepare/.test(text()), text().slice(0, 300));

  // own job, drift, and typing survives
  act('ckopen'); act('ckedit');
  type($('[data-check="job"]'), 'Call the bank'); act('cktime');
  check('typing survives a tap elsewhere', $('[data-check="job"]').value === 'Call the bank');
  type($('[data-check="at"]'), '06:15'); act('cksure', 9); act('ckdrift', 3); act('ckdone');
  check('three drifts ask about the barrier', /move out of reach/.test(text()));
  act('ckfix', 0); await settle();
  check('job, time and barrier saved, old first move gone', next().t === 'Call the bank' && next().at === '06:15' && !next().f && !next().w && saved().checks[D].fix === 'Charge my phone in another room', JSON.stringify(next()));

  // two days without starting
  const s = JSON.parse(JSON.stringify(saved())), now = Date.now() + 1;
  s.checks['2027-01-20'] = { s: false, n: 0, u: now }; put(s); await settle();
  act('ckedit'); act('ckstart', 0); act('ckdrift', 0); act('ckdone');
  check('two days running asks the hard question', /Two days without starting/.test(text()) && /avoiding it/.test(text()));
  fits('the hard question');
  act('ckstuck', 2); check('wrong time goes back for a new one', /Still to tap: time/.test(text()));
  pick('cktime', '20:30'); act('ckdone'); await settle();
  check('and it does not ask twice', !!$('.t13-check.dark') && next().at === '20:30');
  act('ckedit'); act('ckdone'); act('ckstuck', 0); check('too big asks for a smaller one', /smaller first move/.test(text()));
  act('ckfirst', 0); await settle(); check('the smaller move is kept', next().f === 'Open it, nothing else');

  // the reviewer's cases
  act('ckedit'); act('ckstart', 1); act('ckdrift', 3); act('ckdone'); $('form[data-form="ckown"]').elements.t.focus(); type($('form[data-form="ckown"]').elements.t, 'half typed'); act('ckfix', 1);
  check('focus lands on the new heading', document.activeElement?.tagName === 'H1', document.activeElement?.outerHTML.slice(0, 80));
  act('ckedit'); act('ckdone'); check('a half-typed answer does not come back', $('form[data-form="ckown"]').elements.t.value === '');
  act('ckskip'); await settle(); check('skipping keeps the barrier already chosen', saved().checks[D].fix === 'Block YouTube until I have started');
  act('ckedit'); act('cksure', 9);
  const other = JSON.parse(JSON.stringify(saved())); Object.assign(other.days[N].items[0], { t: 'Dentist from the PC', at: '13:30', f: '', u: Date.now() + 1 }); put(other); await sleep(80);
  act('ckdone'); act('ckskip'); await settle();
  check('an open check does not undo a newer edit from another device', next().t === 'Dentist from the PC' && next().at === '13:30' && saved().checks[D].sure === 9, JSON.stringify(next()));
  act('ckedit'); act('ckdrift', 0); type($('[data-check="job"]'), 'Call the bank'); pick('cktime', '20:30'); act('ckdone'); await settle();
  check('what was already planned moves down and says so', next().t === 'Call the bank' && saved().days[N].items[1].t === 'Dentist from the PC' && /moved to “If there is room”/.test(text()), JSON.stringify(saved().days[N]));
  act('ckedit'); act('cksure', 3); act('ckdone'); act('ckfirst', 0); await settle();
  act('cknumbers'); check('too few days says so', /Too early to say/.test(text())); fits('the numbers, early');
  window.go('t13'); check('13 weeks in the menu always leads home', !$('.t13-check'));

  // past midnight it is still last night
  window.__addDays(3.5 / 24); await sleep(50); window.go('t13');
  check('at half past midnight the check is still last night’s', !!$('.t13-checkcard') && !$('.t13-checkcard.first') && /Done. 20:30 Call the bank/.test(text()), text().slice(0, 300));
  act('ckopen'); check('and what it planned is now today', /That’s it. Today:/.test(text()));
  window.__addDays(7 / 24); await sleep(50); window.go('t13');
  check('in the morning the first move is on the day card', /First move: Open it, nothing else/.test(text()) && /Start two minutes/.test(text()));

  act('ckgo'); act('ckhome'); window.__addDays(3 / 1440); await sleep(1300);
  check('home stops saying Back to the timer when time is up', /Started ✓/.test(text()) && !/Back to the timer/.test(text()));
  if (!phone) { press('[data-tab="dial"]'); check('the dial has a way in', !!$('.t13-checkcard')); press('[data-tab="squares"]'); check('the squares have a way in', !!$('.t13-checkcard')); window.go('t13'); press('[data-tab="line"]'); }

  // nothing planned
  const e = JSON.parse(JSON.stringify(saved())); e.days[N].items[0] = { t: '', g: '', done: false, u: Date.now() + 5 }; put(e); await settle();
  act('ckgo'); check('Start with no must-do says what to do', /Write the must-do first/.test(text()));
  act('ckopen'); check('no must-do means no looking back', /No must-do was set for today/.test(text()) && !$('[data-act="ckstart"]'));
  act('ckhome');
  window.__db['users/test/thirteen/state'] = history(saved()); put(window.__db['users/test/thirteen/state']); await settle();
  act('ckopen'); if ($('[data-act="cknumbers"]')) act('cknumbers'); else { act('cksure', 9); type($('[data-check="job"]'), 'x'); type($('[data-check="at"]'), '08:00'); act('ckdone'); act('cknumbers'); }
  check('a clear pattern is named', /You start more in the morning than in the afternoon/.test(text()), text().slice(0, 400)); fits('the numbers');
}

function history(s) {
  const o = JSON.parse(JSON.stringify(s)), u = Date.now() + 50;
  o.days ||= {}; o.checks ||= {};
  [['20', 1, 8, 1], ['19', 1, 8, 0], ['18', 0, 13, 2], ['15', 1, 8, 0], ['14', 1, 8, 1], ['13', 0, 13, 3], ['12', 1, 8, 0], ['11', 1, 13, 1], ['10', 0, 13, 2], ['09', 0, 8, 1]].forEach(([d, ok, h, n]) => {
    const k = `2027-01-${d}`, before = `2027-01-${String(+d - 1).padStart(2, '0')}`;
    o.days[k] = { items: [{ t: 'Job', g: 'g1', done: false, at: h === 8 ? '08:00' : '13:30', u }, { t: '', g: '', done: false, u }, { t: '', g: '', done: false, u }], u };
    o.checks[k] = { ...o.checks[k], s: !!ok, n, u }; o.checks[before] = { ...o.checks[before], sure: ok ? 8 : 4, u };
  });
  return o;
}

// Runs on its own clock: a check that is open when 4 am passes.
export async function late(h) {
  const { $, text, view, press, check, saved, settle, sleep, type } = h, act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  put(base()); await settle();
  window.__addDays(18.95 / 24); await sleep(50); window.go('t13');   // Friday 3:57
  act('ckopen'); act('ckstart', 1); act('ckdrift', 1); type($('[data-check="job"]'), 'Night job'); type($('[data-check="at"]'), '08:00');
  window.__addDays(0.1 / 24); act('cksure', 8);
  check('answers survive 4 am', !!$('[data-act="ckdone"]') && $('[data-check="job"]').value === 'Night job', text());
  act('ckdone'); await settle();
  check('and belong to the night they were given', saved().checks[D].sure === 8 && saved().days[N].items[0].t === 'Night job' && !saved().checks[N] && /That’s it. Today:/.test(text()), JSON.stringify(saved().checks));
}

export async function shot({ mode, press, settle, saved }) {
  const act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`), s = history(base());
  Object.assign(s.tactics, { t1: { ...s.tactics.t1, t: 'Prepare for the meeting' } });
  put(s); await settle();
  if (!/start/.test(mode)) { window.__addDays(0.5); window.go('t13'); }
  if (/home|line/.test(mode)) return;
  if (/start/.test(mode)) { act('ckgo'); act('ckback'); return; }
  act('ckopen');
  if (/ask/.test(mode)) { act('ckstart', 1); act('ckdrift', 1); press('[data-k="ckjob-0"]'); return; }
  act('ckstart', 1); act('ckdrift', 1); press('[data-k="ckjob-0"]'); press('[data-k="cktime-08:00"]'); act('cksure', /why/.test(mode) ? 4 : 8); act('ckdone');
  if (/numbers/.test(mode)) act('cknumbers');
}
