// Uses the screen the way a person would: type, pick, press. Then checks what was saved.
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
const settle = () => sleep(900);

function addGoal(name, title, total) {
  const f = [...view().querySelectorAll('form[data-form="goal"]')].at(-1);
  f.elements.name.value = name; f.elements.title.value = title; f.elements.total.value = total;
  f.requestSubmit();
}
async function seed() {
  press('[data-tab="setup"]');
  addGoal('Work', 'Trend pages in the pack', 16);
  addGoal('Build', 'Thirteen live on PC', 12);
  addGoal('Ministry', 'Next preaching series', 10);
  addGoal('Family', 'Homeschool term one', 14);
  await settle();
}
const goalId = (name) => Object.values(saved().goals).find((g) => g.name === name).id;

async function run(mode) {
  const habitsBefore = JSON.stringify(window.__db['users/test']);
  check('13 weeks opens first', view().classList.contains('active'));
  check('starts with no invented goals', /No goals yet|Add your goals/.test(text()));
  await seed();
  check('four goals saved', Object.keys(saved()?.goals || {}).length === 4);
  check('a fifth goal has no form', view().querySelectorAll('form[data-form="goal"]').length === 4);
  press('[data-act="tab"][data-tab="line"]');
  if (mode === 'phone') check('phone shows Today, not the map', !!$('.t13-phone') && !$('.t13-map'));
  if (mode === 'phone') check('phone lists what is coming up', /Coming up/.test(text()) && /Draft report/.test(text()));
  else check('PC shows The line', !!$('.t13-map svg'));

  type($('[data-k="text-0"]'), 'Send the trend page');
  choose($('[data-k="goal-0"]'), goalId('Work'));
  type($('[data-k="text-1"]'), 'Outline <b>Sunday</b>');
  // type, then press Done at once: the click must not be lost to a redraw
  press('[data-k="done-0"]');
  await settle();
  const item = saved().days['2027-01-21'].items[0];
  check('must-do saved and ticked', item.t === 'Send the trend page' && item.done, JSON.stringify(item));
  check('one step counted', /1 of 52 steps/.test(text()), text().slice(0, 200));
  check('typed markup stays text', !view().querySelector('b b') && saved().days['2027-01-21'].items[1].t === 'Outline <b>Sunday</b>');
  press('[data-k="done-0"]'); await settle();
  check('tick can be undone', /0 of 52 steps/.test(text()));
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

  if (mode === 'desk') {
    press('[data-tab="dial"]');
    check('dial draws 91 marks for each of 4 goals', view().querySelectorAll('.ticks path').length === 364);
    press('[data-tab="squares"]');
    check('a row per goal plus duties', view().querySelectorAll('.t13-lane').length === 5);
    check('today square is lit', !!$('.t13-lane button.one[data-day="2027-01-21"]'));
    press('.t13-lane button[data-day="2027-01-19"]');
    check('a past day is read only', !$('[data-act="done"]') && !!$('[data-act="today"]'));
    const sq = $('.t13-lane button[data-lane="0"][data-day="2027-01-19"]');
    sq.focus();
    const hit = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    hit('ArrowLeft'); hit('ArrowDown');
    check('arrow keys walk the squares', document.activeElement.dataset.k === 'sq-1-2027-01-18', document.activeElement.dataset.k);
    press('[data-act="today"]');
    check('back to today', !!$('[data-act="done"]'));
    press('.t13-week [data-act="week"][data-n="7"]');
    check('next week shows', /Week 4,/.test(text()), text().slice(0, 300));
    press('[data-act="today"]');
  }

  // another device saves something newer: both survive
  const remote = JSON.parse(JSON.stringify(saved()));
  remote.days['2027-01-22'] = { items: [{ t: 'From the phone', g: '', done: false }], u: Date.now() + 1000 };
  const box = $('[data-k="park"]');
  box.focus(); box.value = 'half typed';
  window.__remote('users/test/thirteen/state', remote); await settle();
  check('no redraw under your fingers', box.isConnected && box.value === 'half typed');
  box.blur(); await settle();
  check('change from another device shows once the field is left', /From the phone/.test(text()) || mode === 'phone');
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
}

async function shot(name) {
  await seed();
  const state = JSON.parse(JSON.stringify(saved()));
  const id = (n) => goalId(n);
  const day = (d, ...items) => { state.days[`2027-01-${String(d).padStart(2, '0')}`] = { items: items.map(([t, n, done]) => ({ t, g: id(n), done })), u: Date.now() }; };
  day(6, ['Scope the trend pages', 'Work', true]); day(9, ['Plan phase one', 'Build', true], ['Fix sync', 'Build', true]);
  day(12, ['Pull the sales data', 'Work', true]); day(13, ['Sermon notes', 'Ministry', true]); day(14, ['Term plan', 'Family', true]);
  day(18, ['Close the access list', 'Work', true]); day(19, ['Outline the trend page', 'Work', true], ['Ten frame', 'Family', true]);
  day(20, ['Draft the trend page', 'Work', true]); day(21, ['Send the trend page', 'Work', false], ['Outline Sunday message', 'Ministry', false], ['Print the ten frame', 'Family', false]);
  window.__remote('users/test/thirteen/state', state);
  await settle();
  if (name === 'today') { window.go('today'); return; }
  press(name === 'phone' ? '[data-tab="line"]' : `[data-act="tab"][data-tab="${name === 'setup' ? 'setup' : name}"]`);
  document.activeElement?.blur();
}

await sleep(600);
try {
  if (params.get('shot')) await shot(params.get('shot'));
  else await run(params.get('run'));
} catch (e) { check('driver', false, e.stack); }
if (!params.get('shot')) {
  const pre = document.createElement('pre');
  pre.id = 'result';
  pre.textContent = results.join('\n');
  document.body.appendChild(pre);
}
