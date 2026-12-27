// Uses the screen the way a person would: type, pick, press. Then checks what was saved.
import { store } from '/store.js';
const params = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const view = () => document.getElementById('view-t13');
const $ = (sel) => view().querySelector(sel);
const text = () => view().textContent.replace(/\s+/g, ' ');
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`);
const press = (sel) => { const el = $(sel); if (!el) throw new Error('nothing to press: ' + sel); el.click(); };
const type = (el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
const choose = (el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
const saved = () => window.__db['users/test/thirteen/state'];
// The clock here runs ahead of the browser's own storage. A request stops it, so this waits in real time.
const real = async (f) => { for (let i = 0; i < 3000 && !f(); i++) { await fetch('/tests/clock.js', { cache: 'no-store' }); await sleep(1); } };
const settle = async () => { await sleep(900); await real(() => window.__offline || window.__deny || !store.cards.waiting()); };

const tab = (v) => press(`[data-act="lrtab"][data-v="${v}"]`);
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
  check('13 weeks opens first', view().classList.contains('active'));
  check('starts with no invented goals', /None chosen yet|Choose your goals/.test(text()));
  check(mode === 'phone' ? 'the phone opens on Today' : 'the PC opens on 4 weeks', $('.l-tab[aria-current]').dataset.v === (mode === 'phone' ? 'day' : 'block'));
  await seed();
  check('three goals saved, each with its card', Object.keys(saved()?.goals || {}).length === 3 && cards('goals').length === 3 && cards('goals').every((c) => saved().goals[c.cycles['2027-01-03'].g]), JSON.stringify(saved()?.goals));
  check('a fourth is refused', await (async () => { const f = $('form[data-form="newgoal"]'); f.elements.t.value = 'One more'; f.requestSubmit(); await sleep(30); goalOn('One more').querySelector('[data-act="lrpick"]').click(); await sleep(30); return /Three are chosen already/.test(text()) && Object.values(saved().goals).filter((g) => !g.gone).length === 3; })());
  tab('day');
  check('Today lists what is coming up', /Coming up/.test(text()) && /Draft report/.test(text()));

  type($('[data-k="text-0"]'), 'Send the trend page');
  choose($('[data-k="goal-0"]'), goalId('Work'));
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

  choose($('[data-k="goal-0"]'), ''); await settle();
  check('a tick with no goal says it is not counted', /Not counted: pick a goal/.test(text()));
  choose($('[data-k="goal-0"]'), goalId('Work')); await settle();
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
  tab('day'); $('form[data-form="tactic"]').requestSubmit();
  check('an empty tactic says what to do', /Write the tactic first/.test(text()));
  for (const t of ['Draft the page', 'Send <i>it</i>']) { const f = $('form[data-form="tactic"]'); f.elements.t.value = t; f.elements.g.value = goalId('Work'); f.requestSubmit(); }
  await settle();
  check('tactics belong to this week', Object.values(saved().tactics).filter((t) => t.w === '2027-01-17').length === 2 && /Push week: aim for about 5. 0 of 2 done/.test(text()), text().slice(0, 900));
  press('.t13-tactics [data-act="pull"]'); await settle();
  check('Do today fills the empty line with its goal', saved().days['2027-01-21'].items[2].t === 'Draft the page' && saved().days['2027-01-21'].items[2].g === goalId('Work'));
  press('.t13-tactics [data-act="pull"]');
  check('a full day says so', /All three lines for today are used/.test(text()));
  press('[data-k="done-2"]'); await settle();
  check('ticking the day ticks the week', /1 of 2 done/.test($('.t13-tactics').textContent) && board('Work', '2 of 16 steps'));
  choose($('[data-k="at-0"]'), '06:30'); await settle();
  check('must-do has a time and says what it moves', saved().days['2027-01-21'].items[0].at === '06:30' && /Moves: Trend pages in the pack/.test(text()));
  check('no typed markup became real', !view().querySelector('b b, .t13-tactics i'));
  check('Why it matters joins today to the year', /Today ?Send the trend page.*This week.*4 weeks.*13 weeks ?Trend pages in the pack/.test($('.l-why').textContent.replace(/\s+/g, ' ')), $('.l-why')?.textContent);
  if (mode === 'phone') for (const w of [320, 375, 414]) {
    view().style.maxWidth = w + 'px'; await sleep(60);
    const box = $('[data-k="goal-0"]').getBoundingClientRect(), edge = $('.l-item').getBoundingClientRect();
    check(`goal menu is usable at ${w}px`, box.width >= 120 && box.left >= edge.left && view().scrollWidth <= view().clientWidth + 1, `${box.width} ${view().scrollWidth}`);
    view().style.maxWidth = '';
  }
  await editGoal('Family'); type($('[data-k="ed-aim"]'), 'half typed'); $('[data-k="ed-aim"]').blur();
  window.__remote('users/test/thirteen/state', JSON.parse(JSON.stringify(saved()))); await sleep(300);
  check('a half-changed goal stays through a sync', $('[data-k="ed-aim"]')?.value === 'half typed'); press('[data-act="lredclose"]');
  tab('cycle');
  $(`[data-k="dr-${goalId('Family')}"]`).focus(); $(`[data-k="du-${goalId('Family')}"]`).focus(); press(`[data-k="du-${goalId('Family')}"]`);
  check('focus stays on the card when minus reaches zero', document.activeElement?.dataset.k === 'dr-' + goalId('Family'), document.activeElement?.outerHTML.slice(0, 80));
  check('nothing runs off the side', view().scrollWidth <= view().clientWidth + 1, `${view().scrollWidth} > ${view().clientWidth}`);
  tab('day'); press('[data-k="done-2"]'); type($('[data-k="text-2"]'), ''); await settle();
  check('emptying the line gives the tactic back', /0 of 2 done/.test((tab('goals'), tab('day'), $('.t13-tactics').textContent)));

  if (mode === 'desk') {
    tab('block');
    check('4 weeks draws 28 days', view().querySelectorAll('.l-box').length === 28);
    check('today is lit, with what was done', !!$('.l-box.now .l-did'), $('.l-box.now')?.outerHTML);
    press('.l-box[data-v="2027-01-19"]');
    check('a past day is read only', !$('[data-act="done"]') && !!$('[data-k="back-today"]') && /Tuesday 19 January/.test(text()));
    tab('block'); $('.l-box[data-v="2027-01-19"]').focus();
    const hit = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    hit('ArrowLeft'); hit('ArrowUp');
    check('arrow keys walk the days', document.activeElement.dataset.v === '2027-01-11', document.activeElement.dataset.v);
    tab('week'); press('[data-act="lrmove"][data-v="7"]');
    check('next week shows', /Week 4, 24 to 30 January/.test(text()), text().slice(0, 300));
    tab('day'); check('back to today', !!$('[data-act="done"]'));

    window.go('plan');
    check('Plan has its own place in the menu', document.getElementById('nav-plan').getAttribute('aria-current') === 'page' && !document.getElementById('nav-t13').hasAttribute('aria-current') && !$('.lr'));
    const panel = () => $('.t13-side2').getBoundingClientRect(), addBtn = () => $('.t13-planform [type="submit"]').getBoundingClientRect();
    const inView = () => addBtn().top >= 0 && addBtn().bottom <= innerHeight;
    $('.t13-planmain').scrollTop = 300;
    const left = $('.t13-planmain').scrollTop, box0 = JSON.stringify(panel()), seen = inView();
    for (let i = 0; i < 8; i++) press('[data-act="addprep"]');
    check('adding preparation never moves the page or hides Add', left > 0 && seen && inView() && $('.t13-planmain').scrollTop === left && JSON.stringify(panel()) === box0 && view().scrollTop === 0, `${left} ${$('.t13-planmain').scrollTop} ${seen} ${inView()} ${view().scrollTop}`);
    check('the new line is in sight', document.activeElement.name === 'pt7' && document.activeElement.getBoundingClientRect().bottom <= addBtn().top);
    press('[data-act="planclear"]');
    check('the rhythm is explained', /Start.*Build.*Push This week.*Reset/.test($('.t13-rhythm').textContent.replace(/\s+/g, ' ')));
    press('[data-act="rhythm"]'); check('and can be hidden', !$('.t13-rhythm')); press('[data-act="rhythm"]');
    check('plan draws 7 days by 13 weeks', view().querySelectorAll('.pd').length === 91 && view().querySelectorAll('.pw').length === 13);
    const set = (name, value) => type($(`.t13-planform [name="${name}"]`), value);
    press('.pd[data-day="2027-02-14"]');
    check('clicking a day sets the date', $('.t13-planform [name="date"]').value === '2027-02-14');
    set('title', 'Preach <b>'); press('[data-act="addprep"]');
    check('adding preparation keeps what was typed', $('.t13-planform [name="title"]').value === 'Preach <b>');
    set('pt0', 'Outline'); set('pn0', '7');
    $('.t13-planform').requestSubmit(); await settle();
    check('preparation lands a week before', /Outline/.test($('.pd[data-day="2027-02-07"]').textContent) && !$('.pd b b'));
    for (let i = 0; i < 10; i++) press('[data-act="addprep"]');
    $('.t13-side2').scrollTop = 200;
    const down = $('.t13-side2').scrollTop; press('.pe.event[data-act="planopen"]');
    check('another entry opens from its top', down > 0 && $('.t13-side2').scrollTop === 0 && /Change this/.test($('.t13-planform').textContent), String(down));
    press('[data-act="planclear"]');
    set('title', 'DGroup'); set('date', '2027-01-08'); choose($('.t13-planform [name="kind"]'), 'commitment');
    $('.t13-planform [name="repeat"]').value = 'week'; $('.t13-planform [name="repeat"]').dispatchEvent(new Event('input', { bubbles: true }));
    $('.t13-planform').requestSubmit(); await settle();
    check('a weekly commitment fills its column', view().querySelectorAll('.pe.commitment[data-id]').length === 13);
    press('.pd[data-day="2027-02-14"] .pe.event'); set('date', '2027-02-21'); $('.t13-planform').requestSubmit(); await settle();
    check('moving the event moves its preparation', /Outline/.test($('.pd[data-day="2027-02-14"]').textContent) && !/Outline/.test($('.pd[data-day="2027-02-07"]').textContent));
    check('saved to the cloud record', Object.values(saved().duties).some((d) => d.repeat === 'week') && Object.values(saved().duties).some((d) => d.prep?.[0].n === 7));
    set('title', 'Backwards'); set('date', '2027-01-08'); set('end', '2027-01-01'); $('.t13-planform').requestSubmit();
    check('a last day before the date is refused', /last day is before/.test(text()) && $('.t13-planform [name="title"]').value === 'Backwards');
    press('[data-act="planclear"]');
    press('[data-act="traymove"][data-n="1"]');
    check('the next 13 weeks follow on', !!$('.pd[data-day="2027-04-04"]') && !$('.pd[data-day="2027-04-03"]'));
    press('[data-act="traymove"][data-n="-1"]'); window.go('t13');
    check('13 weeks leads home from Plan', !!$('.lr') && !$('.t13-planform'));
  }

  // another device saves something newer: both survive
  const remote = JSON.parse(JSON.stringify(saved()));
  remote.days['2027-01-22'] = { items: [{ t: 'From the phone', g: '', done: false }], u: Date.now() + 1000 };
  const box = $('[data-k="park"]');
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
  check('Done on an empty line says what to do', /Write the task first/.test(text()) && document.activeElement?.dataset.k === 'text-2');
  type($('[data-k="park"]'), 'half an idea'); press('[data-k="done-0"]'); press('[data-k="done-0"]');
  check('a half-typed idea survives a redraw', $('[data-k="park"]').value === 'half an idea');
  tab('goals'); press('[data-tab="setup"]'); window.go('today'); window.go('t13');
  check('the 13 weeks tab always leads home', !$('form[data-form="dates"]'));
  for (const v of ['today', 'history', 'journal', 'workout', 'settings']) {
    window.go(v); document.querySelector('#hActions .help-btn').click(); await sleep(60);
    check('guide opens on ' + v, on('helpModal') && document.querySelectorAll('#helpBody dt').length > 3);
    document.getElementById('helpClose').click(); await sleep(320);
  }
  window.go('t13'); press('.t13-help'); await sleep(60);
  check('guide opens on 13 weeks', on('helpModal')); document.getElementById('helpClose').click(); await sleep(320);
  if (mode === 'phone') {
    window.go('history');
    const kept = JSON.stringify(window.__db['users/test'].logs);
    document.querySelector('#calGridMob .cal-day:not([disabled])').click(); await sleep(60);
    check('a calendar tap opens the day and changes nothing', on('editModal') && JSON.stringify(window.__db['users/test'].logs) === kept);
    window.closeModal(); await sleep(400);
  }
  check('login screen gone once signed in', getComputedStyle(document.getElementById('loginScreen')).display === 'none');
}

// The worksheet, driven the way a first-time user would: type, pick, press.
async function worksheet(mode) {
  window.print = () => {};
  const open = () => window.go('plan');
  open();
  const form = () => $('.t13-planform');
  const field = (name) => form().querySelector(`[name="${name}"]`);
  const set = (name, value) => type(field(name), value);
  const submit = async () => { form().requestSubmit(); await settle(); };
  const duty = (title) => Object.entries(saved().duties).find(([, d]) => d.title === title && !d.gone) || [];
  const days = (title) => [...view().querySelectorAll(mode === 'desk' ? '.pd .pe' : '.t13-agenda .pl')].filter((e) => e.textContent.includes(title))
    .map((e) => (mode === 'desk' ? e.closest('.pd').dataset.day : e.previousElementSibling.textContent));
  check('the plan opens with no date filled in', field('date').value === '', field('date').value);
  check('the empty hint shows only when nothing is added', /Nothing added yet/.test(form().textContent) === !Object.values(saved()?.duties || {}).some((d) => !d.gone));
  const picker = () => getComputedStyle(form().querySelector('.days')).display;
  check('weekday boxes stay out of the way', picker() === 'none');
  set('title', 'Club night'); set('area', 'faith'); set('date', '2027-01-05'); set('repeat', 'week2');
  check('weekday boxes show for weekly repeats', picker() === 'grid');
  for (const i of [2, 4]) { const b = form().querySelectorAll('[name="on"]')[i]; b.checked = true; b.dispatchEvent(new Event('input', { bubbles: true })); }
  set('until', '2027-02-04'); await submit();
  const [cid, club] = duty('Club night');
  check('chosen weekdays and area saved', club?.area === 'faith' && JSON.stringify(club.on) === '[2,4]' && club.repeat === 'week2', JSON.stringify(club));
  check('every 2 weeks on two days, up to the end date', days('Club night').length === 6, JSON.stringify(days('Club night')));
  check('the area shows as letters too', /Fa Club night/.test(view().textContent));
  // one round: skip, undo, move, put back
  const openOne = async (day) => { press(`[data-act="planopen"][data-id="${cid}"][data-day="${day}"]`); await sleep(40); };
  await openOne('2027-01-07'); press('[data-act="skip"]'); await settle();
  check('one round skipped', days('Club night').length === 5 && saved().duties[cid].ex['2027-01-07'] === '');
  press('[data-act="undo"]'); await settle();
  check('undo brings the skipped round back', days('Club night').length === 6 && !saved().duties[cid].ex);
  await openOne('2027-01-07'); set('moveto', '2027-01-09'); press('[data-act="moveone"]'); await settle();
  check('one round moved', saved().duties[cid].ex['2027-01-07'] === '2027-01-09' && days('Club night').length === 6);
  if (mode === 'desk') check('it sits on the new day', days('Club night').includes('2027-01-09') && !days('Club night').includes('2027-01-07'));
  await openOne('2027-01-07'); set('title', 'Club evening'); await submit();
  check('changing the series keeps the moved one', saved().duties[cid].ex?.['2027-01-07'] === '2027-01-09' && saved().duties[cid].title === 'Club evening');
  await openOne('2027-01-07'); press('[data-act="putback"]'); await settle();
  check('put back', !saved().duties[cid].ex);
  // remove and undo
  await openOne('2027-01-05'); press('.t13-planform [data-act="dropduty"]'); await settle();
  check('removed at once, with an undo bar', !days('Club evening').length && /Removed “Club evening”/.test(text()) && saved().duties[cid].gone);
  press('[data-act="undo"]'); await settle();
  check('undo restores it', days('Club evening').length === 6 && !saved().duties[cid].gone);
  // busy weeks and the filter
  for (const [title, day, area] of [['Venue visit', '2027-03-23', 'family'], ['Report due', '2027-03-25', 'work']]) { set('title', title); set('area', area); set('date', day); await submit(); }
  const busyWeek = () => (mode === 'desk' ? $('.pd[data-day="2027-03-23"]').classList.contains('busy') : !!$('.t13-agenda section.busy'));
  check('two events in a week mark it busy', busyWeek() && /BUSY/.test(text()));
  press('[data-area="family"]'); await sleep(30);
  check('the filter shows one area', days('Venue visit').length === 1 && !days('Report due').length && !days('Club evening').length);
  press('[data-area=""]'); await sleep(30);
  check('All shows them again', days('Report due').length === 1);
  // the week table
  press('[data-mode="table"]'); await sleep(40);
  check('week table is 4 rows by 3 levels, empty', view().querySelectorAll('.lvc').length === 12 && !view().querySelector('.lvi') && /Nothing here yet/.test(text()));
  const add = async (row, l, value) => { const f = $(`form[data-form="level"][data-r="${row}"][data-l="${l}"]`); type(f.elements.t, value); f.requestSubmit(); await sleep(40); };
  await add('school', 1, 'Read <b>aloud</b>'); await add('home', 2, 'Laundry'); await add('biz', 3, 'List ideas'); await settle();
  const items = () => Object.entries(saved().levels || {}).filter(([, x]) => !x.gone);
  check('lines saved to the 13-week record', items().length === 3 && !view().querySelector('.lvc b'), JSON.stringify(saved().levels));
  check('the add box is ready for the next one', document.activeElement?.dataset.k?.endsWith('biz-3'), document.activeElement?.dataset.k);
  const line = (value) => [...view().querySelectorAll('.lvi textarea')].find((e) => e.value === value);
  choose(line('Laundry').parentElement.querySelector('select'), 'both'); await settle();
  type(line('Laundry'), 'Laundry and floors'); await settle();
  check('owner and edited text saved', items().some(([, x]) => x.t === 'Laundry and floors' && x.o === 'both'));
  press(`[data-act="droplevel"][data-id="${line('List ideas').dataset.id}"]`); await settle();
  check('a line removed', !line('List ideas') && items().length === 2);
  press('[data-act="undo"]'); await settle();
  check('and brought back', !!line('List ideas') && items().length === 3);
  const rubbed = line('Laundry and floors'); type(rubbed, ''); choose(rubbed, ''); await settle(); await sleep(300);
  press('[data-act="undo"]'); await settle();
  check('a rubbed-out line can be undone whole', !!line('Laundry and floors'));
  press('[data-act="tablemove"][data-n="7"]'); await sleep(40);
  check('the next week starts empty', !view().querySelector('.lvi') && !!$('[data-act="copyweek"]'));
  press('[data-act="copyweek"]'); await settle();
  check('copy the week before', view().querySelectorAll('.lvi').length === 3 && items().length === 6);
  press('[data-act="printblank"]'); await sleep(30);
  check('blank sheet has no entries', !view().querySelector('.lvi') && view().querySelectorAll('.lines').length === 12 && /Week of ___/.test(text()));
  window.dispatchEvent(new Event('afterprint')); await sleep(30);
  check('the screen comes back after printing', view().querySelectorAll('.lvi').length === 3);
  press('[data-mode="dates"]'); press('[data-act="printblank"]'); await sleep(30);
  check('blank grid has 91 days and no typed entries', view().querySelectorAll('.pd').length === 91 && !view().querySelector('.pd .pe'));
  window.dispatchEvent(new Event('afterprint')); await sleep(30);
  if (mode === 'phone') for (const m of ['dates', 'table']) {
    press(`[data-mode="${m}"]`);
    for (const w of [320, 375, 414]) {
      view().style.maxWidth = w + 'px'; await sleep(60);
      check(`${m} fits ${w}px`, view().scrollWidth <= view().clientWidth + 1, `${view().scrollWidth} > ${view().clientWidth}`);
      view().style.maxWidth = '';
    }
  }
  press('[data-mode="dates"]');
  window.go('t13');
}

async function year(mode) {
  const set = (name, value) => type($(`.t13-planform [name="${name}"]`), value);
  window.go('plan');
  if ($('.t13-planform [data-act="planclear"]')) press('.t13-planform [data-act="planclear"]');
  set('title', 'Energy <i>'); set('date', '2027-01-05'); choose($('.t13-planform [name="kind"]'), 'commitment');
  $('.t13-planform [name="repeat"]').value = 'week'; $('.t13-planform [name="repeat"]').dispatchEvent(new Event('input', { bubbles: true }));
  press('[data-act="cost"][data-n="50"]');
  check('a level fills in the percentage and keeps the rest', $('.t13-planform [name="cost"]').value === '50' && $('.t13-planform [name="title"]').value === 'Energy <i>' && $('[data-act="cost"][data-n="50"]').getAttribute('aria-pressed') === 'true');
  set('cost', '30');
  check('typing a percentage lights its level', $('[data-act="cost"][data-n="25"]').getAttribute('aria-pressed') === 'true' && $('[data-act="cost"][data-n="50"]').getAttribute('aria-pressed') === 'false');
  set('why', 'Late night'); $('.t13-planform').requestSubmit(); await settle();
  const [id, d] = Object.entries(saved().duties).find(([, x]) => x.title === 'Energy <i>');
  check('cost and reason are saved', d.cost === 30 && d.why === 'Late night', JSON.stringify(d));
  press('[data-mode="energy"]');
  const bands = view().querySelectorAll(`.yd i[data-id="${id}"]`);
  check('a weekly commitment runs down its whole column', bands.length === 52 && [...bands].every((b) => [...b.closest('.yg').children].indexOf(b.parentElement) % 8 === 3), String(bands.length));
  check('the year says the cost and why in words', /30% \(Steady\)/.test($('.yl').textContent) && /Why: Late night/.test($('.yl').textContent) && !$('.yl button b i'));
  for (const w of mode === 'phone' ? [320, 375, 414] : []) {
    view().style.maxWidth = w + 'px'; await sleep(60);
    check(`year fits ${w}px`, view().scrollWidth <= view().clientWidth + 1); view().style.maxWidth = '';
  }
  press('[data-act="area"][data-area="none"]');
  check('a filtered year says other areas are left out', /before your other areas/.test($('.t13-year').textContent) && /These take/.test($('.ysay').textContent));
  press('[data-act="area"][data-area=""]');
  press(`.yl [data-id="${id}"]`); await sleep(40);
  check('a line in the year opens its form', $('.t13-planform [name="why"]').value === 'Late night' && !!$('.t13-year'));
  const box = $('.t13-planform h2').getBoundingClientRect();
  check('the opened form is on screen', box.top >= 0 && box.top < innerHeight, String(box.top));
  press('.t13-planform [data-act="dropduty"]'); await settle();
  press('[data-mode="dates"]'); window.go('t13');
}

// The linear year: a click on a day opens the form over the page, and what is saved shows on its month.
async function linear(mode) {
  const set = (name, value) => type($(`.lpanel [name="${name}"]`), value), send = async () => { $('.lpanel form').requestSubmit(); await settle(); };
  window.go('plan');
  press('[data-mode="year"]');
  check('the year opens by day name', $('[data-act="arrange"][data-v="1"]').getAttribute('aria-pressed') === 'true' && view().querySelectorAll('.wd').length === 37);
  press('[data-act="arrange"][data-v="0"]');
  check('linear year: 12 months, 365 days, no form until asked', view().querySelectorAll('.lmn').length === 12 && view().querySelectorAll('.ld:not(.nil)').length === 365 && view().querySelectorAll('.ld.nil').length === 7 && !$('.lpanel'));
  press('.ld[data-day="2027-04-28"]');
  check('a day opens the form with its date', $('.lpanel [name="date"]').value === '2027-04-28');
  set('title', 'Trip <i>'); set('area', 'family'); set('end', '2027-06-20'); await send();
  const found = () => Object.entries(saved().duties).find(([, d]) => d.title === 'Trip <i>' && !d.gone);
  const [id, d] = found(), segs = () => [...view().querySelectorAll(`.ls[data-id="${id}"]`)];
  check('a run is saved and the form closes', d.end === '2027-06-20' && d.area === 'family' && !$('.lpanel'));
  check('it runs across three months, named in each', segs().length === 3 && segs().every((s) => s.textContent === 'Trip <i>') && segs()[1].classList.contains('cont') && !segs()[1].classList.contains('tail'));
  const at = (day) => { const r = $(`.ld[data-day="${day}"]`).getBoundingClientRect(); return r.left + r.width / 2; }, mid = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
  check('its marks sit on the first and last day', Math.abs(mid(segs()[0].querySelector('.mk')) - at('2027-04-28')) < 1.5 && Math.abs(mid([...segs()[2].querySelectorAll('.mk')].at(-1)) - at('2027-06-20')) < 1.5);
  press('.ld[data-day="2027-06-30"]'); set('title', 'A rather long name for a late day'); await send();
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const names = [...view().querySelectorAll('.nm')].map((e) => e.getBoundingClientRect());
  check('no two names overlap', !names.some((a, i) => names.some((b, j) => j > i && hit(a, b))));
  const grid = $('.lin-grid').getBoundingClientRect(); check('no name leaves the page', names.every((r) => r.left >= grid.left - 1 && r.right <= grid.right + 1));
  press('[data-act="arrange"][data-v="1"]');
  const heads = [...view().querySelectorAll('.wd')], under = (el) => heads.find((h) => { const r = h.getBoundingClientRect(), x = mid(el); return x > r.left && x < r.right; })?.textContent;
  check('by day name: every day sits under its weekday', heads.length === 37 && [...view().querySelectorAll('button.ld')].every((e) => under(e) === new Date(e.dataset.day + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' })));
  check('by day name: marks still sit on their days', Math.abs(mid(segs()[0].querySelector('.mk')) - at('2027-04-28')) < 1.5 && Math.abs(mid([...segs()[2].querySelectorAll('.mk')].at(-1)) - at('2027-06-20')) < 1.5);
  const nb = [...view().querySelectorAll('.nm')].map((e) => e.getBoundingClientRect()), gb = $('.lin-grid').getBoundingClientRect();
  check('by day name: no names overlap or leave the page', !nb.some((a, i) => nb.some((b, j) => j > i && hit(a, b))) && nb.every((r) => r.left >= gb.left - 1 && r.right <= gb.right + 1));
  press('[data-act="arrange"][data-v="0"]'); check('by date again', !$('.wd') && $('.ld[data-day="2027-05-01"]').style.gridColumn.startsWith('2'));
  press('[data-act="areaoff"][data-area="family"]');
  check('an area switched off keeps a grey line, no name', segs().length === 3 && !segs()[0].querySelector('.nm')); press('[data-act="areaoff"][data-area="family"]');
  // weekly repeats show without asking, are named once, and open from there
  press('.ld[data-day="2027-02-01"]'); set('title', 'Standup <i>'); set('area', 'work'); set('repeat', 'week'); await send();
  const marked = () => [...view().querySelectorAll('.ld')].filter((e) => e.title.includes('Standup <i>')).map((e) => e.dataset.day);
  check('a weekly repeat is marked on every one of its days', marked().length === 48 && marked()[1] === '2027-02-08', String(marked().length));
  check('and named once above the months', /Standup <i>\s*Mon/.test($('.lweek').textContent) && !$('.lweek button i'));
  check('preparation and reports stay out', ![...view().querySelectorAll('.ld')].some((e) => /Draft report/.test(e.title))); press('[data-act="routine"]');
  check('until asked for', [...view().querySelectorAll('.ld')].some((e) => /Draft report/.test(e.title))); press('[data-act="routine"]');
  press('[data-act="weekly"]'); check('weekly repeats can be hidden', !marked().length && !$('.lweek')); press('[data-act="weekly"]');
  press([...view().querySelectorAll('.lweek button')].find((b) => /Standup/.test(b.textContent)) ? `.lweek [data-id="${Object.entries(saved().duties).find(([, x]) => x.title === 'Standup <i>')[0]}"]` : '.missing');
  check('its name opens it', $('.lpanel [name="title"]').value === 'Standup <i>'); press('.lpanel [data-act="dropduty"]'); await settle();
  // sometime: add, then give it a date
  press('[data-act="someadd"][data-m="2027-08"]'); type($('.lpanel [name="t"]'), 'Read <b>three</b>'); await send();
  const [sid, sm] = Object.entries(saved().someday).find(([, x]) => !x.gone) || [];
  check('Sometime is saved to its month', sm?.m === '2027-08' && /Read <b>three/.test($('.sch').textContent));
  press(`[data-act="someopen"][data-id="${sid}"]`); press('[data-act="somedrop"]'); await settle(); check('Sometime removed', !$('.sch'));
  press('[data-act="undo"]'); await settle(); check('and brought back', !!$('.sch'));
  press(`[data-act="someopen"][data-id="${sid}"]`); press('[data-act="somedate"]'); check('giving it a date keeps the name', $('.lpanel [name="title"]').value === 'Read <b>three</b>');
  check('still there until the date is saved', !saved().someday[sid].gone);
  set('date', '2027-08-14'); await send();
  check('then it moves onto the calendar', saved().someday[sid].gone === true && !$('.sch') && Object.values(saved().duties).some((x) => x.title === 'Read <b>three</b>' && x.date === '2027-08-14'));
  const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  press(`.ls[data-id="${id}"]`); key('Escape'); check('Escape closes the form and the keyboard goes back', !$('.lpanel') && document.activeElement?.dataset.id === id);
  $('.ld[data-day="2027-01-31"]').focus(); key('ArrowDown'); key('ArrowRight'); check('arrows walk the days', document.activeElement?.dataset.day === '2027-03-01' && view().querySelectorAll('.ld[tabindex="0"]').length === 1);
  // a "Give it a date" that was left halfway must not take its Sometime line with it
  const later = async (t) => { press('[data-act="someadd"][data-m="2027-09"]'); type($('.lpanel [name="t"]'), t); await send(); return Object.entries(saved().someday).find(([, x]) => x.t === t)[0]; };
  const left = await later('Read the book');
  for (const leave of [async () => { await later('Another'); }, async () => { press('[data-mode="dates"]'); press('[data-mode="year"]'); }, async () => { press('[data-act="lineadd"]'); }]) {
    press(`[data-act="someopen"][data-id="${left}"]`); press('[data-act="somedate"]'); await leave();
    press('.ld[data-day="2027-04-28"]'); const clean = $('.lpanel [name="title"]').value === ''; set('title', 'Dentist'); await send();
    check('a half-done date leaves the Sometime line alone', clean && !saved().someday[left].gone);
    const den = Object.entries(saved().duties).find(([, x]) => x.title === 'Dentist' && !x.gone)[0]; press(`.ls[data-id="${den}"]`); press('.lpanel [data-act="dropduty"]'); await settle();
  }
  press(`[data-act="someopen"][data-id="${left}"]`); press('[data-act="somedate"]'); press('.ld[data-day="2027-04-28"]');
  check('clicking a day fills in the date for it', $('.lpanel [name="title"]').value === 'Read the book' && $('.lpanel [name="date"]').value === '2027-04-28'); press('[data-act="panelclose"]');
  for (const t of ['Read the book', 'Another']) { press(`[data-act="someopen"][data-id="${Object.entries(saved().someday).find(([, x]) => x.t === t && !x.gone)[0]}"]`); press('[data-act="somedrop"]'); await settle(); }
  press('[data-act="printblank"]'); await sleep(30); check('blank year has no entries', !$('.ls') && view().querySelectorAll('.lmn').length === 12);
  window.dispatchEvent(new Event('afterprint')); await sleep(30); check('entries come back after printing', !!$('.ls'));
  for (const w of mode === 'phone' ? [320, 375, 414] : []) { view().style.maxWidth = w + 'px'; await sleep(60); check(`linear year page fits ${w}px`, view().scrollWidth <= view().clientWidth + 1); view().style.maxWidth = ''; }
  for (const t of ['Trip <i>', 'A rather long name for a late day', 'Read <b>three</b>']) { press(`.ls[data-id="${Object.entries(saved().duties).find(([, x]) => x.title === t && !x.gone)[0]}"]`); press('.lpanel [data-act="dropduty"]'); await settle(); }
  press('[data-mode="dates"]'); window.go('t13');
}

async function shot(name) {
  const paper = /^(editplan|table|blankplan|blanktable)$/.test(name) || name === 'phoneplan' || /year|linear/.test(name) || name === 'phonetable';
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
  state.tactics = { t1: { w: '2027-01-17', t: 'Send the trend page', g: id('Work'), u: 1 }, t2: { w: '2027-01-17', t: 'Draft the sync check', g: id('Build'), u: 1 }, t3: { w: '2027-01-10', t: 'Book the venue', g: id('Build'), u: 1 } };
  Object.assign(state.days['2027-01-21'].items[0], { w: 't1', at: '06:30' });
  if (/plan|table/.test(name)) state.levels = Object.fromEntries([['school', 1, 'Read aloud, 15 minutes', 'her'], ['school', 2, 'One math page', 'her'], ['school', 3, 'Nature walk and journal', 'both'], ['home', 1, 'Dishes and one load of laundry', 'both'], ['home', 2, 'Floors', 'me'], ['home', 3, 'Clear out the storage shelf', ''], ['goals', 1, 'Two workouts', 'me'], ['goals', 2, 'Third workout', 'me'], ['biz', 1, 'Write down one idea', 'both'], ['biz', 3, 'Cost the best idea', 'me']].map(([r, l, t, o], i) => ['lv' + i, { w: '2027-01-17', r, l, t, o, u: 1 }]));
  if (/plan|year|linear/.test(name)) Object.assign(state.duties, {
    s4: { title: 'Budget review', date: '2027-02-16', u: 1, kind: 'deadline', area: 'work' },
    s5: { title: 'Gym', date: '2027-01-04', u: 1, kind: 'commitment', repeat: 'week', on: [1, 3, 5], area: 'health' },
    s1: { title: 'Preach', area: 'faith', date: '2027-02-14', u: 1, prep: [{ t: 'Choose text', n: 21 }, { t: 'Outline', n: 10 }, { t: 'Slides', n: 4 }, { t: 'Run-through', n: 1 }] },
    s2: { title: 'DGroup', area: 'faith', date: '2027-01-08', u: 1, kind: 'commitment', repeat: 'week', time: '19:00' },
    s3: { title: 'Family trip', area: 'family', date: '2027-03-18', end: '2027-03-20', u: 1, prep: [{ t: 'Book stay', n: 40 }, { t: 'Pack', n: 1 }] },
  });
  if (/year/.test(name)) {
    Object.assign(state.duties.s5, { cost: 25, why: 'An hour, and tired legs after' });
    Object.assign(state.duties.s2, { cost: 50, why: 'Two hours, hosting, and a late night' });
    Object.assign(state.duties.s1, { cost: 80 });
    state.duties.s6 = { title: 'Church', area: 'faith', date: '2027-01-03', u: 1, kind: 'commitment', repeat: 'week', cost: 40 };
    state.duties.s7 = { title: 'Date night', area: 'family', date: '2027-01-09', u: 1, kind: 'commitment', repeat: 'week2', cost: 30 };
    state.duties.s8 = { title: 'Homeschool', area: 'family', date: '2027-01-04', u: 1, kind: 'commitment', repeat: 'weekdays' };
  }
  if (/linear/.test(name)) {
    const add = (id, title, area, date, end, more = {}) => { state.duties[id] = { title, area, date, u: 1, ...(end ? { end } : {}), ...more }; };
    add('l1', 'Build the scoreboard', 'build', '2027-02-01', '2027-03-12'); add('l2', 'Half-marathon training', 'health', '2027-03-16', '2027-05-14');
    add('l3', 'Half marathon', 'health', '2027-05-15'); add('l4', 'Year-end close', 'work', '2027-06-21', '2027-07-09'); add('l5', 'Annual check-up', 'health', '2027-06-08');
    add('l6', 'Homeschool term two', 'family', '2027-08-02', '2027-10-15'); add('l7', 'Camping', 'family', '2027-06-17', '2027-06-18'); add('l8', 'Church camp', 'faith', '2027-04-29', '2027-05-02');
    add('l9', 'Board pack to the directors', 'work', '2027-11-29'); add('l10', 'Christmas break', 'family', '2027-12-20', '2027-12-31'); add('l11', 'Wedding anniversary', 'family', '2027-09-18', '', { repeat: 'year' }); add('l12', 'Passport', '', '2027-10-20');
    if (name === 'lineardense') for (let m = 1; m <= 12; m++) for (let i = 0; i < 6; i++) { const mm = String(m).padStart(2, '0'); add(`x${m}q${i}`, 'Something with a name', ['work', 'faith', 'health'][i % 3], `2027-${mm}-${String(10 + i).padStart(2, '0')}`); if (i < 4) state.someday[`y${m}q${i}`] = { m: `2027-${mm}`, t: 'Read a book ' + i, area: 'health', u: 1 }; }
    state.someday = { ...state.someday, a: { m: '2027-02', t: 'Learn the new design tool', area: 'build', u: 1 }, b: { m: '2027-03', t: 'Plan the summer trip', area: 'family', u: 1 }, c: { m: '2027-08', t: 'Read 3 novels', area: 'health', u: 1 } };
  }
  window.__remote('users/test/thirteen/state', state);
  await settle();
  if (name === 'today') { window.go('today'); return; }
  if (paper || name === 'plan') {
    window.print = () => {};
    window.go('plan');
    if (/table/.test(name)) press('[data-mode="table"]');
    if (/year/.test(name)) press('[data-mode="energy"]');
    if (/linear/.test(name)) press('[data-mode="year"]');
    if (name === 'linear') press('[data-act="arrange"][data-v="0"]');
    if (/routine|dense/.test(name)) press('[data-act="routine"]');
    if (name === 'linearedit') press('[data-act="planopen"][data-id="s3"]');
    if (name === 'yearedit') { press('[data-act="planopen"][data-id="s2"]'); $('[data-act="cost"]').scrollIntoView({ block: 'center' }); }
    if (name === 'editplan') { press('[data-act="planopen"][data-id="s5"][data-day="2027-01-06"]'); press('[data-act="skip"]'); await settle(); press('[data-act="planopen"][data-id="s5"][data-day="2027-01-11"]'); }
    if (/blank/.test(name)) press('[data-act="printblank"]');
    document.activeElement?.blur();
    return;
  }
  tab(name === 'phone' ? 'day' : name === 'setup' ? 'goals' : 'block'); if (name === 'setup') press('[data-tab="setup"]');
  document.activeElement?.blur();
}

await sleep(600);
await real(() => store.uid === 'test' && ['goals', 'visions', 'journal', 'tags'].every((c) => store.cards.heard(c)));      // the account's box is open
await sleep(100);
try {
  if (/^patch/.test(params.get('run') || '')) { const m = await import('/tests/patch-drive.js'); await m.run({ mode: params.get('run'), check, sleep: async (n) => { await sleep(n); if (n > 900) await settle(); } }); }
  else if (/^row/.test(params.get('run') || '')) { const m = await import('/tests/row-drive.js'); await m.run({ mode: params.get('run'), $, text, view, press, type, choose, check, saved, settle, sleep, tab, seed, cards, goalId, real }); }
  else if (/^week/.test(params.get('run') || params.get('shot') || '')) { const m = await import('/tests/week-drive.js'); await m[/late/.test(params.get('run')) ? 'late' : params.get('run') ? 'run' : 'shot']({ mode: params.get('run') || params.get('shot'), $, text, view, press, type, choose, check, saved, settle, sleep }); }
  else if (/^check/.test(params.get('run') || params.get('shot') || '')) { const m = await import('/tests/check-drive.js'); await m[params.get('run') === 'check-late' ? 'late' : params.get('run') ? 'run' : 'shot']({ mode: params.get('run') || params.get('shot'), $, text, view, press, type, choose, check, saved, settle, sleep }); }
  else
  if (params.get('shot')) await shot(params.get('shot'));
  else { await run(params.get('run')); window.go('t13'); await worksheet(params.get('run')); await linear(params.get('run')); await year(params.get('run')); }
} catch (e) { check('driver', false, e.stack); }
if (!params.get('shot')) {
  const pre = document.createElement('pre');
  pre.id = 'result';
  pre.textContent = results.join('\n');
  document.body.appendChild(pre);
}
