// Sunday's reset, used the way a person would. The clock starts on Thursday 21 January 2027 and moves to Sunday evening the 24th.
const S = '2027-01-24', MON = '2027-01-25', LAST = '2027-01-17', LONG = 'Averyveryverylongwordthathasnospacesinitatallsoitmustwrapsomewhere';
const base = (long) => ({
  v: 1, goals: { g1: { name: 'Work', title: 'Trend pages', total: 16, color: '#58A6FF', order: 1, drive: 'Full workout', per: 3, u: 1 } },
  drives: { 'g1~2027-01-18': { n: 1, u: 1 } },
  days: Object.fromEntries([['18', '08:00', true], ['19', '08:00', false], ['20', '09:00', false], ['21', '13:30', false]].map(([d, at, done]) => [`2027-01-${d}`, { items: [{ t: 'Job ' + d, g: 'g1', at, done, u: 1 }, { t: '', u: 1 }, { t: '', u: 1 }], u: 1 }])),
  checks: { '2027-01-19': { s: true, u: 1 }, '2027-01-20': { s: false, u: 1 }, '2027-01-21': { s: true, u: 1 } },
  tactics: { t1: { w: LAST, t: 'Book the "big" <b>venue</b>', g: 'g1', u: 1 }, t2: { w: LAST, t: long ? LONG : 'Tidy the sync list', g: '', u: 1 }, t3: { w: S, t: 'Outline the sermon', g: '', u: 1 } },
  duties: { d1: { title: 'Preach', date: '2027-02-07', prep: [{ t: 'Outline', n: 12 }], u: 1 } },
});
const put = (o) => window.__remote('users/test/thirteen/state', JSON.parse(JSON.stringify(o)));

export async function run(h) {
  const { mode, $, text, view, press, type, check, saved, settle, sleep } = h, phone = /phone/.test(mode);
  const act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  const pick = (a, label) => { const b = [...view().querySelectorAll(`[data-act="${a}"]`)].find((x) => x.textContent === label); if (!b) throw new Error(`no ${label}`); b.click(); };
  const keep = (id, v) => press(`[data-act="wkleft"][data-id="${id}"][data-v="${v}"]`);
  const fits = (name) => { for (const w of phone ? [320, 375, 414] : [0]) { if (w) view().style.maxWidth = w + 'px'; const out = [...view().querySelectorAll('.t13c *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline' && !/INPUT/.test(e.tagName)); check(`${name} fits${w ? ' at ' + w + 'px' : ''}`, view().scrollWidth <= view().clientWidth + 1 && !out.length, out.map((e) => e.outerHTML.slice(0, 90)).join()); view().style.maxWidth = ''; } };
  const mon = () => saved().days[MON].items[0];
  put(base(true)); await settle();
  check('on a Thursday there is no reset', !!$('[data-act="ckopen"]') && !$('[data-act="wkopen"]'));
  window.__addDays(3); window.go('t13');
  check('on Sunday morning it waits lower down, in place of the nightly check', !!$('[data-act="wkopen"]') && !$('.t13-checkcard.first') && !$('[data-act="ckopen"]'));
  window.__addDays(0.45); window.go('t13');
  check('in the evening it leads the page', !!$('.t13-checkcard.first[data-act="wkopen"]'));

  act('wkopen');
  check('last week is filled in', /You started 3 of 4 must-dos, mostly before noon/.test(text()), text());
  check('finished things are offered', /Job 18/.test(text()) && /Full workout/.test(text()));
  check('it says what is missing', /Still to tap: glad about, what’s left/.test(text()) && !$('[data-act="wknext"]'));
  check('names stay text', !view().querySelector('.t13c b'));
  fits('last week');
  { const o = base(); o.tactics.t2.u = 2; put(o); } await sleep(80);
  check('a rename from another device shows', /Tidy the sync list/.test(text()));
  pick('wkglad', 'Full workout'); keep('t1', 'b'); keep('t2', 'c');
  act('wkhome'); check('closing half way keeps the answers and saves nothing', /Carry on where you stopped/.test(text()) && !saved().resets?.[S]);
  act('wkopen'); act('wknext');
  check('the week ahead names the week and the dates', /Push week|Build week|Start week|Reset week/.test(text()) && /Preach. Start preparing this week/.test(text()), text());
  check('dropped is not offered, first step is', !/Tidy the sync list/.test(text()) && /venue<\/b>: first step/.test(text()));
  act('wkmiss', 'add'); type($('[data-week="addT"]'), 'Dentist');
  check('a missing thing needs its date', /what is missing, and its date/.test(text()));
  { const d = $('[data-week="addD"]'); d.type = 'text'; type(d, '20277-02-01'); check('a date with a slip in the year is not taken', /what is missing, and its date/.test(text())); d.type = 'date'; }
  type($('[data-week="addD"]'), '2027-01-28'); act('wkher', 0);
  check('typing survives a tap elsewhere', $('[data-week="addT"]').value === 'Dentist' && $('[data-week="addD"]').value === '2027-01-28');
  fits('the week ahead');
  pick('wkjob', 'Book the "big" <b>venue</b>: first step'); pick('wktime', '08:00'); act('wksure', 5); act('wkdone'); await settle();
  check('under 7 asks one question', /You said 5 out of 10/.test(text()) && /What would make it a 7/.test(text())); fits('the question');
  act('wkfix', 0); await settle();
  let s = saved();
  check('Monday is set with its tactic', mon().t === 'Book the "big" <b>venue</b>: first step' && mon().w === 't1' && mon().g === 'g1' && mon().at === '08:00', JSON.stringify(mon()));
  check('tactics moved and dropped', s.tactics.t1.w === S && s.tactics.t2.gone === true);
  check('the missing date is in the plan, once', Object.values(s.duties).filter((d) => d.title === 'Dentist' && d.date === '2027-01-28').length === 1);
  check('the record is saved', s.resets[S].glad === 'Full workout' && s.resets[S].her === false && s.resets[S].sure === 5 && /first step/.test(s.resets[S].fix) && s.checks[S].sure === 5, JSON.stringify(s.resets));
  check('the end screen says it all', /Starts Monday, 08:00/.test(text()) && /To make it surer: do only the first step/.test(text()) && /Before bed/.test(text()) && /Glad about: Full workout/.test(text()), text());
  fits('the end');
  act('wkextra', 2); act('wkextra', 0); act('wkextra', 2); await settle();
  check('extras are kept', JSON.stringify(saved().resets[S].ex) === '[0]');
  act('wkhome'); check('home says it is done', /Sunday’s resetDone. Monday 08:00 Book/.test(text()) && !$('.t13-checkcard.first'), text().slice(0, 400));
  check('focus goes to the card', !phone || document.activeElement?.dataset.act === 'wkopen' || document.activeElement === document.body);

  // changing answers
  act('wkopen'); act('wkedit'); keep('t1', 'c'); keep('t2', 'a'); act('wknext');
  check('dropping the chosen job asks for another', /Still to tap: what matters/.test(text()), text());
  type($('[data-week="job"]'), 'Call the bank'); act('wksure', 9); act('wkdone'); await settle();
  s = saved();
  check('sure asks nothing, and the old fix goes', !!$('.t13-check.dark') && !s.resets[S].fix);
  check('answers can be changed', s.tactics.t1.gone === true && !s.tactics.t2.gone && s.tactics.t2.w === S && mon().t === 'Call the bank' && !mon().w && !s.days[MON].items[1].t, JSON.stringify(s.days[MON]));
  check('the date is not added twice', Object.values(s.duties).filter((d) => d.title === 'Dentist').length === 1);

  // another device
  act('wkedit'); act('wknext');
  const other = JSON.parse(JSON.stringify(saved())); Object.assign(other.days[MON].items[0], { t: 'From the PC', at: '13:30', u: Date.now() + 1 }); put(other); await sleep(80);
  act('wksure', 8); act('wkdone'); await settle();
  check('a newer edit from another device stays', mon().t === 'From the PC' && mon().at === '13:30' && saved().resets[S].sure === 8, JSON.stringify(mon()));

  // the two-tap version, on a clean week
  act('wkhome');
  const fresh = JSON.parse(JSON.stringify(saved())); window.__db['users/test/thirteen/state'] = fresh;
  window.__addDays(7); window.go('t13'); act('wkopen');
  check('the next Sunday starts empty', /Sunday’s reset/.test(text()) && !!$('[data-act="wktired"]') && !$('.t13-check.dark'));
  act('wktired'); fits('the tired version'); type($('[data-week="job"]'), 'One thing'); pick('wktime', '08:00'); act('wkdone'); await settle();
  s = saved();
  check('two taps count as the reset', s.resets['2027-01-31'].q === true && s.days['2027-02-01'].items[0].t === 'One thing' && !!$('.t13-check.dark') && s.tactics.t2.w === S, JSON.stringify(s.resets));

  act('wkedit'); pick('wkjob', 'Tidy the sync list'); act('wkdone'); await settle();
  s = saved();
  check('the one thing comes along to the new week', s.tactics.t2.w === '2027-01-31' && s.days['2027-02-01'].items[0].w === 't2' && s.days['2027-02-01'].items[0].t === 'Tidy the sync list', JSON.stringify(s.days['2027-02-01']));
  act('cknumbers'); check('the numbers can be reached on a Sunday', /The last two weeks/.test(text())); act('ckhome');

  // after midnight, then after four
  window.__addDays(0.2); await sleep(30); window.go('t13'); act('wkopen');
  check('after midnight it says today', /Starts today, 08:00/.test(text()), text());
  window.__addDays(0.2); window.go('t13');
  check('on Monday the nightly check is back', !!$('[data-act="ckopen"]') && !$('[data-act="wkopen"]'));
}

// The Reset page, and a Sunday that was missed.
export async function late(h) {
  const { mode, $, text, view, press, type, check, saved, settle, sleep } = h, act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  const pick = (a, label) => { const b = [...view().querySelectorAll(`[data-act="${a}"]`)].find((x) => x.textContent === label); if (!b) throw new Error(`no ${label}`); b.click(); };
  const nav = document.getElementById('nav-reset'), TUE = '2027-01-26', WED = '2027-01-27';
  put(base()); await settle();
  nav.click();
  check('Reset has its own place in the menu', nav.getAttribute('aria-current') === 'page' && !!$('.t13-resetv') && !document.getElementById('nav-t13').hasAttribute('aria-current'));
  const wide = [...document.querySelectorAll('.nav-btn')].filter((b) => b.scrollWidth > b.clientWidth + 1);
  check('the menu words fit', !wide.length, wide.map((b) => b.textContent.trim()).join());
  if (/phone/.test(mode)) for (const w of [320, 360]) {
    const bar = document.querySelector('.bottom-nav'); bar.style.width = w + 'px'; if (w < 351) bar.querySelectorAll('.nav-btn').forEach((b) => { b.style.fontSize = '9px'; }); else bar.querySelectorAll('.nav-btn').forEach((b) => { b.style.fontSize = '10px'; });
    bar.style.padding = '8px 2px';
    const out = [...bar.querySelectorAll('.nav-btn')].filter((b) => b.scrollWidth > b.clientWidth + 1); check(`the menu words fit at ${w}px`, !out.length, out.map((b) => b.textContent.trim()).join());
    bar.style.cssText = ''; bar.querySelectorAll('.nav-btn').forEach((b) => { b.style.fontSize = ''; });
  }
  check('both are there', !!$('[data-act="ckopen"]') && !!$('[data-act="wkopen"]') && /Not done this week/.test(text()));
  act('ckopen'); act('ckhome'); check('closing the daily leads back to Reset', !!$('.t13-resetv'));
  act('cknumbers'); act('ckhome'); check('and so do the numbers', !!$('.t13-resetv'));
  act('wkopen'); act('wkhome'); check('and the weekly', !!$('.t13-resetv'));
  press('[data-act="help"]'); check('it has its own guide', document.getElementById('helpTitle').textContent === 'Reset'); window.closeHelp();
  window.go('t13'); check('13 weeks still leads home', !$('.t13-resetv')); act('ckopen'); act('ckhome'); check('from home, closing leads home', !$('.t13-resetv') && !!$('[data-act="ckopen"]'));

  window.__addDays(2); nav.click();
  check('on Saturday the weekly waits for tomorrow', /The next one is tomorrow/.test(text()) && !$('[data-act="wkopen"]') && !!$('[data-act="ckopen"]'));
  window.__addDays(1); window.go('t13'); nav.click();
  check('on Sunday only the weekly opens', !!$('[data-act="wkopen"]') && !$('[data-act="ckopen"]') && /takes its place/.test(text()));
  act('wkopen'); pick('wkglad', 'Full workout'); act('wkhome');

  // Tuesday evening: started on Sunday, finished now
  window.__addDays(2.4); window.go('t13'); nav.click();
  check('what was tapped on Sunday is still there', /Carry on where you stopped/.test(text()), text());
  act('wkopen'); press('[data-id="t1"][data-v="a"]'); press('[data-id="t2"][data-v="c"]'); act('wknext');
  check('it asks about tomorrow, not Monday', /When does it start tomorrow/.test(text()), text());
  act('wkmiss', 'all'); act('wkher', 1); pick('wkjob', 'Outline the sermon'); pick('wktime', '08:00'); act('wksure', 8); act('wkdone'); await settle();
  let s = saved();
  check('the must-do is on Wednesday', s.days[WED].items[0].t === 'Outline the sermon' && s.days[WED].items[0].w === 't3' && !s.days[MON], JSON.stringify(s.days));
  check('the record belongs to its Sunday', s.resets[S].d === TUE && s.resets[S].sure === 8 && !s.resets[TUE] && s.tactics.t1.w === S);
  check('the nightly check is still open', s.checks[TUE]?.sure === undefined && s.checks[S]?.sure === undefined && /Starts tomorrow, 08:00/.test(text()) && /still comes this evening/.test(text()), text());
  act('wkhome'); check('Reset says it is done', /Done. Wednesday 08:00 Outline the sermon/.test(text()) && !!$('[data-act="ckopen"].first'), text());
  window.__addDays(1); window.go('t13'); nav.click(); act('wkopen');
  check('later it can be read, not changed', /Set for Wednesday, 08:00/.test(text()) && !$('[data-act="wkedit"]') && !$('[data-act="wkextra"]'), text());

  // finished on Sunday but left in the middle of a change: later it is still read only
  act('wkhome'); window.__addDays(4 - 0.4 + 0.45); window.go('t13'); nav.click(); act('wkopen');   // Sunday the 31st, evening
  act('wktired'); type($('[data-week="job"]'), 'Sunday job'); pick('wktime', '08:00'); act('wkdone'); act('wkedit'); await settle();
  window.go('today'); window.__addDays(2); nav.click(); act('wkopen');
  check('a finished reset cannot be re-dated later', /Set for Monday, 08:00/.test(text()) && !$('[data-act="wkdone"]') && !saved().resets['2027-01-31'].d, text());

  // the nightly check first, then a late reset the same evening
  act('wkhome'); window.__addDays(6); window.go('t13'); nav.click();                              // Monday the 8th
  act('ckopen'); type($('[data-check="job"]'), 'Nightly job'); type($('[data-check="at"]'), '08:00'); act('cksure', 9);
  if ($('[data-act="ckstart"]')) { act('ckstart', 1); act('ckdrift', 0); } act('ckdone'); act('ckhome');
  act('wkopen'); act('wktired'); type($('[data-week="job"]'), 'Late reset job'); act('wkdone'); await settle();
  s = saved();
  check('a late reset moves the nightly job down, not away', s.days['2027-02-09'].items[0].t === 'Late reset job' && s.days['2027-02-09'].items[1].t === 'Nightly job', JSON.stringify(s.days['2027-02-09']));

  // an untouched screen left open past Friday night
  act('wkhome');
  window.__addDays(6); window.go('t13'); nav.click(); act('wkopen');   // Sunday the 14th
  check('the next Sunday starts fresh', !!$('[data-act="wktired"]') && !$('.t13-check.dark'));
}

export async function shot({ mode, view, press, settle, sleep }) {
  const act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`), s = base();
  s.tactics.t1.t = 'Book the venue'; put(s); await settle();
  if (/missed/.test(mode)) { document.getElementById('nav-reset').click(); return; }
  window.__addDays(3.45); window.go('t13');
  if (/reset/.test(mode)) { document.getElementById('nav-reset').click(); return; }
  if (/home/.test(mode)) return;
  act('wkopen'); press('[data-k="wkglad-1"]'); press('[data-id="t1"][data-v="b"]'); if (/back/.test(mode)) return;
  if (/tired/.test(mode)) { act('wktired'); press('[data-k="wkjob-0"]'); return; }
  press('[data-id="t2"][data-v="c"]'); act('wknext'); if (/add/.test(mode)) act('wkmiss', 'add'); else act('wkmiss', 'all');
  act('wkher', 0); press('[data-k="wkjob-0"]'); press('[data-k="wktime-08:00"]'); act('wksure', 5); if (/ahead|add/.test(mode)) return;
  act('wkdone'); if (/ask/.test(mode)) return; act('wkfix', 0); act('wkextra', 0);
}
