// Habits, Calendar and Journal, used the way a person would, with the connection going down and coming back.
export async function run({ mode, check, sleep }) {
  const id = (x) => document.getElementById(x), phone = /phone/.test(mode), cloud = () => window.__db['users/test'];
  const key = (k, shiftKey) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));
  const isOpen = (x) => id(x).classList.contains('open'), later = () => sleep(1100);
  const J = (sel) => [...document.querySelectorAll('#view-journal ' + sel)].find((e) => e.getClientRects().length), press = (sel) => { const e = J(sel); if (!e) throw new Error('nothing to press in the journal: ' + sel); e.click(); };
  const cards = () => Object.entries(window.__db).filter(([p, r]) => p.startsWith('users/test/journal/') && !r.gone).map(([, r]) => r), entry = (t) => cards().find((e) => e.title === t || e.text === t);
  const type = (t) => { const e = id('jtext'); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, seen = () => id('view-journal').innerText;
  const write = async (text, date) => {
    window.go('journal'); if (phone && J('[data-j="back"]')) { press('[data-j="back"]'); await sleep(30); } press('[data-j="new"]'); await sleep(30); type(text);
    if (date) { press('[data-j="flipcal"]'); await sleep(20); press(`[data-j="date"][data-v="${date}"]`); await sleep(20); }
    press('[data-j="save"]'); await later();
  };

  window.go('today'); window.setHabit?.('h-halt', 'full'); await later();
  check('a habit tapped here is in the cloud', cloud().logs['2027-01-21']?.habits['h-halt'] === 'full', JSON.stringify(cloud().logs));
  check('and yesterday is still there', cloud().logs['2027-01-20'].jdi === 2);

  window.__offline = true; window.adjJDI(1); await later();
  check('with no connection it says so', !id('syncNote').hidden && /Saved on this device only/.test(id('syncNote').textContent));
  window.__remote('users/test', { ...cloud(), logs: { ...cloud().logs, '2027-01-19': { habits: { 'h-halt': 'full' }, jdi: 1 } } });
  window.__offline = false; window.dispatchEvent(new Event('online')); await later();
  check('both sides are kept when it is back', cloud().logs['2027-01-21'].jdi === 1 && cloud().logs['2027-01-19'].jdi === 1 && id('syncNote').hidden, JSON.stringify(cloud().logs));

  const before = JSON.stringify(cloud().journal), said = (x) => new RegExp(x).test(id('toast')?.textContent || document.body.innerText);
  await write('Same name\none'); await write('Same name\ntwo', '2027-01-20');
  check('entries are saved, each on its own day', cards().length === 2 && cards().some((e) => e.date === '2027-01-20' && e.text === 'two') && cloud().logs['2027-01-20'].habits['h-journal'] === 'full', JSON.stringify(cards()));
  check('and a saved entry ticks Journal', cloud().logs['2027-01-21'].habits['h-journal'] === 'full');
  window.setHabit('h-journal', 'never-zero'); const today = cards().find((e) => e.date === '2027-01-21'), past = cards().find((e) => e.date === '2027-01-20');
  const open = async (e) => { window.go('journal'); if (J('[data-j="back"]')) { press('[data-j="back"]'); await sleep(30); } press(`[data-j="open"][data-v="${e.id}"]`); await sleep(40); };
  await open(today); if (!J('[data-j="edit"]')) { press('[data-j="menu"]'); await sleep(30); } press('[data-j="edit"]'); await sleep(40); check('the writing box opens with the words and the keyboard', document.activeElement === id('jtext') && id('jtext').value === 'Same name\none');
  type('Better name\none'); press('[data-j="save"]'); await later();
  check('a new title is saved, and the day set to Never Zero is left alone or raised, never lost', !!entry('Better name') && !!cloud().logs['2027-01-21'].habits['h-journal'], cloud().logs['2027-01-21'].habits['h-journal']);
  await open(past); if (!J('[data-j="drop"]')) { press('[data-j="menu"]'); await sleep(30); } press('[data-j="drop"]'); await later();
  check('deleting the only entry of a day takes its tick with it', !cloud().logs['2027-01-20'].habits['h-journal'] && cards().length === 1);
  const undo = [...document.querySelectorAll('button')].find((b) => /^Undo$/.test(b.textContent.trim()) && b.getClientRects().length); undo?.click(); await later();
  check('undo brings both back', !!undo && cards().length === 2 && cloud().logs['2027-01-20'].habits['h-journal'] === 'full');

  window.go('journal'); if (phone) { if (J('[data-j="back"]')) press('[data-j="back"]'); press('[data-j="find"]'); await sleep(30); }
  const find = async (q) => { const e = J('[data-i="q"]'); e.value = q; e.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300); };
  await find('name?'); check('a question mark is searched for as itself', !/Better name/.test(seen())); await find('better'); check('words are found', /Better name/.test(seen()) && !/Same name/.test(seen())); await find('20 january'); check('a date is found', /Same name/.test(seen())); await find(''); if (phone) press('[data-j="findend"]');

  press('[data-j="new"]'); await sleep(30); type('Half a thought'); press('[data-j="shut"]'); await sleep(50); window.go('today'); window.go('journal'); await sleep(50); check('an unfinished entry is kept as a draft and not saved', /Half a thought/.test(seen()) && cards().length === 2); press('[data-j="new"]'); await sleep(40); check('and goes on where it stopped', id('jtext').value === 'Half a thought'); type(''); press('[data-j="shut"]'); await sleep(40);

  window.__offline = true; await write('Written on a hill'); check('offline: it is on the screen', /Written on a hill/.test(seen())); check('and it says it was not sent', /Not syncing|not sent/i.test(seen() + id('syncNote').textContent));
  window.__online(); await later(); check('back online it goes up', !!entry('Written on a hill'));
  window.__remote('users/test/journal/other', { date: '2027-01-19', k: 'prayer', title: '', text: 'From the other device', crests: [], t: 1 }); await later(); check('an entry from another device shows, and ticks its day', /From the other device/.test(seen()) && cloud().logs['2027-01-19'].habits['h-journal'] === 'full');

  check('the old journal list was never touched', JSON.stringify(cloud().journal) === before);
  const old = [{ id: 'j1', timestamp: 1700000000000, date: '2026-12-02', prompt: 'P', tag: 'ideas', title: 'An old one', content: 'Old words', customTags: [{ label: "Tom's", category: 'people' }] }];
  window.__remote('users/test', { ...cloud(), journal: old }); await later();
  check('an old entry is copied over word for word', entry('An old one')?.text === 'Old words' && JSON.stringify(cloud().journal) === JSON.stringify(old)); check('and gives no tick for that far back', !cloud().logs['2026-12-02']?.habits?.['h-journal']);
  window.setHabit?.('h-halt', 'never-zero'); await later(); check('saving a habit carries the old list along', JSON.stringify(cloud().journal) === JSON.stringify(old));

  window.go('history'); window.changeMonth(-1); window.go('today');
  if (!phone) check('Habits shows this month after looking back in Calendar', !/December/.test(id('view-today').textContent) || /January/.test(id('view-today').textContent));
  window.openModal('2027-01-20'); await sleep(50); key('Escape'); await sleep(400);
  check('Escape closes a day', !isOpen('editModal') && id('editModal').style.display === 'none');
  window.__addDays(1); document.dispatchEvent(new Event('visibilitychange')); await sleep(100);
  await write('After midnight'); check('after midnight a new entry gets the new date', entry('After midnight')?.date === '2027-01-22', entry('After midnight')?.date);
}
