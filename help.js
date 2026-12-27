// The guide behind every "?" button: what each screen is for, what each control does, what the words mean.
// Plain data first, so the same text can be reused outside the app.
export const GUIDE = {
  t13: {
    title: '13 weeks',
    why: 'Your goals, from three years down to today. Each tab is one step closer, and today’s must-do is where it all starts.',
    start: 'New here? Open All goals, say or type what you want, choose up to three, then write today’s must-do.',
    items: [
      ['All goals', 'The full list. Speak several goals in one go, or type them one by one. Give each a pillar and, if you like, a crest.'],
      ['Choose', 'Puts a goal in the 13 weeks. Three is the most: to add one, take one off first. A goal you take off goes back to the list with its details.'],
      ['A goal', 'Tap it to say what it looks like by the end of the year, what will be finished in 13 weeks, and what counts: finished tasks or a weekly action.'],
      ['Small habit', 'A pillar without a goal keeps one small habit instead, so it is never empty.'],
      ['Vision', 'One or two lines for each step: 3 years, year, 13 weeks, 4 weeks, week and today. It saves as you type.'],
      ['Decisions', 'What you have settled, so you do not have to settle it again. They sit beside the goals.'],
      ['3 years, year, 13 weeks, 4 weeks, week', 'The same plan from far to near. Tap any day to open it, or a week’s number to open that week.'],
      ['The crests above the calendar', 'Show one part of life only. Everything brings it all back.'],
      ['A filled box, an empty box', 'Filled: you moved that goal that day. Outlined: it is planned.'],
      ['Today', 'One must-do and two extras if there is room. Give the must-do a time, tie it to a goal, then tick it.'],
      ['Shield button', 'Adds a crest to a task or a calendar entry, so it shows under My life. A task takes its goal’s crest by itself.'],
      ['Carry over', 'Shows when your last must-do was not finished. One tap brings it to today.'],
      ['Start two minutes', 'Starts a timer on your must-do. Pressing it answers tonight’s first question.'],
      ['I need a lift', 'For the dull middle. It shows how little is left in these 4 weeks, what you already did, and one next move with a 10-minute timer.'],
      ['Keep, Shrink, Swap, Park', 'Change a goal on purpose. Shrink halves what is left. Swap and Park put it back on the list, where it stays safe.'],
      ['Scoreboard', 'Under the 13 weeks. One card for each goal: how often you did its weekly action, or how many tasks are finished.'],
      ['This week’s tactics', 'Small jobs for the week. “Do today” copies one into today.'],
      ['Dates, vacation and duties', 'At the end of All goals. Your start date, your days away and fixed duties.'],
      ['Print', 'What you see, on A4. Not on Today, All goals or Reset.'],
    ],
    words: [
      ['Pillar', 'The reason behind a goal: Mastery, Meaning, Creation, Connection or Rest.'],
      ['4 weeks', 'Three working weeks and one lighter reset week. Three of these and a last week make 13.'],
      ['Start, Build, Push, Reset, Big reset', 'The kinds of week. Start and Reset are light, Push is the big one, Big reset is week 13.'],
      ['Weekly action', 'Something you control and repeat, such as three workouts. It is what gets counted.'],
      ['Parking box', 'A place to drop ideas so they stop distracting you.'],
      ['Practice days', 'Days before your start date. You can use everything, but nothing counts yet.'],
    ],
  },
  reset: {
    title: 'Reset',
    why: 'Five short stops: day, week, 4 weeks, 13 weeks and year. The one that is due opens by itself.',
    start: 'In the evening, open Tonight’s check. On Sunday, open Sunday’s reset instead.',
    items: [
      ['Day', 'Tonight’s check: did you start, how often you drifted, what you are grateful for, and up to 3 things for tomorrow. The first is your must-do, with its time.'],
      ['Week', 'Sunday’s reset: look back, decide what happens to unfinished tactics, then set Monday’s must-do. “Tired?” makes it two taps. Missed it? Any day until Friday.'],
      ['4 weeks', 'Keep, shrink, swap or park each goal. See which pillar is hungry, plan one thing for joy, and write one line for the next 4 weeks.'],
      ['13 weeks', 'Close each goal as done, carried on or dropped. Keep the decisions that held, rate each part of life, and choose the next three. Closing opens in week 13.'],
      ['When the next 13 weeks begin', 'They start by themselves with the goals you chose. If you chose none, your present goals stay until you do.'],
      ['Year', 'Read the vision, write what the year taught you, change the vision where it changed, and break it into the new year.'],
      ['The wheel', 'Slide each part of life from 1 to 10, then save. The dashed line is the time before. The blue shape is now.'],
      ['A step', 'Tap its line to tick it. You can stop halfway: the ticks and words are kept.'],
      ['What the numbers show', 'When you start best and what you were grateful for, over the last two weeks.'],
    ],
    words: [
      ['Must-do', 'The single thing that makes the day count.'],
      ['Tactic', 'One small job for the week.'],
      ['Yellow dot', 'That reset is due now.'],
    ],
  },
  life: {
    title: 'My life',
    why: 'The parts of life that matter to you, each with its own crest, and everything you gave to it.',
    start: 'Tap a crest. Then tap the pen and write why it matters.',
    items: [
      ['Crests', 'The wall. The small marks under a crest are the 13 weeks: filled when you gave it something that week.'],
      ['A crest', 'Opens its page: why it matters, its goals and habits, what is coming up, photos, and the story so far.'],
      ['The pen', 'Changes the name, the why, the symbol, the colour and the words that suggest it in the journal.'],
      ['Add a crest', 'For a part of life that is missing. Yours have a simple crest; the first ones are painted.'],
      ['Retire this crest', 'Takes it off the wall. Everything it was on is kept, and Hobbies has Bring back.'],
      ['Tasks', 'This week’s tasks, the ones without a crest first. Give one a crest and it moves to its place.'],
      ['Hobbies', 'What you do now, what is resting, and what you want to try. Move them any time: resting is not failing.'],
      ['I did it today', 'Marks a hobby for today. Tap again to take it back.'],
      ['See it in the month', 'Opens the 4 weeks with only this crest showing.'],
      ['Write about it', 'A new journal entry that already carries the crest.'],
    ],
    words: [
      ['Shield and round', 'A shield is a part of life, a round one is a hobby, a dashed one is still to try.'],
    ],
  },
  plan: {
    title: 'Plan',
    why: 'Put everything with a date on one page, so you see the crowded weeks before you are in them.',
    start: 'Start with fixed dates. Then add what repeats. Then give each event its preparation.',
    items: [
      ['Dates', 'The 13 weeks on one page (a list by week on the phone). Give each entry a name, a date and, if you like, an area and a time.'],
      ['Preparation', 'What has to be done first, and how many days before. Move the event and its preparation moves too.'],
      ['Areas', 'Faith, Family, Health, Work and Build. Each has a colour and two letters. The buttons at the top show one area at a time.'],
      ['How often?', 'Weekly or every 2 weeks on the days you tick, monthly by date or by weekday, and more. “Repeat until” is optional.'],
      ['Only the one of…', 'Open one round of a repeating entry to skip it or move it. “Put back” reverses it.'],
      ['Year', 'One row for each month, one column for each day. Click a day to add something. A thing that runs over several days is drawn as a line from its first day to its last.'],
      ['By date, By day name', 'How the days line up. By date puts every 1st on the left. By day name puts Sundays under Sundays, so weekends and weekdays run straight down the year.'],
      ['Sometime', 'At the end of each month’s row. For what belongs in that month but has no date yet. Open it and press “Give it a date” when you know.'],
      ['Areas in the year', 'Each has its own shape and colour. Press one to hide it: its dates stay as small grey marks, and its weekly repeats are left out.'],
      ['Every week', 'What repeats weekly is named once above the months, and marked small under each day it falls on. Press a name to change it. The buttons on the right hide weekly repeats, or add preparation and the month-end reports.'],
      ['Energy', 'Each column is a weekday and each row a week. A weekly commitment runs down its whole column, and its width is the energy it takes. White space is what you have left.'],
      ['Energy cost', 'How much of one day’s energy something takes: Light 10%, Steady 25%, Heavy 50%, Draining 80%, or your own number. Write why, so you can check it later.'],
      ['Undo', 'After removing, skipping or moving, a bar at the bottom puts it back.'],
      ['Week table', 'Homeschool, home, goals and business ideas, each at three levels, with an owner. One table for each week.'],
      ['Copy the week before', 'Shows on an empty week. It copies every line and owner across.'],
      ['Print and Print blank', 'What you see on A4, or an empty sheet to fill in by pen. A filter prints only that area.'],
      ['BUSY', 'A week with two or more events or deadlines. Weekly repeats are not counted.'],
    ],
    words: [
      ['Start', 'The first week of four. Month-end comes first, so aim for 1 goal step.'],
      ['Build', 'The second week. Back into your goals: 3 steps.'],
      ['Push', 'The third week and the big one: 5 steps, mostly on your main goal.'],
      ['Reset', 'The fourth week. Finish loose ends, check in and rest: 1 step.'],
      ['Review', 'Week 13. Look back, then choose the next goals.'],
    ],
  },
  today: {
    title: 'Habits',
    why: 'Mark how each habit went today. It takes under a minute.',
    items: [
      ['A habit row', 'Tap to move through Full, Never Zero, Missed, then blank.'],
      ['Just Do It', 'Tap + each time you start a task without putting it off. Tap − to correct it.'],
      ['Blue + at the top', 'Goes to Settings, ready to type a new habit.'],
      ['Bar at the top', 'One segment for each habit, coloured by today’s status.'],
    ],
    words: [
      ['Full', 'You did all of it.'],
      ['Never Zero', 'You did a small version. It counts.'],
      ['Missed', 'It did not happen. It costs one day, never all of them.'],
      ['Of the last 30 days', 'How many of them you marked Full or Never Zero.'],
    ],
  },
  history: {
    title: 'Calendar',
    why: 'One habit across a whole month, so you can see the pattern and fix a day you forgot.',
    items: [
      ['Habit buttons', 'Choose which habit the month shows. Swipe sideways for more.'],
      ['A day', 'Opens that day so you can change any habit. Future days are locked.'],
      ['Arrows', 'Move one month back or forward.'],
      ['Three boxes', 'Totals for the month and habit you are looking at.'],
    ],
    words: [],
  },
  journal: {
    title: 'Journal',
    why: 'Write or say a line about the day. Saving it ticks the Journal habit for that date.',
    start: 'Tap the round +, then write or tap the microphone. One line is enough.',
    items: [
      ['+', 'A new entry. The first line becomes the title when you start a second one.'],
      ['The date at the top', 'Tap it to write about another day.'],
      ['Journal, Memory, Gratitude, Prayer', 'What kind of entry it is. A prayer can be marked as answered later.'],
      ['Microphone', 'Turns speech into text. EN or FIL chooses the language you speak. Not every browser has it.'],
      ['Suggestions with a +', 'Patch offers a date, a kind or a crest it noticed in your words. Nothing is added unless you tap it.'],
      ['Add a crest', 'Files the entry under a part of life or a hobby. It then also shows on that crest’s page.'],
      ['Photo', 'One for each entry, made smaller before it is kept.'],
      ['X while writing', 'Closes and keeps a draft. The next + goes on where you stopped.'],
      ['Remember this?', 'One older memory, a different one each day.'],
      ['Search', 'Looks in words, crests, old labels and dates, such as “3 february”.'],
      ['Calendar', 'Dots show the days you wrote, coloured by crest. Tap a day to read it or write about it.'],
      ['Filter', 'Shows one crest or only the bookmarked ones. Choosing entries to export is here too on the phone.'],
      ['Export', 'Saves the chosen entries as notes for your vault, in one ZIP file.'],
      ['Also that day', 'What else happened: finished tasks and calendar entries.'],
      ['Delete', 'Removes the entry. The bar at the bottom undoes it for a few seconds.'],
    ],
    words: [
      ['Not sent yet', 'It is safe on this device and goes to your account when you are online.'],
    ],
  },
  workout: {
    title: 'Workout',
    why: 'Short sets spread through the day. The blue line above each exercise is your cue to do one.',
    items: [
      ['− and +', 'Set the weight and reps before you log.'],
      ['Log set', 'Saves the set and adds XP. Three sets of a lift is the most per day.'],
      ['At limit +1', 'Turn on before logging if you had only 1 or 2 reps left. Heavy days only.'],
      ['Boss set', 'Fridays only. One set to failure. Beat last Friday for 3 extra XP.'],
      ['A logged set', 'Tap it to remove it.'],
      ['Injury pass', 'Back or elbow pain? This counts the lift as covered without doing it.'],
      ['Log round, +10 min', 'Record core rounds and walking.'],
    ],
    words: [
      ['XP', 'Points. 25 make the day count in the last 30.'],
      ['Clear', 'How many lifts you have covered. Covering all of them adds 5 XP.'],
      ['Heavy, light, rest', 'Heavy is Monday, Wednesday and Friday. Sunday is rest: core and a walk.'],
    ],
  },
  settings: {
    title: 'Settings',
    why: 'Your list of habits, your backup and your account.',
    items: [
      ['Six dots', 'Hold and drag to change the order.'],
      ['Bin', 'Removes a habit, after asking. Journal has a lock because it ticks itself.'],
      ['Add habit', 'Type a name, then tap the button.'],
      ['Export', 'Saves everything except photos in one backup file.'],
      ['Import', 'Puts everything back to how it was in the file, on all your devices. What you added since then is removed.'],
      ['Export photos', 'Saves your journal photos as their own file.'],
      ['Read the old journal', 'The journal as it was before the new one. It can only be read.'],
      ['Sign out', 'Your data stays in your account.'],
    ],
    words: [],
  },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const list = (rows) => `<dl class="help-list">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;

let opener = null;
export function openHelp(view) {
  const g = GUIDE[view];
  if (!g) return;
  opener = document.activeElement;
  const el = document.getElementById('helpModal');
  document.getElementById('helpTitle').textContent = g.title;
  document.getElementById('helpBody').innerHTML = `<p class="help-why">${esc(g.why)}</p>${g.start ? `<p class="help-start">${esc(g.start)}</p>` : ''}
    <h3>What everything does</h3>${list(g.items)}${g.words.length ? `<h3>What the words mean</h3>${list(g.words)}` : ''}`;
  el.style.display = 'flex';
  document.getElementById('helpBody').scrollTop = 0;
  void el.offsetWidth;   // lets the sheet slide in from its closed position
  el.classList.add('open');
  document.getElementById('helpClose').focus({ preventScroll: true });
}
export function closeHelp() {
  const el = document.getElementById('helpModal');
  el.classList.remove('open');
  setTimeout(() => { if (!el.classList.contains('open')) el.style.display = 'none'; }, 260);
  opener?.focus?.({ preventScroll: true });
}
