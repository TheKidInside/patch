// The guide behind every "?" button: what each screen is for, what each control does, what the words mean.
// Plain data first, so the same text can be reused outside the app.
export const GUIDE = {
  t13: {
    title: '13 weeks',
    why: 'Your plan for the next 13 weeks. Write the one thing that matters today and tick it when it is done.',
    start: 'New here? Tap “Add your goals” and add one. Then come back and write today’s must-do.',
    items: [
      ['One must-do', 'The single thing that makes today count. It saves as you type.'],
      ['If there is room', 'Two optional extras. Leave them empty on a hard day.'],
      ['Goal menu', 'Says which goal the task moves. It appears once you have added a goal.'],
      ['Done', 'Ticks the task. If it has a goal, that goal moves one step. Tap again to undo.'],
      ['Carry over', 'Shows when your last must-do was not finished. One tap brings it to today.'],
      ['At', 'The time you will do the must-do. A time makes it far more likely to happen.'],
      ['Tonight’s check', 'Did you start, how often you drifted, what you are grateful for, and 3 things for tomorrow. The first is your must-do and gets a time; the other two are optional. It asks one more question only when an answer calls for it.'],
      ['Sunday’s reset', 'Takes the place of the nightly check on Sundays. Look back at last week, decide what happens to unfinished tactics, then set Monday’s must-do. “Tired?” makes it two taps.'],
      ['Start two minutes', 'Starts a timer on your must-do. Pressing it answers tonight’s first question, and “I drifted, back now” counts for the second.'],
      ['What the numbers show', 'At the end of the check. When you start best, over the last two weeks. It says so if there are too few days to tell.'],
      ['Scoreboard', 'One card per goal. The big number is how often you did the weekly action. Tap +1 when you do it, on the day.'],
      ['When it gets hard', 'Your own if-then line. It appears on the card only when that goal is behind.'],
      ['Thin bar on a card', 'The result itself. The small upright mark is where an even pace would be.'],
      ['Thirteen small boxes', 'One for each week. The strongest green means you reached that week’s number.'],
      ['This week’s tactics', 'Up to five small jobs for the week. “Do today” puts one on today’s list, and ticking it there ticks it here.'],
      ['Year, 13 weeks, week, today (PC)', 'The strip at the top. Each box serves the one before it.'],
      ['Squares (PC)', 'One small square for each of the 91 days, one row for each goal. Click a day to see it below.'],
      ['Coming up', 'Your next three dated duties. It is a list to read, not buttons.'],
      ['Goals and dates', 'Where you add goals, set your start date and vacation, and add duties.'],
      ['Parking box', 'A place to drop ideas so they stop distracting you. You look at them again at the next checkpoint: the end of week 4, 8 and 13.'],
    ],
    words: [
      ['Step', 'One finished task that is tied to a goal.'],
      ['Driver', 'The weekly action that moves a goal, such as three workouts. You control it, so it is what you track.'],
      ['Week types', 'Start and Reset weeks are light, Build is medium, Push is the big one.'],
      ['Pace', 'Steps done compared with where an even spread over the 91 days would put you. Vacation days are left out.'],
      ['Checkpoint', 'The end of weeks 4, 8 and 13. That is when you change the plan.'],
      ['Practice days', 'Days before your start date. You can use everything, but steps do not count yet.'],
      ['Duty', 'Something you must do on a fixed date. The two month-end report dates are added for you.'],
    ],
  },
  reset: {
    title: 'Reset',
    why: 'The daily and the weekly check in one place. A short look back, then one clear next thing.',
    start: 'In the evening, open Tonight’s check. On Sunday, open Sunday’s reset instead.',
    items: [
      ['Tonight’s check', 'Monday to Saturday. It sets up to 3 things for tomorrow. The first is your must-do, with its time.'],
      ['Grateful for', 'Tap the area. Writing what it was is optional. The last two weeks are listed under “What the numbers show”.'],
      ['Sunday’s reset', 'Look back at last week, decide what happens to unfinished tactics, then set Monday’s must-do. “Tired?” makes it two taps.'],
      ['Missed Sunday', 'Do it any day until Friday. It then sets tomorrow’s must-do, and the nightly check still comes that evening.'],
      ['Close', 'Leaves your plan as it was. The weekly answers you already tapped stay until you reload the app.'],
      ['What the numbers show', 'When you start best, over the last two weeks.'],
    ],
    words: [
      ['Must-do', 'The single thing that makes the day count.'],
      ['Tactic', 'One small job for the week.'],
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
      ['Never Zero', 'You did a small version. It still keeps the streak.'],
      ['Missed', 'It did not happen. This ends the streak.'],
      ['Streak', 'Days in a row marked Full or Never Zero.'],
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
    why: 'Write or speak a short reflection. Saving one ticks the Journal habit for that day.',
    items: [
      ['New entry', 'Pick a question, or Custom entry, then write.'],
      ['Microphone', 'Turns speech into text, in English or Filipino. Not every phone browser supports it.'],
      ['Search', 'Looks in titles and text.'],
      ['All, Tags, Topics, People', 'Show only entries carrying that kind of label. Tap a label below them to narrow it further.'],
      ['Select', 'Choose several entries and export them together as a ZIP file.'],
      ['An entry', 'Opens it to read, edit, label, export or delete.'],
      ['Export to Obsidian', 'Saves the entry as a note file that you can put in your vault.'],
    ],
    words: [],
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
      ['XP', 'Points. 25 in a day keeps the streak.'],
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
      ['Export to Files', 'Saves everything in one backup file.'],
      ['Import a backup', 'Loads a backup file back in.'],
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
