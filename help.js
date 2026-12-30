// The guide behind every "?" button: what each screen is for, what each control does, what the words mean.
// Plain data first, so the same text can be reused outside the app.
export const GUIDE = {
  t13: {
    title: 'Today',
    why: 'What to do now, and nothing else. The plan behind it is in Plan.',
    start: 'Write one must-do. Tap its circle when it is done.',
    items: [
      ['The big line', 'Your must-do, the one thing that makes the day count.'],
      ['The dashed circles', 'Optional, two at most. A new empty one shows when the one above is written.'],
      ['The bar while you write', 'Tap a goal so the task counts for it. The shield opens the crests.'],
      ['The time', 'Tap it under the must-do and choose when you start.'],
      ['Lines from the week', 'A line you gave to today in Plan, Week, is here by itself. Tick it in one place and it is ticked in both.'],
      ['Carry over', 'Shows when your last must-do was not finished. One tap brings it to today.'],
      ['2 min', 'Starts a timer on your must-do. Pressing it answers tonight’s first question.'],
      ['What moves your goals, Small habits', 'Tap a circle when you did it. A pillar without a goal keeps one small habit instead.'],
      ['What else can I do?', 'Opens everything your week still holds, in its three levels. Tick it there, or press + Today to put it on today’s list.'],
      ['On the calendar', 'What has a date today. Tap it to change it. The shield adds a crest, so it shows under My life.'],
      ['More', 'The day before and after, the journal, today’s vision and decisions, why it matters, what is coming up and the parking box.'],
      ['I need a lift', 'For the dull middle. It shows how little is left in these 4 weeks, what you already did, and one next move with a 10-minute timer.'],
      ['Keep, Shrink, Swap, Park', 'In the lift: change a goal on purpose. Shrink halves what is left. Swap and Park put it back on the list, where it stays safe.'],
      ['Reset', 'Looking back: day, week, 4 weeks, 13 weeks and year.'],
    ],
    words: [
      ['Must-do', 'The single thing that makes the day count.'],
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
      ['Week', 'Sunday’s reset: look back, decide what happens to what was left of the bare minimum, then set Monday’s must-do. “Tired?” makes it two taps. Missed it? Any day until Friday.'],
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
      ['Bare minimum', 'The lines of the week that must happen. Plan, Week, is where you write them.'],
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
    why: 'From every goal down to this week. Each tab is one step closer, and Week is where you plan the days.',
    start: 'New here? Open All goals, say or type what you want and choose up to three. Then write the week’s bare minimum.',
    items: [
      ['All goals', 'The full list. Speak several goals in one go, or type them one by one. Give each a pillar and, if you like, a crest.'],
      ['Choose', 'Puts a goal in the 13 weeks. Three is the most: to add one, take one off first. A goal you take off goes back to the list with its details.'],
      ['A goal', 'Tap it to say what it looks like by the end of the year, what will be finished in 13 weeks, and what counts: finished tasks or a weekly action.'],
      ['3 years, year, 13 weeks, 4 weeks', 'The same plan from far to near. Tap any day to open its week.'],
      ['Vision and decisions', 'One or two lines for each step, and what you have settled. They save as you type.'],
      ['The crests above the calendar', 'Show one part of life only. Everything brings it all back.'],
      ['A filled box, an empty box', 'Filled: you moved that goal that day. Outlined: it is planned.'],
      ['Scoreboard', 'Under the 13 weeks. One card for each goal: how often you did its weekly action, or how many tasks are finished.'],
      ['Week', 'Seven days on top, then one list in three levels. A square is a date, a circle is something to do, a filled circle is done.'],
      ['A line of the week', 'Write it, then use the bar under it: which day, who does it, and its crest or goal. Enter goes to the next line. Empty a line to remove it.'],
      ['Day', 'Puts the line on that day’s page. Press the same day again to take it off.'],
      ['Start with last week’s lines', 'Shows on an empty week. It copies every line, with its level, person and crest.'],
      ['Dates or Weekdays', 'In the year: line the months up by the 1st, or by Sundays.'],
      ['Add a date', 'In Week and in the year. A name and a day are enough. It can repeat, and “Get ready” reminds you some days before.'],
      ['More, on a date', 'A last day for something longer, the part of life it belongs to, or “No day yet, just a month”.'],
      ['Only this one, or all after it', 'Asked when you save or remove something that repeats. What is behind you stays as it was. To change every one, open it from “Dates, vacation and duties”.'],
      ['Changed, Put back', 'On a repeating date: the days you moved or took out. Put back returns one to its usual day.'],
      ['Dates, vacation and duties', 'In 13 weeks and All goals. Your start date, your days away and every date in one list.'],
      ['Undo', 'After removing something, or changing a date that repeats, a bar at the bottom puts it back.'],
      ['Print', 'What you see, on A4.'],
    ],
    words: [
      ['Bare minimum', 'Enough for a hard week. When it is done, you may rest.'],
      ['We have time', 'For a normal week.'],
      ['Best case', 'Only when everything else went well.'],
      ['Pillar', 'The reason behind a goal: Mastery, Meaning, Creation, Connection or Rest.'],
      ['4 weeks', 'Three working weeks and one lighter reset week. Three of these and a last week make 13.'],
      ['Start, Build, Push, Reset, Big reset', 'The kinds of week. Start and Reset are light, Push is the big one, Big reset is week 13.'],
      ['Weekly action', 'Something you control and repeat, such as three workouts. It is what gets counted.'],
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
