// Uses the screen the way a person would: type, pick, press. Then checks what was saved.
import { store } from '/store.js';
const params = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const view = () => document.getElementById('view-t13');
const $ = (sel) => view().querySelector(sel);
const text = () => view().textContent.replace(/\s+/g, ' ');
const results = [], broke = []; window.addEventListener('error', (e) => broke.push(`${e.message} ${e.filename}:${e.lineno}`)); window.addEventListener('unhandledrejection', (e) => broke.push(String(e.reason?.stack || e.reason)));
const check = (name, ok, extra = '') => results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`);
const press = (sel) => { const el = $(sel); if (!el) throw new Error('nothing to press: ' + sel); el.click(); };
const type = (el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
const choose = (el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
const saved = () => window.__db['users/test/thirteen/state'];
// The clock here runs ahead of the browser's own storage. A request stops it, so this waits in real time.
const real = async (f) => { for (let i = 0; i < 3000 && !f(); i++) { await fetch('/tests/clock.js', { cache: 'no-store' }); await sleep(1); } };
const settle = async () => { await sleep(900); await real(() => window.__offline || window.__deny || !store.cards.waiting()); };

// Today and Reset are one place in the menu, the six steps of the plan are another.
const tab = (v) => { window.go(v === 'reset' ? 'reset' : v === 'day' ? 't13' : 'plan'); press(`[data-act="lrtab"][data-v="${v}"]`); };
const more = () => { if (!$('[data-act="lrmore"].on')) press('[data-act="lrmore"]'); };
const goalOn = (title) => [...view().querySelectorAll('.l-cand')].find((c) => c.querySelector('h3').textContent === title);
// Say it, choose it, then say what will be finished: the way a goal gets into the 13 weeks.
async function addGoal(name, title, total) {
  const f = $('form[data-form="newgoal"]'); f.elements.t.value = title; f.requestSubmit(); await sleep(30);
  goalOn(title).querySelector('[data-act="lrpick"]').click(); await sleep(30);
  goalOn(title).querySelector('[data-act="lredit"]').click(); await sleep(30);
  const e = $('form[data-form="goalcard"]'); for (const [k, v] of Object.entries({ s: name, title, total })) type(e.elements[k], v);
  e.requestSubmit(); await sleep(30);
}
async function seed() {
  tab('goals');
  await addGoal('Work', 'Trend pages in the pack', 16);
  await addGoal('Build', 'Thirteen live on PC', 12);
  await addGoal('Family', 'Homeschool term one', 14);
  await settle();
}
const goalId = (name) => Object.values(saved().goals).find((g) => g.name === name).id;

// The scoreboard is on 13 weeks: look there, then come back to today.
const board = (name, words) => { tab('cycle'); const c = [...view().querySelectorAll('.t13-score')].find((x) => x.querySelector('small').textContent === name)?.textContent || ''; tab('day'); return c.includes(words); };
const cards = (col) => Object.entries(window.__db).filter(([p, r]) => p.startsWith(`users/test/${col}/`) && !r.gone).map(([, r]) => r);

async function run(mode) {
  const habitsBefore = JSON.stringify(window.__db['users/test']);
  check('Today opens first', view().classList.contains('active') && document.getElementById('nav-t13').getAttribute('aria-current') === 'page');
  check('starts with no invented goals', /Choose your goals/.test(text()));
  check('it is light: two tabs, a lift, and the rest behind More', [...view().querySelectorAll('.l-tab')].map((b) => b.textContent).join() === 'Today,Reset' && $('.l-tab[aria-current]').dataset.v === 'day' && !!$('[data-act="lrlift"]') && !$('.l-spine, .l-side2, .t13-park, .t13-coming'));
  await seed();
  check('three goals saved, each with its card', Object.keys(saved()?.goals || {}).length === 3 && cards('goals').length === 3 && cards('goals').every((c) => saved().goals[c.cycles['2027-01-03'].g]), JSON.stringify(saved()?.goals));
  check('a fourth is refused', await (async () => { const f = $('form[data-form="newgoal"]'); f.elements.t.value = 'One more'; f.requestSubmit(); await sleep(30); goalOn('One more').querySelector('[data-act="lrpick"]').click(); await sleep(30); return /Three are chosen already/.test(text()) && Object.values(saved().goals).filter((g) => !g.gone).length === 3; })());
  tab('day'); more();
  check('More lists what is coming up', /Coming up/.test(text()) && /Draft report/.test(text()));

  type($('[data-k="text-0"]'), 'Send the trend page');
  press(`[data-act="lrgoal"][data-i="0"][data-v="${goalId('Work')}"]`);
  type($('[data-k="text-1"]'), 'Outline <b>Sunday</b>');
  // type, then press Done at once: the click must not be lost to a redraw
  press('[data-k="done-0"]');
  await settle();
  const item = saved().days['2027-01-21'].items[0];
  check('must-do saved and ticked', item.t === 'Send the trend page' && item.done, JSON.stringify(item));
  check('one step counted', board('Work', '1 of 16 steps'), text().slice(0, 200));
  check('typed markup stays text', !view().querySelector('b b') && saved().days['2027-01-21'].items[1].t === 'Outline <b>Sunday</b>');
  press('[data-k="done-0"]'); await settle();
  check('tick can be undone', board('Work', '0 of 16 steps'));
  press('[data-k="done-0"]'); await settle();

  const park = $('form[data-form="park"]');
  park.elements.t.value = 'Phone widget'; park.requestSubmit(); await settle();
  check('idea parked', /Phone widget/.test(text()));
  press('[data-act="unpark"]'); await settle();
  check('idea removed', !/Phone widget/.test(text()));

  press('[data-act="lrgoal"][data-i="0"][aria-pressed="true"]'); await settle();
  check('a tick with no goal says it is not counted', /Not counted: pick a goal/.test(text()));
  press(`[data-act="lrgoal"][data-i="0"][data-v="${goalId('Work')}"]`); await settle();
  check('the warning goes once a goal is picked', !/Not counted/.test(text()));
  check('long text lines can wrap', $('[data-k="text-0"]').tagName === 'TEXTAREA');

  // year, goal, week, day and the scoreboard
  tab('three'); type($('[data-row="vision"][data-v="2027"]'), 'Strong <b>and</b> present'); await settle();
  check('the year is saved as it is typed', window.__db['users/test/visions/2027']?.t === 'Strong <b>and</b> present');
  const cardOf = (name) => cards('goals').find((c) => c.cycles['2027-01-03']?.g === goalId(name));
  const editGoal = async (name) => { tab('goals'); press(`[data-act="lredit"][data-v="${cardOf(name).id}"]`); await sleep(30); };
  const fill = (o) => { for (const [k, v] of Object.entries(o)) type($('form[data-form="goalcard"]').elements[k], v); $('form[data-form="goalcard"]').requestSubmit(); };
  await editGoal('Family'); press('[data-act="lredhow"][data-v="drive"]');
  fill({ drive: 'Full workout', from: '98', to: '94', unit: 'kg' });
  check('a weekly action without a number says what is missing', /how many times a week/.test(text()) && $('form[data-form="goalcard"]').elements.drive.value === 'Full workout');
  fill({ per: '3', why: 'For the family', ifthen: 'If mornings fail, then one set at lunch' }); await settle();
  const fam = () => saved().goals[goalId('Family')];
  check('driver and measure saved', fam().drive === 'Full workout' && fam().per === 3 && fam().from === 98 && fam().to === 94, JSON.stringify(fam()));
  check('a goal without extras stays plain', !('drive' in saved().goals[goalId('Work')]) && !('from' in saved().goals[goalId('Work')]));
  tab('cycle');
  const card = () => $(`[data-k="dr-${goalId('Family')}"]`).closest('.t13-score').textContent;
  check('behind before anything is logged', /0 of 3/.test(card()) && /3 left this week/.test(card()) && /For the family/.test(card()) && /one set at lunch/.test(card()), card());
  press(`[data-k="dr-${goalId('Family')}"]`); await settle();
  check('+1 puts it on track', /1 of 3/.test(card()) && !/one set at lunch/.test(card()) && /On track/.test(card()) && saved().drives[goalId('Family') + '~2027-01-21'].n === 1, card());
  press(`[data-k="du-${goalId('Family')}"]`); await settle();
  check('it can be taken back', /0 of 3/.test(card()) && $(`[data-k="du-${goalId('Family')}"]`).disabled);
  press(`[data-k="dr-${goalId('Family')}"]`);
  const mark = $(`form[data-form="mark"]`); type(mark.elements.v, '97.2'); mark.requestSubmit(); await settle();
  check('the new number shows', /97.2 kg now, going to 94 kg/.test(card()), card());
  tab('day');
  choose($('[data-k="at-0"]'), '06:30'); await settle();
  check('must-do has a time and shows its goal', saved().days['2027-01-21'].items[0].at === '06:30' && $('.must .l-time').textContent === '6:30 AM' && /Work/.test($('.must .l-tagged').textContent));
  check('no typed markup became real', !view().querySelector('b b, .l-side2 dd b'));
  check('Why it matters joins today to the year', /Today ?Send the trend page.*This week.*4 weeks.*13 weeks ?Trend pages in the pack/.test($('.l-why').textContent.replace(/\s+/g, ' ')), $('.l-why')?.textContent);
  if (mode === 'phone') for (const w of [320, 375, 414]) {
    view().style.maxWidth = w + 'px'; await sleep(60);
    press('[data-k="tagged-0"]'); const box = $('.l-item.open .b-goals .l-slide').getBoundingClientRect(), edge = $('.l-item').getBoundingClientRect(), all = [...view().querySelectorAll('.l-item.open .l-bar2 button')].filter((b) => b.offsetWidth);
    check(`goal bar is usable at ${w}px`, box.width >= 120 && box.left >= edge.left && all.length > 3 && all.every((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44) && view().scrollWidth <= view().clientWidth + 1, `${box.width} ${view().scrollWidth}`);
    view().style.maxWidth = '';
  }
  await editGoal('Family'); type($('[data-k="ed-aim"]'), 'half typed'); $('[data-k="ed-aim"]').blur();
  window.__remote('users/test/thirteen/state', JSON.parse(JSON.stringify(saved()))); await sleep(300);
  check('a half-changed goal stays through a sync', $('[data-k="ed-aim"]')?.value === 'half typed'); press('[data-act="lredclose"]');
  tab('cycle');
  $(`[data-k="dr-${goalId('Family')}"]`).focus(); $(`[data-k="du-${goalId('Family')}"]`).focus(); press(`[data-k="du-${goalId('Family')}"]`);
  check('focus stays on the card when minus reaches zero', document.activeElement?.dataset.k === 'dr-' + goalId('Family'), document.activeElement?.outerHTML.slice(0, 80));
  check('nothing runs off the side', view().scrollWidth <= view().clientWidth + 1, `${view().scrollWidth} > ${view().clientWidth}`);
  
  if (mode === 'desk') {
    tab('block');
    check('4 weeks draws 28 days', view().querySelectorAll('.l-box').length === 28);
    check('today is lit, with what was done', !!$('.l-box.now .l-did'), $('.l-box.now')?.outerHTML);
    press('.l-box[data-v="2027-01-19"]');
    check('a day in the plan opens its week, with that day chosen', $('.l-tab[aria-current]').dataset.v === 'week' && $('.l-wday[aria-pressed="true"]').dataset.v === '2027-01-19'); press('[data-act="lropen"]');
    check('a past day is read only', !$('[data-act="done"]') && !!$('[data-k="back-today"]') && /Tuesday 19 January/.test(text()));
    tab('block'); $('.l-box[data-v="2027-01-19"]').focus();
    const hit = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    hit('ArrowLeft'); hit('ArrowUp');
    check('arrow keys walk the days', document.activeElement.dataset.v === '2027-01-11', document.activeElement.dataset.v);
    tab('week'); press('[data-act="lrmove"][data-v="7"]');
    check('next week shows', /Week 4, 24 to 30 January/.test(text()), text().slice(0, 300));
    press('[data-act="lrmove"][data-v="-7"]'); tab('day'); check('back to today', !!$('[data-act="done"]'));

    window.go('plan');
    check('Plan has its own place in the menu', document.getElementById('nav-plan').getAttribute('aria-current') === 'page' && !document.getElementById('nav-t13').hasAttribute('aria-current') && view().querySelectorAll('.l-tab').length === 6);
  }

  // another device saves something newer: both survive
  const remote = JSON.parse(JSON.stringify(saved()));
  remote.days['2027-01-22'] = { items: [{ t: 'From the phone', g: '', done: false }], u: Date.now() + 1000 };
  tab('day'); more(); const box = $('[data-k="park"]');
  box.focus(); box.value = 'half typed';
  window.__remote('users/test/thirteen/state', remote); await settle();
  check('no redraw under your fingers', box.isConnected && box.value === 'half typed');
  box.blur(); await settle();
  tab('week'); check('change from another device shows once the field is left', /From the phone/.test(text())); tab('day');
  check('and ours is still there', saved().days['2027-01-21'].items[0].done);

  check('habit record untouched by the new view', JSON.stringify(window.__db['users/test']) === habitsBefore);
  check('nothing was written over the habit record', !window.__writes.includes('users/test'));

  // a device holding almost nothing, offline, must not wipe what the cloud has
  const goalsBefore = Object.keys(saved().goals).length;
  window.__offline = true;
  window.__db['users/test/thirteen/state'].goals.zz1 = { id: 'zz1', name: 'Other', title: 'Added elsewhere', total: 5, color: '#58A6FF', order: 1, u: 5 };
  type($('[data-k="text-2"]'), 'typed while offline'); await settle();
  check('offline says it is not syncing', /Not syncing \(unavailable\)/.test(text()));
  window.__offline = false; window.dispatchEvent(new Event('online')); await settle();
  check('reconnecting adds ours without dropping theirs', !!saved().goals.zz1 && Object.keys(saved().goals).length === goalsBefore + 1 && saved().days['2027-01-21'].items[2].t === 'typed while offline');

  // emptying a ticked item takes its tick away
  type($('[data-k="text-0"]'), ''); await settle();
  check('an emptied item is not left ticked', saved().days['2027-01-21'].items[0].done === false);
  type($('[data-k="text-0"]'), 'Send the trend page'); press('[data-k="done-0"]'); await settle();

  // left open overnight
  window.__addDays(1);
  document.dispatchEvent(new Event('visibilitychange')); await sleep(100);
  check('rolls over to the new day', $('[data-k="text-0"]')?.value === 'From the phone', $('[data-k="text-0"]')?.value);

  window.__deny = true;
  type($('[data-k="text-1"]'), 'offline note'); await settle();
  check('says so when the cloud refuses', /Not syncing \(permission-denied\)/.test(text()));
  window.__deny = false;

  // old screens still work
  window.go('today'); await sleep(50);
  check('habit Today still renders', document.querySelectorAll('#view-today *').length > 20 && /Bible Reading/.test(document.getElementById('view-today').textContent));
  const before = window.__writes.length;
  window.setHabit('h-halt', 'full'); await settle();
  const habitDoc = window.__db['users/test'];
  check('ticking a habit still saves', window.__writes.length > before && habitDoc.logs['2027-01-22']?.habits['h-halt'] === 'full', JSON.stringify(habitDoc.logs));
  check('habit logs for yesterday kept', habitDoc.logs['2027-01-20'].jdi === 2);
  for (const v of ['history', 'journal', 'workout', 'settings', 't13']) window.go(v);
  check('every screen opens', view().classList.contains('active'));

  // nothing pressed is ever silent, and nothing typed is lost
  const on = (id) => getComputedStyle(document.getElementById(id)).display !== 'none' && document.getElementById(id).classList.contains('open');
  type($('[data-k="text-2"]'), ''); press('[data-k="done-2"]');
  check('the circle of an empty line starts that line', document.activeElement?.dataset.k === 'text-2');
  more(); type($('[data-k="park"]'), 'half an idea'); press('[data-k="done-0"]'); press('[data-k="done-0"]');
  check('a half-typed idea survives a redraw', $('[data-k="park"]').value === 'half an idea');
  tab('goals'); press('[data-tab="setup"]'); window.go('today'); window.go('t13');
  check('Today always leads home', !$('form[data-form="dates"]') && $('.l-tab[aria-current]').dataset.v === 'day');
  for (const v of ['today', 'history', 'journal', 'workout', 'settings']) {
    window.go(v); document.querySelector('#hActions .help-btn').click(); await sleep(60);
    check('guide opens on ' + v, on('helpModal') && document.querySelectorAll('#helpBody dt').length > 3);
    document.getElementById('helpClose').click(); await sleep(320);
  }
  window.go('t13'); press('.t13-help'); await sleep(60);
  check('guide opens on Today', on('helpModal') && document.getElementById('helpTitle').textContent === 'Today'); document.getElementById('helpClose').click(); await sleep(320);
  if (mode === 'phone') {
    window.go('history');
    const kept = JSON.stringify(window.__db['users/test'].logs);
    document.querySelector('#calGridMob .cal-day:not([disabled])').click(); await sleep(60);
    check('a calendar tap opens the day and changes nothing', on('editModal') && JSON.stringify(window.__db['users/test'].logs) === kept);
    window.closeModal(); await sleep(400);
  }
  check('login screen gone once signed in', getComputedStyle(document.getElementById('loginScreen')).display === 'none');
}

// Plan's Week and the date sheet, driven the way a first-time user would: type, pick, press.
async function planner(mode) {
  const phone = /phone/.test(mode), D = '2027-01-21', W = '2027-01-17', T = await import('/thirteen-core.js');
  const sheet = () => document.querySelector('dialog.lfd[open]'), S = (sel) => { const e = sheet()?.querySelector(sel); if (!e) throw new Error('not on the sheet: ' + sel); return e; };
  const set = (name, value) => type(S(`[name="${name}"]`), value), tap = (l, v) => S(`[data-l="${l}"]${v === undefined ? '' : `[data-v="${v}"]`}`).click(), done = async () => { tap('done'); await settle(); };
  const act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`), undo = async () => { act('undo'); await settle(); };
  const leave = async () => { document.activeElement?.blur(); await sleep(60); }, enter = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const fits = async (name) => { for (const w of phone ? [320, 375, 414] : [0]) { if (w) view().style.maxWidth = w + 'px'; await sleep(40); check(`${name} fits${w ? ' ' + w + 'px' : ''}`, view().scrollWidth <= view().clientWidth + 1, `${view().scrollWidth} > ${view().clientWidth}`); view().style.maxWidth = ''; } };
  const lines = () => Object.entries(saved().tactics || {}).filter(([, x]) => !x.gone && x.w === W), rec = (t) => lines().find(([, x]) => x.t === t)?.[1], idOf = (t) => lines().find(([, x]) => x.t === t)?.[0];
  const row = (t) => [...view().querySelectorAll('.l-wline:not(.vacant)')].find((b) => (b.querySelector('textarea')?.value ?? b.querySelector('.l-wt').textContent) === t), add = (l) => $(`.l-wline[data-id="new${l}"] textarea`);
  const tier = (n) => [...view().querySelectorAll('.t' + n + ' .l-wline:not(.vacant) textarea')].map((e) => e.value).join('|'), write = (l, t) => { const e = add(l); e.focus(); type(e, t); return e; };

  // three levels in one list
  tab('week');
  check('the week has three levels, one empty line in each', [...view().querySelectorAll('.l-tier h2')].map((h) => h.textContent).join() === 'Bare minimum,We have time,Best case' && view().querySelectorAll('.l-wline.vacant').length === 3 && /Write the bare minimum first/.test(text()));
  act('pwadd', 1); check('its circle starts the line', document.activeElement === add(1));
  type(add(1), 'Read <b>aloud</b>');
  check('a line opens its bar and the next empty one waits', row('Read <b>aloud</b>').matches('.open') && row('Read <b>aloud</b>').querySelector('.l-wbar').offsetHeight > 40 && !!add(1));
  enter(); check('Enter goes on to the next line', document.activeElement === add(1)); type(add(1), 'Dishes'); await leave();
  write(2, 'Third workout'); await leave(); write(3, 'Cost the idea'); await leave(); await settle();
  check('each is saved at its level', lines().length === 4 && !rec('Dishes').l && rec('Third workout').l === 2 && rec('Cost the idea').l === 3 && !view().querySelector('.lr b b'), JSON.stringify(saved().tactics));
  check('and drawn there', tier(1) === 'Read <b>aloud</b>|Dishes' && tier(2) === 'Third workout' && tier(3) === 'Cost the idea' && /Bare minimum: 0 of 2 done/.test(text()), tier(1));

  // the bar: a day, a person, a crest
  const on = (t) => row(t).querySelector('textarea').focus(), inBar = (t, a, v) => row(t).querySelector(`.l-wbar [data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  on('Dishes'); check('nothing to show, nothing shown', !row('Dishes').querySelector('.l-wtag'));
  inBar('Dishes', 'pwbar').click(); check('days that are gone cannot be picked', inBar('Dishes', 'pwday', '2027-01-20').disabled && !inBar('Dishes', 'pwday', D).disabled); inBar('Dishes', 'pwday', D).click();
  check('the cursor stays on the line', document.activeElement === row('Dishes').querySelector('textarea'));
  inBar('Dishes', 'pwwho').click(); inBar('Dishes', 'pwwho').click(); inBar('Dishes', 'pwwear', 'chores').click(); await leave(); await settle();
  check('day, person and crest are saved', rec('Dishes').o === 'her' && rec('Dishes').c.join() === 'chores' && T.lineDay(saved(), idOf('Dishes')) === D, JSON.stringify(rec('Dishes')));
  check('and stand at the end of the line', /Thu/.test(row('Dishes').querySelector('.l-wtag').textContent) && !!row('Dishes').querySelector('.l-wtag .l-wear'));
  check('the day shows it', /Dishes/.test($(`.l-wday[data-v="${D}"]`).getAttribute('aria-label')));
  tab('day'); const i = saved().days[D].items.findIndex((x) => x.w === idOf('Dishes'));
  check('it is on Today, with its crest', i >= 0 && $(`[data-k="text-${i}"]`).value === 'Dishes' && !!$(`.l-item[data-i="${i}"] .l-tagged .l-wear`), String(i));
  press(`[data-k="done-${i}"]`); tab('week'); check('ticked on Today, ticked in the week', row('Dishes').matches('.done') && /Bare minimum: 1 of 2 done/.test(text()));
  act('pwring', idOf('Dishes')); await settle(); check('and the other way round', !saved().days[D].items[i].done && !row('Dishes').matches('.done')); act('pwring', idOf('Dishes'));
  act('pwring', idOf('Read <b>aloud</b>')); check('a done bare minimum says it is enough', /That is enough/.test(text())); await settle();
  on('Third workout'); inBar('Third workout', 'pwbar').click(); inBar('Third workout', 'pwday', '2027-01-23').click(); await leave(); await settle();
  check('a later day waits for its day', T.lineDay(saved(), idOf('Third workout')) === '2027-01-23' && /Third workout/.test($('.l-wday[data-v="2027-01-23"]').textContent));
  await fits('Week');
  on('Third workout'); if (phone) { view().style.maxWidth = '320px'; await sleep(40); check('the bar can be pressed at 320px', [...row('Third workout').querySelectorAll('.l-wbar > button')].every((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44) && row('Third workout').querySelector('.l-wbar .l-slide').offsetWidth > 100); view().style.maxWidth = ''; } await leave();

  // rubbing out, and back
  const r = row('Dishes').querySelector('textarea'); r.focus(); type(r, ''); check('an emptied line stays while the cursor is in it', r.isConnected); await leave(); await settle();
  check('then it goes, and what was done stays on its day', !idOf('Dishes') && saved().days[D].items[i].done && /Removed “Dishes”/.test(text()), JSON.stringify(saved().days[D])); await undo();
  check('undo brings it back whole', rec('Dishes')?.o === 'her' && T.lineDay(saved(), idOf('Dishes')) === D && row('Dishes').matches('.done'), JSON.stringify([rec('Dishes'), saved().days[D]]));
  { const e = row('Third workout').querySelector('textarea'), sat = () => saved().days['2027-01-23']?.items.some((x) => x.t === 'Third workout'), had = sat(); e.focus(); type(e, ''); await leave(); await settle(); check('one still to do leaves its day too', had && !sat() && !idOf('Third workout'), JSON.stringify(saved().days['2027-01-23'])); await undo(); check('and comes back to it', sat() && rec('Third workout')?.l === 2); }
  { write(3, 'Short lived'); await leave(); const e = row('Short lived').querySelector('textarea'); e.focus(); type(e, ''); add(1).focus(); check('the undo bar shows while the next line is being written', /Removed “Short lived”/.test(text()) && document.activeElement === add(1)); await leave(); await settle(); }
  { const e = write(3, 'Halfway'); window.__remote('users/test/thirteen/state', JSON.parse(JSON.stringify(saved()))); await sleep(100); check('a sync leaves the line you are writing alone', e.isConnected && document.activeElement === e); type(e, ''); await leave(); await settle(); check('a line that was never finished goes quietly', !idOf('Halfway') && !/Removed “Halfway/.test(text())); }

  // the weeks before and after
  act('lrmove', 7); check('the next week starts empty and offers this one', !row('Dishes') && /Start with last week’s 4 lines/.test(text())); act('pwcopy'); await settle();
  check('copied, with nothing ticked', Object.values(saved().tactics).filter((x) => !x.gone && x.w === '2027-01-24').length === 4 && !$('.l-wline.done'));
  view().querySelector('.l-wline:not(.vacant) .l-rb').click(); check('a week to come cannot be ticked', !$('.l-wline.done'));
  act('lrmove', -7); act('lrmove', -7); check('a week that is gone can only be read', !$('.l-tiers textarea') && /No bare minimum was written/.test(text())); act('lrmove', 7);
  act('pwpick', '2027-01-20'); check('a day of the strip shows what is on it', $('.l-wday[aria-pressed="true"]').dataset.v === '2027-01-20'); act('pwpick', D);

  // the date sheet
  act('dateadd'); check('Add a date opens on the chosen day', S('[name="date"]').value === D && !sheet().querySelector('[name="kind"]'));
  tap('done'); check('it needs a name', /Give it a name first/.test(S('.lfd-er').textContent) && !!sheet());
  set('title', 'Club <i>night</i>'); set('date', '2027-01-05'); set('repeat', 'week2'); tap('on', 2); tap('on', 4); set('until', '2027-02-04');
  tap('more'); tap('wear', 'chores'); check('what was typed stays', S('[name="title"]').value === 'Club <i>night</i>' && S('[data-l="on"][data-v="4"]').getAttribute('aria-pressed') === 'true'); await done();
  const duty = (t) => Object.entries(saved().duties).find(([, d]) => d.title === t && !d.gone) || [], rounds = (t) => T.duties(saved(), '2027-01-01', '2027-12-31').filter((d) => d.title === t && d.kind !== 'prep').map((d) => d.date);
  const [cid, club] = duty('Club <i>night</i>');
  check('saved: two days, every second week, until the end', !sheet() && club?.repeat === 'week2' && club.on.join() === '2,4' && rounds('Club <i>night</i>').length === 6, JSON.stringify([club, rounds('Club <i>night</i>')]));
  check('it is on its day, and its crest too', /Club <i>night/.test($(`.l-wday[data-v="${D}"]`).textContent) && !$('.l-wdays i i') && cards('tags').some((t) => t.crests.join() === 'chores'));
  const club1 = () => press(`.l-wag[data-id="${cid}"]`);
  const N = 'Club <i>night</i>', which = async (v) => { tap('which', v); await settle(); };
  club1(); check('its line opens it on that day', S('[name="title"]').value === N && S('[name="date"]').value === D); tap('done'); check('nothing changed, nothing asked', !sheet());
  club1(); tap('remove'); check('removing asks which ones', /Remove which ones/.test(sheet().textContent) && [...sheet().querySelectorAll('.dt-pick b')].map((b) => b.textContent).join('|') === 'Only Thu 21 Jan|Thu 21 Jan and all after it' && document.activeElement.dataset.v === 'one', sheet().textContent);
  tap('noask'); check('Go back leads back', S('[name="title"]').value === N); tap('remove'); await which('one');
  check('only one is gone', !sheet() && saved().duties[cid].ex[D] === '' && rounds(N).length === 5 && /Removed “Club <i>night<\/i>” of/.test(text())); await undo(); check('and brought back', !saved().duties[cid].ex);
  club1(); set('date', '2027-01-22'); tap('done'); await which('one');
  check('one moved', saved().duties[cid].ex[D] === '2027-01-22' && rounds(N).includes('2027-01-22') && rounds(N).length === 6); act('pwpick', '2027-01-22');
  club1(); check('a moved one opens on its new day', S('[name="date"]').value === '2027-01-22'); tap('back'); await settle(); check('put back, and the sheet says so', !saved().duties[cid].ex && !/Put back/.test(sheet().textContent) && S('[name="date"]').value === D); tap('done'); check('with nothing left to save', !sheet()); act('pwpick', D);
  club1(); set('title', 'Quiz night'); set('time', '20:00'); tap('done'); await which('one');
  check('one changed, the others not', rounds('Quiz night').join() === D && rounds(N).length === 5 && !duty('Quiz night')[1].repeat && duty('Quiz night')[1].time === '20:00' && cards('tags').filter((t) => t.crests.join() === 'chores').length === 2, JSON.stringify(saved().duties)); await undo(); check('undo takes both back', !duty('Quiz night')[1] && rounds(N).length === 6);
  club1(); set('title', 'Club evening'); tap('done'); await which('rest'); const [eid, eve] = duty('Club evening');
  check('this one and all after it', rounds(N).join() === '2027-01-05,2027-01-07,2027-01-19' && rounds('Club evening').join() === '2027-01-21,2027-02-02,2027-02-04' && eve.repeat === 'week2', JSON.stringify([rounds(N), rounds('Club evening')])); await undo(); check('undone in one go', saved().duties[eid].gone && rounds(N).length === 6);
  club1(); set('repeat', 'week'); tap('done'); check('a new repeat can only go on from here', sheet().querySelectorAll('.dt-pick').length === 1 && /and all after it/.test(sheet().textContent)); tap('cancel');
  club1(); set('date', '2027-01-19'); tap('done'); check('a day it already has is for this one only', sheet().querySelectorAll('.dt-pick').length === 1 && /Only Thu 21 Jan/.test(sheet().textContent) && /cannot repeat from here/.test(sheet().textContent)); tap('cancel');
  club1(); tap('remove'); await which('rest'); check('removed from here on', !saved().duties[cid].gone && rounds(N).length === 3); await undo();
  tab('day'); press(`.l-lib[data-id="${cid}"]`); check('Today opens it too', S('[name="date"]').value === D); tap('cancel');
  tab('cycle'); press('[data-tab="setup"]'); press(`[data-act="dateopen"][data-id="${cid}"]`); check('the full list changes every one', /changes every one/.test(sheet().textContent)); set('title', 'Club evening'); await done(); check('at once', rounds('Club evening').length === 6);
  press(`[data-act="dateopen"][data-id="${cid}"]`); tap('remove'); await settle(); check('removed, with an undo bar', !!saved().duties[cid].gone && /Removed “Club evening”/.test(text())); await undo(); check('undo restores it', !saved().duties[cid].gone);
  { // the later half of a rule that was cut in two: the 31st, from February on
    const seed = JSON.parse(JSON.stringify(saved())); seed.duties.z31 = { title: 'Month end', date: '2027-01-31', from: '2027-02-28', repeat: 'month', until: '2027-04-30', u: Date.now() }; window.__remote('users/test/thirteen/state', seed); await sleep(100);
    const z = () => saved().duties.z31, openZ = () => press('[data-act="dateopen"][data-id="z31"]');
    openZ(); check('a later half opens on its own first day', S('[name="date"]').value === '2027-02-28'); set('title', 'Pay day'); if (S('[data-l="more"]')) tap('more'); tap('wear', 'chores'); await done(); const worn = () => cards('tags').filter((t) => t.crests.join() === 'chores').length, wore = worn();
    check('a new name keeps its days', z().date === '2027-01-31' && z().from === '2027-02-28' && rounds('Pay day').join() === '2027-02-28,2027-03-31,2027-04-30', JSON.stringify(z()));
    check('changing them all can be undone', /Changed “Pay day”/.test(text())); await undo(); check('and is, with its crests', z().title === 'Month end' && worn() === wore - 1, JSON.stringify(cards('tags')));
    openZ(); set('date', '2027-02-15'); await done(); check('a new day starts from that day', !z().from && rounds('Month end').join() === '2027-02-15,2027-03-15,2027-04-15', JSON.stringify(z()));
    openZ(); tap('remove'); await settle(); act('undoclose'); }
  press('[data-tab="plan"]'); act('lrtab', 'week'); act('pwpick', D);

  // what else: the week, on Today
  tab('day'); check('it is folded away', !$('.l-else .l-tier')); press('[data-act="lrelse"]'); const el = (t) => [...view().querySelectorAll('.l-else .l-wline')].find((x) => x.querySelector('.l-wt').textContent.includes(t));
  check('it opens the week in its levels', $('.l-else .t2') && !!el('Third workout') && !!el('Dishes') && !$('.l-else textarea'), $('.l-else').textContent);
  { const at = () => saved().days[D].items.findIndex((x) => x.t === 'Third workout'), b = el('Third workout').querySelector('[data-act="lrpull"]'), room = saved().days[D].items.slice(1).some((x) => !x.t.trim()); check('a line can be put on today when there is room', !!b === room, String(room)); if (b) { b.click(); await settle(); check('and then it is there', at() > 0 && /On today/.test(el('Third workout').textContent)); } }
  { const id = idOf('Third workout'); el('Third workout').querySelector('.l-rb').click(); await settle(); check('ticked here, ticked in the week', T.tacticDone(saved(), id) && el('Third workout').matches('.done')); el('Third workout').querySelector('.l-rb').click(); await settle(); check('and unticked', !T.tacticDone(saved(), id)); }
  await fits('Today, opened'); press('[data-k="else-week"]'); check('Plan the week leads there', !!$('.l-tiers') && $('.l-wday[aria-pressed="true"]').dataset.v === D);
  act('dateadd'); set('title', 'Preach'); set('date', '2027-02-14'); set('ready', '7'); check('getting ready asks for what', document.activeElement.name === 'pt0'); set('pt0', 'Outline'); set('ready', '1'); await done();
  check('it is saved with its days before', JSON.stringify(duty('Preach')[1].prep) === '[{"t":"Outline","n":7},{"t":"Get ready","n":1}]', JSON.stringify(duty('Preach')[1]));
  act('dateadd'); set('title', 'Slip'); S('[name="date"]').type = 'text'; set('date', '0027-01-05'); tap('done'); check('a year typed halfway is refused', /Check the year/.test(sheet().textContent) && !duty('Slip')[1]); tap('cancel');
  act('dateadd'); set('title', 'Backwards'); tap('more'); set('end', '2027-01-01'); tap('done'); check('a last day before the day is refused', /last day is before/.test(sheet().textContent) && S('[name="title"]').value === 'Backwards'); tap('cancel');

  // the year
  tab('year'); act('dateadd'); set('title', 'Trip <i>'); set('date', '2027-04-28'); tap('more'); set('end', '2027-06-20'); await done();
  const trip = () => [...view().querySelectorAll(`.l-yb[data-id="${duty('Trip <i>')[0]}"]`)];
  check('a run goes through three months of the year', trip().length === 3 && !$('.l-yb i'), String(trip().length)); trip()[1].click(); check('and opens from there', S('[name="end"]').value === '2027-06-20'); tap('cancel');
  act('dateadd'); set('title', 'Read <b>three</b>'); tap('more'); tap('noday'); set('m', '2027-08'); await done();
  const some = () => Object.entries(saved().someday).find(([, x]) => x.t === 'Read <b>three</b>' && !x.gone), openSome = () => press(`[data-act="dateopen"][data-some="${some()[0]}"]`);
  check('something without a day stands with its month', some()?.[1].m === '2027-08' && /Read <b>three/.test($('.l-ysome').textContent)); openSome(); tap('remove'); await settle(); check('it can go', !some()); await undo(); check('and come back', !!some());
  press('[data-act="lrtab"][data-v="cycle"]'); press('[data-tab="setup"]'); check('and is in the full list, whatever its year', /Read <b>three<\/b>\s*August 2027/.test(text())); press('[data-tab="plan"]'); tab('year');
  openSome(); tap('noday'); set('date', '2027-08-14'); await done(); check('given a day, it moves onto the calendar', !some() && duty('Read <b>three</b>')[1]?.date === '2027-08-14' && !$('.l-ysome')); await fits('the year');
  const box = () => $('.l-year'), heads = () => [...view().querySelectorAll('.l-yh span')].map((e) => e.textContent), day1 = (k) => $(`[data-k="lb-${k}"]`), left = (el) => Math.round(el.getBoundingClientRect().left), top = (el) => el.getBoundingClientRect().top;
  check('the year starts lined up by weekday, with the weekdays on top', heads().length === 37 && heads().slice(0, 7).join() === 'Su,Mo,Tu,We,Th,Fr,Sa' && left(day1('2027-01-03')) === left(day1('2027-02-07')) && day1('2027-08-14').textContent === '14');
  box().scrollTop = 9999; check('the names of the days stay on top', Math.abs(top($('.l-yh')) - top(box())) < 1); box().scrollTop = 0;
  if (!phone) { const b = box().getBoundingClientRect(); check('all twelve months are on the screen at once', view().querySelectorAll('.l-ym').length === 12 && box().scrollHeight <= box().clientHeight + 1 && box().scrollWidth <= box().clientWidth + 1 && b.bottom <= innerHeight, `${box().scrollHeight} in ${box().clientHeight}, ends at ${b.bottom} of ${innerHeight}`); }
  act('lryby', 'date'); check('Dates puts the 1st under the 1st, with 1 to 31 on top', heads().join() === Array.from({ length: 31 }, (_, i) => i + 1).join() && left(day1('2027-08-01')) === left(day1('2027-02-01')) && day1('2027-08-14').textContent === 'S' && $('[data-act="lryby"][data-v="date"]').getAttribute('aria-pressed') === 'true'); await fits('the year by date');
  tab('week'); tab('year'); check('and it is remembered', heads().length === 31 && localStorage.getItem('patch-year-by') === 'date'); act('lryby', 'day'); check('and Weekdays brings them back', heads().length === 37);
  tab('cycle'); press('[data-tab="setup"]'); check('every date is in the list', /Preach/.test($('.t13-dates').textContent) && /Club evening/.test($('.t13-dates').textContent)); press('[data-tab="plan"]'); check('and Back leads back', !!$('.l-plan2'));
  for (const w of phone ? [320, 375] : []) { act('lrtab', 'week'); act('dateadd'); tap('more'); set('repeat', 'week'); const d = sheet(), b = d.querySelector('.lfd-body'); d.style.width = d.style.maxWidth = w + 'px'; await sleep(40); check(`the date sheet fits ${w}px`, b.scrollWidth <= b.clientWidth + 1, `${b.scrollWidth} > ${b.clientWidth}`); tap('cancel'); }
  check('nothing says energy any more', !/energy/i.test(document.body.innerText));
  window.go('t13');
}

async function shot(name) {
  await seed();
  const state = JSON.parse(JSON.stringify(saved()));
  const id = (n) => goalId(n);
  const day = (d, ...items) => { state.days[`2027-01-${String(d).padStart(2, '0')}`] = { items: items.map(([t, n, done]) => ({ t, g: id(n), done })), u: Date.now() }; };
  day(6, ['Scope the trend pages', 'Work', true]); day(9, ['Plan phase one', 'Build', true], ['Fix sync', 'Build', true]);
  day(12, ['Pull the sales data', 'Work', true]); day(13, ['Sermon notes', 'Build', true]); day(14, ['Term plan', 'Family', true]);
  day(18, ['Close the access list', 'Work', true]); day(19, ['Outline the trend page', 'Work', true], ['Ten frame', 'Family', true]);
  day(20, ['Draft the trend page', 'Work', true]); day(21, ['Send the trend page', 'Work', false], ['Outline Sunday message', 'Build', false], ['Print the ten frame', 'Family', false]);
  state.years = { 2027: { t: 'Strong, present and ahead of month-end', u: 1 } };
  Object.assign(state.goals[id('Family')], { title: 'Down to 94 kg', drive: 'Full workout', per: 3, from: 98, to: 94, unit: 'kg', u: Date.now() });
  Object.assign(state.goals[id('Work')], { drive: 'One-hour block on the pack', per: 4, u: Date.now() });
  state.drives = {}; for (const d of ['04', '06', '08', '11', '14', '18', '20']) state.drives[`${id('Family')}~2027-01-${d}`] = { n: 1, u: 1 };
  for (const d of ['04', '05', '06', '07', '12', '18']) state.drives[`${id('Work')}~2027-01-${d}`] = { n: 1, u: 1 };
  state.marks = { [`${id('Family')}~2027-01-17`]: { v: 97.1, u: 1 } };
  state.tactics = { t1: { w: '2027-01-17', t: 'Send the trend page', g: id('Work'), u: 1 }, t2: { w: '2027-01-17', t: 'Draft the sync check', g: id('Build'), u: 1 }, t3: { w: '2027-01-10', t: 'Book the venue', g: id('Build'), u: 1 }, t4: { w: '2027-01-17', t: 'Read aloud, 15 minutes', o: 'her', c: ['kids'], u: 1 }, t5: { w: '2027-01-17', t: 'Floors, and one more load of laundry', l: 2, o: 'me', c: ['chores'], u: 1 }, t6: { w: '2027-01-17', t: 'Third workout', l: 2, g: id('Family'), d: '2027-01-23', u: 1 }, t7: { w: '2027-01-17', t: 'Cost the best idea', l: 3, u: 1 } };
  Object.assign(state.days['2027-01-21'].items[0], { w: 't1', at: '06:30' });
  Object.assign(state.duties, {
    s4: { title: 'Budget review', date: '2027-02-16', u: 1, kind: 'deadline', area: 'work' },
    s5: { title: 'Gym', date: '2027-01-04', u: 1, kind: 'commitment', repeat: 'week', on: [1, 3, 5], area: 'health' },
    s1: { title: 'Preach', area: 'faith', date: '2027-02-14', u: 1, prep: [{ t: 'Choose text', n: 21 }, { t: 'Outline', n: 10 }, { t: 'Slides', n: 4 }, { t: 'Run-through', n: 1 }] },
    s2: { title: 'DGroup', area: 'faith', date: '2027-01-08', u: 1, kind: 'commitment', repeat: 'week', time: '19:00' },
    s3: { title: 'Family trip', area: 'family', date: '2027-03-18', end: '2027-03-20', u: 1, prep: [{ t: 'Book stay', n: 40 }, { t: 'Pack', n: 1 }] },
  });
  if (/year/.test(name)) {
    const add = (key, title, area, date, end) => { state.duties[key] = { title, area, date, u: 1, ...(end ? { end } : {}) }; };
    add('l1', 'Build the scoreboard', 'build', '2027-02-01', '2027-03-12'); add('l2', 'Half-marathon training', 'health', '2027-03-16', '2027-05-14'); add('l3', 'Half marathon', 'health', '2027-05-15'); add('l4', 'Year-end close', 'work', '2027-06-21', '2027-07-09');
    add('l6', 'Homeschool term two', 'family', '2027-08-02', '2027-10-15'); add('l7', 'Camping', 'family', '2027-06-17', '2027-06-18'); add('l10', 'Christmas break', 'family', '2027-12-20', '2027-12-31');
    state.someday = { a: { m: '2027-02', t: 'Learn the new design tool', area: 'build', u: 1 }, c: { m: '2027-08', t: 'Read 3 novels', area: 'health', u: 1 } };
  }
  window.__remote('users/test/thirteen/state', state);
  await settle();
  if (name === 'habits') { window.go('today'); return; }
  const at = name.replace(/^phone-|-(dates-)?(laptop|wide)$|-(open|days|more|date|dates|datemore|dateround|else|ask)$/g, ''); tab({ today: 'day', setup: 'goals' }[at] || at);
  if (at === 'setup') press('[data-tab="setup"]');
  if (/-dates/.test(name)) press('[data-act="lryby"][data-v="date"]');
  if (/-more$/.test(name) && at === 'today') more();
  if (/-lift$/.test(name)) press('[data-act="lrlift"]');
  if (/-(open|days)$/.test(name)) { $('.t2 textarea').focus(); if (/days/.test(name)) press('.l-wline.open [data-act="pwbar"]'); return; }
  if (/-else$/.test(name)) press('[data-act="lrelse"]');
  if (/-(ask|dateround)$/.test(name)) { press('[data-act="pwpick"][data-v="2027-01-22"]'); press('.l-wag[data-id="s2"]'); if (/ask/.test(name)) { const t = document.querySelector('.dt [name="title"]'); t.value = 'DGroup at ours'; t.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.dt [data-l="done"]').click(); } return; }
  if (/-date(more)?$/.test(name)) { press('.l-wag[data-id="s2"], [data-act="dateadd"]'); if (/datemore/.test(name)) document.querySelector('.dt [data-l="more"]').click(); return; }
  document.activeElement?.blur();
}

await sleep(600);
await real(() => store.uid === 'test' && ['goals', 'visions', 'journal', 'tags'].every((c) => store.cards.heard(c)));      // the account's box is open
await sleep(100);
try {
  if (/^patch/.test(params.get('run') || '')) { const m = await import('/tests/patch-drive.js'); await m.run({ mode: params.get('run'), check, sleep: async (n) => { await sleep(n); if (n > 900) await settle(); } }); }
  else if (/^row/.test(params.get('run') || '')) { const m = await import('/tests/row-drive.js'); await m.run({ mode: params.get('run'), $, text, view, press, type, choose, check, saved, settle, sleep, tab, more, seed, cards, goalId, real }); }
  else if (/^week/.test(params.get('run') || params.get('shot') || '')) { const m = await import('/tests/week-drive.js'); await m[/late/.test(params.get('run')) ? 'late' : params.get('run') ? 'run' : 'shot']({ mode: params.get('run') || params.get('shot'), $, text, view, press, type, choose, check, saved, settle, sleep }); }
  else if (/^check/.test(params.get('run') || params.get('shot') || '')) { const m = await import('/tests/check-drive.js'); await m[params.get('run') === 'check-late' ? 'late' : params.get('run') ? 'run' : 'shot']({ mode: params.get('run') || params.get('shot'), $, text, view, press, type, choose, check, saved, settle, sleep }); }
  else
  if (params.get('shot')) await shot(params.get('shot').replace(/^pc-/, ''));
  else if (/^plan/.test(params.get('run'))) { await seed(); await planner(params.get('run')); }
  else { await run(params.get('run')); }
} catch (e) { check('driver', false, e.stack); }
if (!params.get('shot')) {
  check('no error in the page', !broke.length, broke.join(' | '));
  const pre = document.createElement('pre');
  pre.id = 'result';
  pre.textContent = results.join('\n');
  document.body.appendChild(pre);
}
