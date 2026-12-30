# Patch: how it works

A learning walkthrough of a plain JavaScript app that runs in the browser, works offline and keeps itself in step across
devices with Firebase. There is no build step: what is in the folder is what runs.

> Read **Part 1** for the big picture, then the part about the screen you want to change. The map of files is in 1.1.

---

## Part 0: Run it

- **Try it without deploying:** `node tests/serve.mjs`, then `http://localhost:8500`. This uses your real sign-in and live data. Sign-in does not work from a file.
- **Outside code:** Firebase (sign-in and storage), JSZip (exports), SortableJS (dragging habits) and Google Fonts. `sw.js` keeps a copy of all of them, so the app starts offline.
- **Two looks:** the older pages use the tokens in `:root` in `index.html` (paper ground, blue `#1D4ED8`). The Long Row (`row.css`), the journal (`space.css`) and My life (`life.css`) each carry their own, under `.lr`, `.ios` and `.lf`.

---

## Part 1: The big picture

### 1.1 Three filing systems, one front desk

Think of an office with one front desk and three cabinets. The desk (`index.html`) signs you in, shows the menu and opens the right room. Each cabinet has its own lock and its own courier to the cloud, so trouble with one never stops the others.

| Cabinet | What is in it | Where it lives | Its courier |
|---|---|---|---|
| Habits | habit list and day logs | one record, `users/{uid}` | `sync-merge.js` |
| 13 weeks | days, dates, the week's lines, checks, the chosen goals' details | one record, `users/{uid}/thirteen/state` | `thirteen.js` with `merge()` in `thirteen-core.js` |
| Cards | journal entries, crests, all goals, visions, decisions, tags, ratings, photos | one record for each thing, `users/{uid}/{kind}/{id}` | `cards.js`, opened by `store.js` |

**The rooms**
- `thirteen.js` is the shell of the 13 weeks. Inside it: `row.js` (Today and every tab of Plan), `weekpage.js` (Plan's Week), `dates.js` (the sheet for a date), `check.js` (the nightly check) and `week.js` (Sunday's reset).
- `journal.js` is the journal, `life.js` is My life. Habits, Calendar, Workout and Settings are still in `index.html`.
- **Rules apart from screens:** every `*-core.js` file has no screens in it, so node can test it: `thirteen-core`, `row-core`, `journal-core`, `life-core`, `check-core`, `week-core`.
- **Shared tools:** `ui.js` (dates, icons, `paint()`, the message bar), `speech.js` (dictation), `crests.js` (the crests), `tags.js` (the sheet that puts crests on things), `help.js` (the guide).

### 1.2 A day is a keyed log

Days are addressed by `dateKey(y,m,d)` → `"2026-08-10"`. `getLog(dk)` lazily creates
`{ habits:{}, jdi:0 }` for a day. `logs[day].habits[habitId]` holds that habit's **cycled
state** for the day; `logs[day].jdi` is a per-day numeric counter (the **Just Do It** card —
a +/- tally shown on Today, in the desktop calendar's day panel, on the phone calendar's
"Just Do It" chip, and in the day modal). Nothing counts days in a row. `habitDays(id)` counts how many of the last 30 days were Full or
Never Zero, so one missed day costs one day and not everything.

### 1.4 One page, two layouts

The same markup serves the phone and the desktop. Below 1024px it's a phone app with a
floating bar of five buttons (Today, Plan, Journal, Habits, More); at 1024px+ the bar becomes a left sidebar
with all eight pages, and pages spread into columns. `--bar` is the room the floating bar needs at the end of
every page that scrolls: a new page without it hides its last line. Elements marked `.mob-only` / `.desk-only` show on one side only; `DESKTOP`
(a `matchMedia`) lets the JS ask which side it's on, and a change listener redraws the
open view when you cross the line. The header (`renderHeader`) fills the eyebrow, title
and the page's action buttons for whichever view is open.

### 1.3 Local-first, then cloud, then realtime

```
 load() from localStorage    → instant render, even offline
 onAuthStateChanged          → sync.open(): what was not sent last time is still known
 onSnapshot → sync.arrive()  → the cloud copy lands, with this device's unsent changes on top
 persist()                   → saves on the device, then sync.push() a moment later
```

The app renders from local data immediately and upgrades to cloud data when auth
resolves — no blank loading state.

---

## Part 2 — The patterns that repeat

### 2.1 One record, changes replayed on top

`habits` and `logs` live in one document, `users/{uid}`. Think of two people editing copies of one
page: nobody hands in their whole page any more, they hand in only what they changed. `makeSync()` in
`sync-merge.js` keeps the last copy both sides agreed on (`localStorage['patch-sync-<uid>']`). To save, it reads
the cloud copy, works out what changed here since then (`replay()`), and writes both together in one transaction.
So work done offline survives closing the app, and an old device adds to newer work instead of wiping it. Each
write leaves an id in `writes`, so a save whose answer got lost is not counted twice. The document also still holds
the `journal` list from before the new journal. `sync-merge.js` passes it through and never changes it.

### 2.2 Render-the-active-view on snapshot

The snapshot handler calls `renderActive()`, which asks which view is open and calls
just that render (`renderToday` / `renderCalendar` / `renderWorkout` / `renderSettings`, or `draw()` of the journal and My life). One update path, minimal redraw.

### 2.3 In-code, id-based migrations

Data evolves without a migration table: `HABIT_RENAMES` maps a habit `id` to a new
name/icon and `migrateHabitNames` applies it on every load (local and cloud), persisting
if it changed. A locked Journal habit (`h-journal`) is force-inserted if missing. Old
data self-heals on open.

### 2.4 Tap to cycle a day's state

Habits aren't just done/not-done — on the phone, `cycleHabit(id)` advances a habit's
state for the day (Not logged → Full → Never Zero → Missed → clear), writing into
`logs[dk].habits[id]`. On desktop each row has a Full / Never Zero / Missed segmented
control (`segControl` builds it; `setHabit` sets a state, picking it again clears it).
The calendar uses the same two ideas: on the phone you pick a habit chip and tap days to
cycle it (`calTapDay`); on desktop you select a day (`calSelectDay`) and set every habit
in the side panel (`calSetStatus`, `calAdjJDI`). Today's desktop page also has a
habits × days grid (`renderMonthGrid`) whose cells open the day modal.

### 2.5 Backup

`exportBackup` writes one JSON file, version 2: `habits`, `logs`, `cards` (everything from `cards.dump()`) and `thirteen`.
Until the old journal has been copied over, its list goes in as well. Photos are saved apart, by `exportPhotos()` in
`journal.js`. `importBackup` puts all three cabinets back to how they were in the file, on every device: `cards.restore()`
brings back what is in the file and marks what came later as deleted. A file from before the new journal still works: its list
goes through `fromOld()`.

### 2.6 Drawing without losing your place

`paint(el, html)` in `ui.js` changes a part of the page only when its text really changed, and puts the keyboard position
(`data-f`) and scroll position (`data-s`) back. The box you write in is never redrawn while it is open.

---

## Part 3: The map of `index.html`

Navigate `index.html` by function:
- **Storage/auth:** `load`, `persist`, `onAuthStateChanged` handler, `onSnapshot`
  subscription, `migrateHabitNames`.
- **Day model:** `dateKey`, `todayKey`, `getLog`, `habitDays`.
- **Shell:** `go(view)`, `renderHeader`, `renderActive`, `activeView`, `DESKTOP`, `ico()`
  (inline SVG icons).
- **Today view:** `renderToday`, `cycleHabit`, `setHabit`, `adjJDI`, `renderMonthGrid`.
- **Calendar:** `changeMonth`, `renderCalendar`, `renderDayPanel`, `calTapDay`,
  `calSelectDay`, `calSetStatus`, `calAdjJDI`, `calPickHabit`; day modal
  `openModal`/`renderModalHabits`/`cycleModalHabit`/`adjModalJDI`.
- **Workout (daily full-body "snacks", gamified — Nov 2026):** `SNACK_EX` (7 lifts, each
  with a break trigger), `snackScore(dk)` (XP: set 1, set at limit/Boss 2, core × 2 = 3,
  walk 2 per 10 min, Boss record +3, Full Body Clear +5; 25 XP makes the day count, Sunday =
  core × 2 + 30 min walk), `snackDays`, `snackRecords`/`snackPrevBoss` (Friday Boss set
  vs the previous Boss set), `snackLogSet`/`snackRemoveSet`/`snackTogglePass`/`snackCore`/
  `snackWalk`, `renderWorkout`. Day type from `snackDayType`: Mon/Wed/Fri heavy (Fri = Boss
  fight), Tue/Thu/Sat light, Sun rest. Data lives in `logs[dk].snack =
  { sets: {exId: [{w, r, lim, boss}]}, core, walk, pass }`. Stepper drafts (`snackDraft`)
  are in memory only and prefill from the last logged set. The old 6-day split
  (`logs[dk].workout`) was removed from the UI; its logged history is left in the data.
- **Settings:** `renderSettings`, `renderAccount`, `addHabit`, `removeHabit`,
  `exportBackup`, `importBackup`.
- **Reorder:** `initHabitSortable`, `reorderHabitsFromDOM` (SortableJS, Settings list).
- **What the rooms may use:** `store.app` is the list of things `index.html` lends to the new pages: the habits, a day's status, ticking the Journal habit, opening an entry, a crest or a goal. A page never reaches into another page by itself.
- `sw.js` keeps the app for offline use. The page and its code open from that copy without asking the network, like a book on your own shelf; a newer edition is fetched behind it and is used at the next start, or at once with the Update button. Add every new file to `ASSETS`. Each release needs a new number: `node tests/stamp.mjs` makes it from the files (`deploy.cmd` does this), and `tests/assets.test.mjs` fails when it was forgotten. Without a new number a release reaches nobody.
- **Opening before sign-in answers:** `patch-in` on the device names the account that was signed in last time. If it is there, your data shows at once and Google is asked behind it. What you change meanwhile is marked unsent (`sync.open(uid, null)` in `sync-merge.js`) and goes up after the answer. Signing out removes it. Tested in `tests/early.mjs`.

---

## Part 4: One tap, from the phone to the PC

1. On Habits you tap a habit. `cycleHabit(id)` moves `logs[day].habits[id]` to its next state.
2. `persist()` saves it on the device at once and tells `sync-merge.js`, which sends it a moment later.
3. `renderToday` draws the row in its new state.
4. On the PC the changed record arrives. What was not sent from there yet is put on top, and the open page is drawn again.

---

## Part 5: How to change things

| You want to… | Where | What to do |
|---|---|---|
| Add a habit-day state | `CYCLE`, `STATUS_LABEL`, `SEG_OPTIONS`, `STATUS_CLASS`/`GRID_CLASS` + CSS | Extend the cycle; style the new state |
| Change a colour | `:root` tokens at the top of `<style>` | Every component reads the tokens |
| Phone-only or desktop-only piece | `.mob-only` / `.desk-only` | Breakpoint is 1024px; `isDesktop()` in JS |
| Rename a habit safely | `HABIT_RENAMES` | Map its `id` → new name/icon; applies on next load |
| Add a view | a `.view` + nav button, `VIEW_TITLES`, `renderHeader`, `renderActive` | Register it so `go()` and snapshots re-render it |
| Change the JDI counter | `adjJDI` / `.jdi-*` CSS | It's a per-day integer in `logs[dk].jdi` |
| A new kind of card | `COLS` in `cards.js` and `firestore.rules` | Both, or saving is refused. Publish the rules first |
| Backup format | `exportBackup`/`importBackup` | See 2.5 |

**Golden rule:** something small that is counted belongs in a day's log. Something with words that you will look back at belongs on its own card.

---

## Part 6: The 13 weeks

**Files:** `thirteen-core.js` (rules, no DOM), `thirteen.js` (screens and saving), `thirteen.css`.
`index.html` only mounts it, hands it the signed-in user, and adds it to backup/restore.

**What it shows:** up to three 13-week goals (`MAX_GOALS`; a fourth from before stays until you take it off). A day holds
one must-do and two optional items; a finished item tied to a goal is one step. Phone and PC both open
on Today. The screens are in Part 7.

**Dates:** entries live in `duties`, with optional `kind`, `repeat`, `on` (chosen weekdays, 0 is Sunday), `until`, `end`, `time`,
`area` and `prep`. Think of a repeat as a stamp: only the first date and the rule are saved, and `duties()` works out the rest for the
dates on screen. Preparation is saved as "days before", so moving an event moves its preparation too.
- *One round apart:* `ex` maps the date the rule gave to `''` (skipped) or a new date (moved), like a sticky note on a printed timetable. `rounds()` applies it.
- *Only this one, or all after it:* a repeating date opens on the round you tapped (`roundOf`), and Save or Remove asks which ones. *Only this one* (`changeOne`) crosses the round off the timetable and writes a separate note for that day. *All after it* (`changeRest`) stops the old timetable the day before (`until`) and prints a new one from there, so the past keeps its old look. `from` is only needed when the new one must keep counting from the old first day, such as the 31st seen in February. Undo takes both records back (`made`). From the full list there is no round, so a change there is for every one.
- *No day yet:* `someday` holds `{ m: 'YYYY-MM', t }`. Giving it a day makes a normal entry; the old line goes only once that entry is saved.
- *One sheet for all of it:* `dates.js`. Name and day first, the rest behind More. It opens from Week, the year and the list under "Dates, vacation and duties".
- *Undo* is a removal flag taken back: `restoreRecord()` writes the old record with a newer time, so it also wins on other devices.
- *Older windows* drop fields they do not know, so reload every device after deploying.
- *Left from before:* `cost` and `why` (the energy view, gone since 28 December 2026) are still carried along in the record. Nothing shows them.

**The week's lines:** think of packing a car. The bare minimum goes in first, then what fits, then the nice extras.
- A line is one record in `tactics`: `w` its Sunday, `t` words, `g` goal, `l` level (none is 1, the bare minimum; 2 we have time; 3 best case), `o` who, `c` crests, `d` the day it waits for, `x` the day it was ticked in the week itself.
- **Giving it a day** (`giveDay`) puts it on that day's page and stores its id there as `w`. Only the bare minimum may become the must-do. When the day is full, the line keeps the day in `d` and shows in the week only.
- **One tick, not two:** `tacticDone()` looks for a ticked day line with that id. `x` is used only when the line is on no day page.
- **The old week table:** `foldLevels()` turns each line of the `levels` map into a week line (`v` + its old id) while the record is cleaned, so it happens once and the same on every device.
- **Trying it without deploying:** `node tests/serve.mjs`, then `http://localhost:8500`. This uses your real sign-in and live data.

**The chain and the scoreboard:** think of a gear train. The day is the only gear you turn; the rest move because of it.
- `drives` counts a goal's weekly action, keyed `goalId~day`. `marks` holds measured results, same key. One small record per goal per day means two devices rarely touch the same one.
- `score()` turns those into a card. Only days already past are due, vacation days shrink the week's target, and a result is compared with the date it was measured.
- `years` holds one line per year. `cycleYear()` picks the year most of the cycle falls in.

**Saved apart from habits:** `users/{uid}/thirteen/state`, plus `localStorage['thirteen-<uid>']`.
Each save reads the cloud copy and merges inside one transaction, so a device never replaces
records it has not seen. Everything read from storage, the cloud or a backup goes through `clean()`.
Every record carries `u` (last changed). `merge()` keeps the newer record on each side, and a
removal is a `gone` flag, so an old open tab cannot undo newer work. The habit
record works differently: see Part 2.1. Restoring a backup goes through `restore()`, which stamps
everything as new, so the backup also wins on your other devices.

**Rules worth knowing**
- Only today can be ticked. Past days are read-only; future days can be planned.
- Typing saves without redrawing, so a button pressed straight after still gets its click.
- A change from another device waits until you leave the field you are in.
- The screen moves to the new day by itself (habits too: `rollDay()` in `index.html`).

**One thing to check after deploying:** the line at the bottom of the view. If it says
"Not syncing (permission-denied)", the live rules are older than `firestore.rules`: publish them again
(see "Who may read what").

## Part 7: The Long Row

Think of one road seen from different heights. From a plane you see three years, from a hill 13 weeks, on foot today. It is the same road each time, so nothing is saved per view.

- **Two doors, one room:** Today (today and the resets) and Plan (all goals, 3 years, the year, 13 weeks, 4 weeks, week) both open `#view-t13` and share one record. `go('t13')` calls `home()`, `go('plan')` calls `openPlan()`, `go('reset')` opens the second tab of Today. Each remembers its own day: `S.day` for Today, `S.at` for Plan.
- **Files:** `row-core.js` holds the rules (tested in `tests/row-core.test.mjs`). `row.js` draws the tabs inside the page that `thirteen.js` owns and uses its buttons for ticking and checks, so there is one way to finish a task.
- **Today is light on purpose:** what is not for doing now waits behind More (`S.more`).
- **What else can I do?** (`elseBox` in `row.js`, `S.else`) unfolds this week's lines in their three levels. The circle is the week's own tick; “+ Today” gives the line today (`giveDay`) and only shows when the list has room (`hasRoom`).
- **Week never redraws while you write** (`weekpage.js`). The first letter turns the empty line into a record and puts a new empty one under it. `leave()` closes the line, and removes it if it was emptied. The bar only swaps its own piece of the page.
- **Today works like a paper list:** write first, label second. All three lines are always in the page; classes decide what shows. `folded()` hides an optional line until it is written in, apart from one empty one. `unfold(i, bar)` opens the bar under line `i` (`goals`, `crests` or `time`). Opening and closing never redraws, so a press always lands; `lineEvents` holds that wiring.
- **Crests follow the words:** a crest is saved under the words of its task (`taskTag`). `keepTag()` moves it along when the words change, as long as it is still the same job (`sameJob`).
- **A goal has two halves.** The card, `goals/{id}`, is the goal for life: words, pillar, area, crests, habits, an aim for each year. The other half, `state.goals`, is the detail for these 13 weeks: what will be finished and what counts. `cycles['<start date>']` on the card joins them: `{ g: the 13-week goal, d: planned details, r: how it ended, n, of }`.
- **Goals from before:** `adopt()` gives each one a card by itself. It runs only when both cabinets have heard from the cloud, or two devices would each make one.
- **Choosing** fills one of three places. `choose()` refuses a fourth: a swap, not an extra. Taking one off keeps its details.
- **The next 13 weeks** begin by themselves in `roll()`, with what you chose for them. If nothing was chosen, nothing moves. Every device works out the same answer, so doing it twice changes nothing.
- **A filled box** is worked out in `marks()`: a finished task of that goal, its weekly action, or a small habit that stands in for a pillar without a goal. Nothing is saved for it.
- **Vision and decisions** are filed under a name for each height, from `period()`: `three`, the year, the start date of the 13 weeks, `b<date>`, `w<Sunday>`, `d<day>`. The letter for the dull middle is `letter-<start>`. Ticks and answers of the longer resets are in `visions/r-…`.
- **I need a lift** only counts and reads. Shrink is the one button that changes a goal, and it can be undone.
- **The wheel** saves `ratings/{date}`, a number for each part of life. The latest older one is drawn dashed behind it.

## Part 8: Cards, one record for each thing

Think of index cards in a drawer. Each card has a number and the time it was last changed. Two drawers are put side by side by comparing card by card, and the newer card wins.

- **On the device:** a small database in the browser (IndexedDB, `patch-<uid>`), one for each account. Every open window shares it and tells the others what it wrote.
- **On each card:** `u` is when it was changed, always later than the version it replaces, so a device with a fast clock cannot win for ever. `at` is the server's own time and is what "anything new?" asks for. `gone` marks a deleted card, so other devices hear about it. `_p` (this device only) means not sent yet.
- **Sending** reads the cloud's card inside the write. If that one is newer it is taken over, never written over.
- **`store.js`** opens the drawer of the last account at once, before sign-in has answered, so there is something to read offline.
- **No room, or a private window:** the note under the page title says so, and the cards stay in memory until they are sent.
- **Photos** are one card each in `photos`, shrunk to 250 KB, fetched only when shown, and kept on the device after that.

## Part 9: The journal

- **An entry:** `{ date, k: kind, title, text, crests, star, ans, photo, t }`. `k` is `journal`, `memory`, `gratitude` or `prayer`.
- **Suggestions** (`dayHeard`, `kindHeard`, `crestsHeard` in `journal-core.js`) only offer. Nothing is filed until you tap it.
- **The Journal tick:** saving an entry marks `h-journal` Full for its date. Deleting the last entry of that date takes it off again, but only if it is still Full. A tick that got lost on the way is put back when the entry arrives on another device, for the last 7 days.
- **What you are grateful for** in the nightly check shows in the journal as well. It stays in the check, so there it can only be read.
- **The old journal:** think of moving house. `keepUnsent()` first puts aside what this device never sent. `moveOld()` then copies the old list card by card and never changes it. The move counts as done only when `allThere()` has compared every entry. Until then the old entries are shown to read. Settings still has "Read the old journal".

## Part 10: My life and the crests

- **A crest** is a card in `crests`. `crests.js` holds the first ones; they are shown, not saved, until you change one, so a new device cannot rename yours. `state` is empty for a part of life, or `now`, `resting` or `want` for a hobby. `off` is a retired one.
- **Two pictures of each:** `chip()` draws the small one, `big()` shows the painted one from `crests/`. A crest you add has only the small one.
- **Crests on things** are cards in `tags`, so the 13 weeks record does not grow: `t-<day>-<words>` for a task, `d-<id>` for a date, `h-<id>` for a habit, `s-<day>-<crest>` for a hobby you did. A task without its own takes its goal's.
- **The story so far** is worked out by `story()` in `life-core.js` from the calendar, finished tasks, habits and entries. It is not saved anywhere.

## Tests

- `node --test tests/*.test.mjs`: the rules, both couriers, the device store and the offline list. A few seconds.
- `node tests/sync-fuzz.mjs` and `node tests/cards-fuzz.mjs`: thousands of random stories with lost answers and closed apps. Nothing may be lost or counted twice.
- `node tests/rules.mjs`: `firestore.rules` in Google's own emulator on this computer. Needs Java.
- `node tests/ui.mjs`: the real page in Edge, used like a person would, with a stand-in for Firebase (`tests/stub.js`). `node tests/ui.mjs plan` runs only the runs with that in their name; `shots` saves pictures in `tests/.out`.
- `node tests/sweep.mjs`: opens every screen at ten sizes, with normal and very long words, and measures what is cut off, too small to tap, or hidden behind the bar. One size and one page: `size=390x844 screen=journal data=normal`.

## Signing in, and why the button waits

Think of the login screen as a receptionist. While Google is still confirming you, the button is off, because a second tap would tear up the first request. `patch-signin-tried` in localStorage remembers which way was used (full-page redirect or popup window). If you come back signed out, the next tap uses the other one. A small plain script beside the main one offers Reload if the app code never loads.

## Loading the cloud copy safely

Nothing is written until the cloud record has been read, because reading it is the first step of every write (Part 2.1). When a save fails, a line under the page title says so, and it is tried again every 30 seconds, when the connection returns and when you leave the app. If someone else signs in on the same device, the first person's copy is put aside under their own name (`ownData()` in `index.html`). Tests: `tests/sync-merge.test.mjs`.

## The guide

`help.js` holds the text behind every ? button. Change a control, change its line there.

## The year

Think of a ruler for each month, laid one under the other. **Weekdays** slides each one along so that Sundays stand under Sundays; **Dates** lines them all up at the 1st. Plan, 2027 draws it.

- **Worked out:** `linearYear()` in `thirteen-core.js` cuts anything that runs past the end of a month, decides where each name fits and gives it a line of its own, so names never overlap.
- **The toggle** is `yearBy` in `row.js`, kept on the device (`patch-year-by`). The row on top names the columns and each box says the other half: weekdays on top and the date in the box, or 1 to 31 on top and the weekday's letter in the box.
- **It fits the screen:** `year()` counts the lines it needs (`--n`), and `row.css` divides the height left under the title by that to get the height of one line (`--u`). Below its smallest size (`--low`) the box scrolls inside itself, with the top row pinned. Vision, goals and decisions stand under it.
- **On the phone** the year is wider than the screen. It starts at today, and the names stay in sight while you move it sideways (`position: sticky` in `row.css`).

## Who may read what

`firestore.rules` is the source for the Firestore rules. The cards may only be written with their own id and the server's own time, a photo has a size limit, and no card can be removed for real. Publish with `firebase deploy --only firestore:rules`. Publish them before the app whenever a new kind of card is added. Each signed-in person can reach only their own `users/{uid}` record and what is under it. The `inviteCodes` and `sharedBabies` blocks are leftovers from the baby app and are open to any signed-in person; Patch does not use them.

### The nightly check (27 December 2026)

A dashboard, not a passenger: a few taps every night, and a question only when a number calls for one.

- **Files:** `check-core.js` holds the rules (no DOM, tested in `tests/check-core.test.mjs`). `check.js` draws three full screens (the check, the two-minute timer, the numbers). `thirteen.js` still owns the data and hands `check.js` what it needs through `createCheck({...})`.
- **Data:** `checks['YYYY-MM-DD'] = { s, n, ok, fix, j, u }`: started, drifts (3 means 3 or more), finished, tonight's barrier, and (Sunday's reset only) the must-do it wrote. Checks from before this change have `sure` in place of `ok`. Tomorrow's must-do, time and first move (`f`) are written on tomorrow's day line, so nothing is stored twice.
- **Three things:** `planDay()` writes tomorrow's three lines. Only lines touched on this screen are written, and a line another device wrote meanwhile moves down or to the parking box.
- **Grateful for:** `ga` (one of the five areas) and `gr` (the thing). The area is needed for Done, the thing is optional. The numbers screen lists the last two weeks.
- **Two devices:** only answers tapped on this screen are saved; the rest follow the record, so an open check never undoes a newer edit. A must-do you had already written for tomorrow moves to a free line, or to the parking box.
- **One question at most:** `signal()` returns `stuck` (two days running not started), `drift` (3+), or nothing. A blank night is not a "no".
- **The night ends at 4 am:** `checkDay()` gives the day before until then.
- **The timer** stores its end time, so a locked phone or a redraw does not stretch the two minutes. Pressing Start records "started".
- **The numbers** name a pattern only with three or more days on both sides and a gap of 40 points.

### Sunday's reset (27 December 2026)

The nightly check is the daily glance at the dashboard; this is the weekly stop at the petrol station. On Sundays (until 4 am on Monday) it takes the nightly check's place.

- **Files:** `week-core.js` holds the rules (tested in `tests/week-core.test.mjs`), `week.js` draws the screens. It borrows its buttons and pages from `parts()` in `check.js`.
- **Data:** `resets['<that Sunday>'] = { glad, v, her, ex, q, u }`. `v` says for each line left of last week's bare minimum: `a` keep, `b` only the first step, `c` drop. `q` marks the two-tap version.
- **What it changes:** a kept line moves to this week, a dropped one is flagged as gone, a missing date becomes a duty, and Monday's must-do goes through `planNext()`. It all happens on Done, so closing half way changes nothing.
- **Changing answers:** decided lines stay in the list through `v`, so Drop can go back to Keep.
- **Nothing gets stranded:** leftovers go back to the last full reset, four weeks at most. The two-tap version moves only the job you picked.
- **The Reset page:** `go('reset')` opens the Reset tab of Today through `Thirteen.openReset()`. `status()` in `check.js` and `week.js` says what each row can do. `openScreen()` remembers where a check was opened from, so Close leads back there.
- **Done late:** Monday to Friday, `d` holds the day it was done. The must-do goes to the next day, and the nightly check still comes.
- **How sure** (0 to 10) was asked in both checks until 27 December 2026. Old `sure` and `fix` values are kept but no longer shown.
