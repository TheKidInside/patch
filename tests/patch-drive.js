// Habits, Calendar and Journal, used the way a person would, with the connection going down and coming back.
export async function run({ mode, check, sleep }) {
  const id = (x) => document.getElementById(x), phone = /phone/.test(mode), cloud = () => window.__db['users/test'];
  const key = (k, shiftKey) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));
  const isOpen = (x) => id(x).classList.contains('open'), later = () => sleep(1100);
  const write = async (title, text, date) => {
    window.go('journal'); if (phone) { window.openNewEntry(); window.showStep(2); }
    id('titleInputBox').value = title; id('transcriptBox').value = text; id('transcriptBox').dispatchEvent(new Event('input', { bubbles: true }));
    if (date) id('entryDate').value = date;
    window.saveEntry(); await later();
  };
  const entry = (t) => cloud().journal.find((e) => e.title === t);

  window.go('today'); window.setHabit?.('h-halt', 'full'); await later();
  check('a habit tapped here is in the cloud', cloud().logs['2027-01-21']?.habits['h-halt'] === 'full', JSON.stringify(cloud().logs));
  check('and yesterday is still there', cloud().logs['2027-01-20'].jdi === 2);

  window.__offline = true; window.adjJDI(1); await later();
  check('with no connection it says so', !id('syncNote').hidden && /Saved on this device only/.test(id('syncNote').textContent));
  window.__remote('users/test', { ...cloud(), logs: { ...cloud().logs, '2027-01-19': { habits: { 'h-halt': 'full' }, jdi: 1 } } });
  window.__offline = false; window.dispatchEvent(new Event('online')); await later();
  check('both sides are kept when it is back', cloud().logs['2027-01-21'].jdi === 1 && cloud().logs['2027-01-19'].jdi === 1 && id('syncNote').hidden, JSON.stringify(cloud().logs));

  await write('Same name', 'one'); await write('Same name', 'two', '2027-01-20');
  check('entries are saved', cloud().journal.length === 2 && cloud().logs['2027-01-20'].habits['h-journal'] === 'full');
  window.setHabit('h-journal', 'never-zero');
  const first = entry('Same name'), today = cloud().journal.find((e) => e.date === '2027-01-21');
  window.openEntry(today.id); await sleep(50);
  check('the keyboard goes into the pop-up', id('entryDetailModal').contains(document.activeElement));
  key('Tab', true); check('and stays there', id('entryDetailModal').contains(document.activeElement));
  window.enterEditMode(); id('editTitleInput').value = 'Better name'; window.saveEdit(); await later();
  check('a new title leaves the day as it was set', cloud().logs['2027-01-21'].habits['h-journal'] === 'never-zero' && !!entry('Better name'));
  key('Escape'); await sleep(400);
  check('Escape closes it', !isOpen('entryDetailModal') && id('entryDetailModal').style.display === 'none');
  const past = cloud().journal.find((e) => e.date === '2027-01-20');
  window.openEntry(past.id); window.deleteEntry(); await later();
  check('deleting the only entry of a day takes its tick with it', !cloud().logs['2027-01-20'].habits['h-journal'] && cloud().journal.length === 1 && !!first);

  window.openEntry(today.id); id('tagLabelInput').value = "Tom's"; window.addCustomTag(); await sleep(50); window.closeEntryDetail(); await later();
  window.go('journal'); window.setCatFilter('tags'); await sleep(50);
  const chip = [...document.querySelectorAll('#tagFilterChips .filter-chip')].find((b) => b.textContent === "Tom's"); chip?.click(); await sleep(50);
  check('a tag with an apostrophe filters', !!chip && !!document.querySelector('#tagFilterChips .filter-chip.active') && /Better name/.test(document.querySelector('#view-journal').textContent));
  window.setCatFilter('all');
  id('searchInput').value = 'name?'; let broke = ''; try { window.applyFilters(); } catch (e) { broke = e.message; }
  check('a question mark is searched for as itself', !broke && !/Better name/.test(id('journalList')?.textContent || ''), broke);
  id('searchInput').value = ''; window.applyFilters();

  window.go('history'); window.changeMonth(-1); window.go('today');
  if (!phone) check('Habits shows this month after looking back in Calendar', !/December/.test(id('view-today').textContent) || /January/.test(id('view-today').textContent));
  window.openModal('2027-01-20'); await sleep(50); key('Escape'); await sleep(400);
  check('Escape closes a day', !isOpen('editModal') && id('editModal').style.display === 'none');
  window.__addDays(1); document.dispatchEvent(new Event('visibilitychange')); await sleep(100);
  check('after midnight a new entry gets the new date', id('entryDate').value === '2027-01-22' && id('entryDate').max === '2027-01-22', id('entryDate').value);
}
