// The Long Row, used the way a person would: every goal, the choosing, the boxes, a lift, the resets, and the day the next 13 weeks begin.
const START = '2027-01-03', NEXT = '2027-04-04', D = '2027-01-21';
export async function run({ mode, $, text, view, press, type, choose, check, saved, settle, sleep, tab, seed, cards, goalId, real }) {
  const phone = /phone/.test(mode), act = (a, v) => press(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  const T = await import('/thirteen.js'), R = await import('/row-core.js'), goal = (t) => cards('goals').find((g) => g.t === t), rec = (p) => window.__db['users/test/' + p], live = () => Object.values(saved().goals).filter((g) => !g.gone), on = (a, v) => $(`[data-act="${a}"][data-v="${v}"]`).getAttribute('aria-pressed') === 'true';
  const fits = async (name) => { for (const w of phone ? [320, 375, 414] : [0]) { if (w) view().style.maxWidth = w + 'px'; await sleep(30); check(`${name} fits${w ? ' ' + w + 'px' : ''}`, view().scrollWidth <= view().clientWidth + 1, `${view().scrollWidth} > ${view().clientWidth}`); view().style.maxWidth = ''; } };
  // The cards go up in small batches, so wait for what is expected, in real time.
  const soon = async (name, f, extra) => { await sleep(600); await real(f); check(name, f(), extra?.()); };
  await seed();

  // the full list: said out loud, split, fixed, added
  let ear = null; class Ear { start() { ear = this; setTimeout(() => this.onstart?.()); } stop() { setTimeout(() => this.onend?.()); } abort() { this.stop(); } } window.SpeechRecognition = window.webkitSpeechRecognition = Ear;
  tab('goals'); act('lrspeak'); await sleep(30);
  ear.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'I want to run ten kilometres next I want to read <b>twelve</b> books next to sleep early' }], { isFinal: true })] }); await sleep(30);
  check('speech is split into goals', view().querySelectorAll('[data-row="heard"]').length === 3, String(view().querySelectorAll('[data-row="heard"]').length));
  act('lrjoin', 2); check('two can be joined up', view().querySelectorAll('[data-row="heard"]').length === 2); act('lrunhear', 1);
  type($('[data-row="heard"]'), 'Run ten kilometres'); act('lrkeep'); await settle();
  check('fixed words are what is kept', !!goal('Run ten kilometres') && cards('goals').length === 4 && !$('.l-heard'));
  const run = goal('Run ten kilometres'); choose($(`[data-row="pillar"][data-v="${run.id}"]`), 'Mastery'); await settle();
  check('a goal gets its pillar', goal('Run ten kilometres').pillar === 'Mastery' && !!$('.l-ps [data-act="lredit"][data-v="' + run.id + '"]'));
  act('lrpick', run.id); check('a fourth is refused', /Three are chosen already/.test(text()) && live().length === 3);
  const fam = goal('Homeschool term one'), famId = goalId('Family'); act('lrpick', fam.id); await settle();
  check('taking one off keeps it on the list', live().length === 2 && !!goal('Homeschool term one') && !on('lrpick', fam.id));
  act('lrpick', fam.id); await settle();
  check('choosing it again brings its details back', live().some((g) => g.id === famId && g.total === 14 && g.name === 'Family'), JSON.stringify(live()));
  await fits('All goals');

  // a new goal asked for from another page
  T.addGoal({ crests: ['marriage'] }); check('a new goal opens with its crest', on('lredc', 'marriage') && cards('goals').length === 4);
  $('form[data-form="goalcard"]').requestSubmit(); check('it needs words', /Write the goal first/.test(text()) && cards('goals').length === 4);
  type($('[data-k="ed-t"]'), 'A date night'); $('form[data-form="goalcard"]').requestSubmit(); await settle();
  check('then it is on the list', goal('A date night')?.crests.join() === 'marriage' && !goal('A date night').cycles?.[START]);
  T.editGoal(goal('Trend pages in the pack').id); act('lredc', 'work'); choose($('[data-k="ed-pillar"]'), 'Creation'); type($('[data-k="ed-pillar"]'), 'Creation'); type($('[data-k="ed-aim"]'), 'A pack that <i>explains</i> itself'); await fits('the goal page'); $('form[data-form="goalcard"]').requestSubmit(); await settle();
  check('crest, pillar and aim are saved', goal('Trend pages in the pack').crests.join() === 'work' && goal('Trend pages in the pack').pillar === 'Creation' && goal('Trend pages in the pack').aims['2027'] === 'A pack that <i>explains</i> itself');

  // today
  tab('day'); type($('[data-k="text-0"]'), 'Send it'); press(`[data-act="lrgoal"][data-i="0"][data-v="${goalId('Work')}"]`); await settle();
  T.tickTask(D, 0, true); await settle(); check('a tick from another page is the same tick', saved().days[D].items[0].done && $('[data-k="done-0"]').getAttribute('aria-pressed') === 'true');
  T.tickTask('2027-01-22', 0, true); check('a day still to come cannot be ticked', !saved().days['2027-01-22']);
  check('the goal brings its crest', on('lrwear', 'work')); act('lrwear', 'kids'); await settle();
  check('its crests are saved apart from the goal', cards('tags').some((t) => t.crests.join() === 'work,kids') && goal('Trend pages in the pack').crests.join() === 'work', JSON.stringify(cards('tags')));
  // writing the day: the bar folds, one empty circle waits, Enter goes on
  const line = (i) => $(`.l-item[data-i="${i}"]`), box = (i) => line(i).querySelector('textarea'), shown = (i) => line(i).offsetHeight > 0, enter = (el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const item = (i) => saved().days[D].items[i], pickOn = (i, a, v) => line(i).querySelector(`[data-act="${a}"][data-v="${v}"]`).click();
  document.activeElement?.blur(); await sleep(50);
  check('one empty circle waits, not two', shown(1) && !shown(2) && !$('.l-item.open') && !/If there is room|No goal/.test($('.l-plan').textContent));
  box(0).focus(); check('writing opens the bar', line(0).matches('.open') && !line(1).matches('.open') && line(0).querySelector('.b-goals').offsetHeight > 0);
  enter(box(0)); check('Enter goes to the next line', document.activeElement === box(1) && line(1).matches('.open') && !line(0).matches('.open'));
  type(box(1), 'Buy bread'); check('the next empty one shows while typing', shown(2) && !line(1).matches('.vacant'));
  box(1).setSelectionRange(3, 3); pickOn(1, 'lrgoal', famId); check('a goal is one tap and the cursor stays put', document.activeElement === box(1) && box(1).selectionStart === 3 && line(1).matches('.open'));
  pickOn(1, 'lrbar', '1~crests'); check('the shield swaps goals for crests', line(1).querySelector('.b-crests').offsetHeight > 0 && !line(1).querySelector('.b-goals').offsetHeight && document.activeElement === box(1));
  pickOn(1, 'lrwear', 'chores'); check('crests stay open for a second one', line(1).querySelector('.b-crests').offsetHeight > 0 && on('lrwear', 'kids') !== undefined);
  type(box(1), 'Buy bread and milk'); box(1).blur(); await settle();
  check('more words keep the crest', cards('tags').some((t) => t.id === R.taskTag(D, 'Buy bread and milk') && t.crests.includes('chores')) && item(1).g === famId && !$('.l-item.open'), JSON.stringify(cards('tags')));
  tab('goals'); tab('day'); check('and it shows on the line', /Family/.test(line(1).querySelector('.l-tagged').textContent) && !!line(1).querySelector('.l-tagged .l-wear'));
  pickOn(0, 'lrbar', '0~time'); check('the time opens its choices without the keyboard', line(0).querySelector('.b-time').offsetHeight > 0 && document.activeElement.tagName === 'BUTTON');
  pickOn(0, 'lrtime', '08:00'); check('a time is one tap', item(0).at === '08:00' || $('.l-time').textContent === '8:00 AM', $('.l-time').textContent); await settle(); check('and is saved', item(0).at === '08:00');
  document.activeElement?.blur(); await sleep(50); type(box(1), ''); await settle(); check('an emptied line folds away again', shown(1) && !shown(2) && !item(1).t);
  act('lrfloor', 'Rest'); await settle(); check('a pillar without a goal keeps a small habit', cards('goals').length >= 5 && !!rec('goals/floorRest')?.habit && window.__db['users/test'].habits.some((h) => h.id === rec('goals/floorRest').habit));
  act('lrhabit', rec('goals/floorRest').habit); await settle(); check('and its tick is the habit’s own tick', window.__db['users/test'].logs[D].habits[rec('goals/floorRest').habit] === 'full' && on('lrhabit', rec('goals/floorRest').habit));
  await fits('Today');

  // vision, decisions, the filter
  tab('block'); type($('[data-row="vision"]'), 'Keep it <b>small</b>'); const f = $('form[data-form="decide"]'); f.elements.t.value = 'No new projects'; f.requestSubmit(); await settle();
  check('vision and decisions belong to these 4 weeks', rec('visions/b' + START).t === 'Keep it <b>small</b>' && cards('decisions')[0].period === 'b' + START && !view().querySelector('.l-rail b b'));
  act('lrdrop', cards('decisions')[0].id); await soon('a decision can go', () => !cards('decisions').length);
  document.querySelector('#jtoast button')?.click(); await soon('and come back', () => cards('decisions').length === 1);
  T.openMonth('work'); check('My life opens these weeks for one crest', on('lronly', 'work') && $('.l-tab[aria-current]').dataset.v === 'block' && view().querySelectorAll('.l-box.dim').length > 20); act('lronly', 'all');
  await fits('4 weeks');
  for (const v of ['three', 'year', 'cycle', 'week']) { tab(v); check(`${v} opens`, $('.l-tab[aria-current]').dataset.v === v); await fits(v); }
  check('no typed markup became real', !view().querySelector('.lr i i, .lr b b'));

  // a lift
  tab('day'); act('lrlift'); check('a lift shows what is already done', /You already did this/.test(text()) && /1 goal box filled/.test(text().replace(/\s+/g, ' ')), $('.l-lift')?.textContent); await fits('the lift');
  act('lrredo', goalId('Build') + '~Shrink'); await settle(); check('shrink halves what is open', saved().goals[goalId('Build')].total === 6);
  act('lrredo', goalId('Build') + '~Keep'); await settle(); check('keep puts it back', saved().goals[goalId('Build')].total === 12);
  act('lrten'); check('ten minutes run', /\d+:\d\d left/.test(text())); act('lrlift');

  // resets
  const nav = (id) => document.getElementById('nav-' + id).hasAttribute('aria-current');
  press('[data-act="lrtab"][data-v="reset"]'); check('Reset is a tab of Today', nav('t13') && !nav('plan') && !!$('.lr-reset')); tab('week'); check('the menu follows to Plan', nav('plan') && !nav('t13') && $('.l-tab[aria-current]').dataset.v === 'week');
  tab('reset'); window.go('t13'); check('Today leads out of Reset', !!$('.lr') && !$('.lr-reset'));
  window.go('reset'); for (const r of ['day', 'week', 'block', 'cycle', 'year']) { act('lrrt', r); await fits('the ' + r + ' reset'); }
  act('lrrt', 'block'); act('lrstep', 'block~0'); act('lrhungry', 'Rest'); await settle(); check('the 4-week reset is kept', rec('visions/r-b' + START).ticks[0] === 1 && rec('visions/r-b' + START).hungry === 'Rest' && on('lrhungry', 'Rest'));
  act('lrrt', 'cycle'); check('goals close in week 13, not before', $('[data-act="lrclose"]').disabled && /28 March/.test(text()));
  type($('[data-row="rate"][data-v="work"]'), '7'); type($('[data-row="rate"][data-v="x-health"]'), '4'); act('lrrate'); await soon('the wheel goes up', () => !!rec('ratings/' + D)?.v);
  check('the wheel is saved for today', JSON.stringify(rec('ratings/' + D).v) === '{"work":7,"x-health":4}', JSON.stringify(rec('ratings/' + D)));

  // week 13, then the day the next 13 weeks begin
  document.activeElement?.blur(); window.__addDays(66); document.dispatchEvent(new Event('visibilitychange')); await sleep(100); window.go('today'); window.go('reset');
  check('in week 13 the 13-week reset opens by itself', on('lrrt', 'cycle') && !$('[data-act="lrclose"]').disabled);
  act('lrclose', goal('Trend pages in the pack').id + '~done'); act('lrclose', fam.id + '~carried'); await settle();
  check('done and carried are kept, with their count', goal('Trend pages in the pack').cycles[START].r === 'done' && goal('Trend pages in the pack').cycles[START].n === 1 && !!goal('Homeschool term one').cycles[NEXT]?.g, JSON.stringify(goal('Trend pages in the pack').cycles));
  check('and it says what happens', /You begin with Family/.test(text()), $('.l-roll').textContent); act('lrplan'); act('lrpick', run.id);
  await soon('one more is chosen for the next 13 weeks only', () => !!goal('Run ten kilometres').cycles?.[NEXT]?.g && live().length === 3 && nav('plan'), () => JSON.stringify([goal('Run ten kilometres'), live().length, nav('plan'), $('.l-status')?.textContent]));
  document.activeElement?.blur(); window.__addDays(7); document.dispatchEvent(new Event('visibilitychange')); await settle();
  check('the next 13 weeks start by themselves', saved().settings.start === NEXT && live().map((g) => g.name).sort().join() === 'Family,Run ten kilometres', JSON.stringify([saved().settings, live()]));
  check('a goal left open keeps its result', goal('Thirteen live on PC').cycles[START].r === 'open'); check('and the days before are untouched', saved().days[D].items[0].done);
  tab('goals'); check('the list shows how it ended', /Cycle 1: done, 1 of 16/.test(text()), text().slice(0, 900));
}
