# Patch (Habit Tracker) — How It Works

A learning walkthrough of a **single-file vanilla + Firebase PWA** for daily habit
tracking, with a per-day counter and a calendar heat view. Read it next to
`index.html`.

> Skim **Part 1** (the mental model — note the whole-document sync), then **Part 2**
> (the patterns), then the map in **Part 3**. **Part 4** traces one tap through the
> day's log.

---

## Part 0 — Run it

It's a PWA — deploy to Firebase Hosting or serve over http/https (Auth won't run over
`file://`). Stack: one `index.html` (~3,300 lines, vanilla HTML+CSS+JS) using the
**modular Firebase SDK** (Auth + Firestore) with `localStorage` fallback, plus two
CDN libs — JSZip (backup export/import) and SortableJS (drag-reorder) — and the Inter
font from Google Fonts (falls back to the system font offline).

Look: the November 2026 redesign (design canvas "Patch Redesign"). Neutral paper ground
`#F6F6F3`, white cards, one blue accent `#1D4ED8`, a dark "Just Do It" card. Status
colours: Full = blue, Never Zero = light blue, Missed = orange. All colours are tokens in
`:root` at the top of the `<style>`. The logo is `icon.svg` (a stitched-on patch with a
check); `icon-180.png` / `icon-512.png` are full-bleed renders of it for the home screen.

---

## Part 1 — The big picture

### 1.1 Three data objects, one user document

The entire app is three things: `habits` (the list you track), `logs` (per-day
records), and `journal`. On the cloud these are stored as **one Firestore document
per user** — `users/{uid}` holding `{habits, logs, journal, lastUpdated}`.

That single choice defines everything: a change re-saves the whole document
(`setDoc`), and the realtime `onSnapshot` delivers the whole document back. It's the
opposite of the sibling Stash/Nestly apps (per-item docs) — simplest possible for a
small, single-user dataset. (See those apps' HOW_IT_WORKS for the per-item tradeoff.)

### 1.2 A day is a keyed log

Days are addressed by `dateKey(y,m,d)` → `"2026-08-10"`. `getLog(dk)` lazily creates
`{ habits:{}, jdi:0 }` for a day. `logs.habits[habitId]` holds that habit's **cycled
state** for the day; `logs.jdi` is a per-day numeric counter (the **Just Do It** card —
a +/- tally shown on Today, in the desktop calendar's day panel, on the phone calendar's
"Just Do It" chip, and in the day modal). Streaks are not stored: `habitStreak(id)`
counts back over `logs` each render.

### 1.4 One page, two layouts

The same markup serves the phone and the desktop. Below 1024px it's a phone app with a
bottom tab bar; at 1024px+ the tab bar becomes a left sidebar and pages spread into
columns. Elements marked `.mob-only` / `.desk-only` show on one side only; `DESKTOP`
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

`habits`, `logs` and `journal` live in one document, `users/{uid}`. Think of two people editing copies of one
page: nobody hands in their whole page any more, they hand in only what they changed. `makeSync()` in
`sync-merge.js` keeps the last copy both sides agreed on (`localStorage['patch-sync-<uid>']`). To save, it reads
the cloud copy, works out what changed here since then (`replay()`), and writes both together in one transaction.
So work done offline survives closing the app, and an old device adds to newer work instead of wiping it. Each
write leaves an id in `writes`, so a save whose answer got lost is not counted twice.

### 2.2 Render-the-active-view on snapshot

The snapshot handler calls `renderActive()`, which asks which view is open and calls
just that render (`renderToday` / `renderCalendar` / `renderJournal` / `renderWorkout` /
`renderSettings`). One update path, minimal redraw.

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

### 2.5 Backup as a first-class feature

`exportBackup` (JSZip) bundles the data to a downloadable file; `importBackup` reads it
back. Because the whole state is three plain objects, backup/restore is trivial —
another payoff of the simple data model.

### 2.6 CDN dependencies (the one caveat)

JSZip and SortableJS load from CDNs in `<head>`. That's the single external
dependency in an otherwise self-contained file — offline-first for data, but those two
features need the scripts to have loaded.

---

## Part 3 — The map (hot functions)

Navigate `index.html` by function:
- **Storage/auth:** `load`, `persist`, `onAuthStateChanged` handler, `onSnapshot`
  subscription, `migrateHabitNames`.
- **Day model:** `dateKey`, `todayKey`, `getLog`, `habitStreak`.
- **Shell:** `go(view)`, `renderHeader`, `renderActive`, `activeView`, `DESKTOP`, `ico()`
  (inline SVG icons).
- **Today view:** `renderToday`, `cycleHabit`, `setHabit`, `adjJDI`, `renderMonthGrid`.
- **Calendar:** `changeMonth`, `renderCalendar`, `renderDayPanel`, `calTapDay`,
  `calSelectDay`, `calSetStatus`, `calAdjJDI`, `calPickHabit`; day modal
  `openModal`/`renderModalHabits`/`cycleModalHabit`/`adjModalJDI`.
- **Journal:** `renderJournal`, `getFilteredEntries`, `applyFilters`, selection +
  `exportSelected`; new entry `openNewEntry`/`showStep`/`saveEntry`. On desktop
  `placeJournalEditor` moves the entry form (`#journalStep2`) out of the modal into the
  page's right-hand panel; `editorInline()` tells the two homes apart.
- **Workout (daily full-body "snacks", gamified — Nov 2026):** `SNACK_EX` (7 lifts, each
  with a break trigger), `snackScore(dk)` (XP: set 1, set at limit/Boss 2, core × 2 = 3,
  walk 2 per 10 min, Boss record +3, Full Body Clear +5; 25 XP keeps the streak, Sunday =
  core × 2 + 30 min walk), `snackStreak`, `snackRecords`/`snackPrevBoss` (Friday Boss set
  vs the previous Boss set), `snackLogSet`/`snackRemoveSet`/`snackTogglePass`/`snackCore`/
  `snackWalk`, `renderWorkout`. Day type from `snackDayType`: Mon/Wed/Fri heavy (Fri = Boss
  fight), Tue/Thu/Sat light, Sun rest. Data lives in `logs[dk].snack =
  { sets: {exId: [{w, r, lim, boss}]}, core, walk, pass }`. Stepper drafts (`snackDraft`)
  are in memory only and prefill from the last logged set. The old 6-day split
  (`logs[dk].workout`) was removed from the UI; its logged history is left in the data.
- **Settings:** `renderSettings`, `renderAccount`, `addHabit`, `removeHabit`,
  `exportBackup`, `importBackup`.
- **Reorder:** `initHabitSortable`, `reorderHabitsFromDOM` (SortableJS, Settings list).
- `sw.js` = offline PWA shell (bump `CACHE` when the shell or icons change).

---

## Part 4 — One tap, Today → calendar

1. On Today you tap a habit → `cycleHabit(id)` reads `getLog(todayKey())` and advances
   `logs[dk].habits[id]` to its next state.
2. `persist()` writes `localStorage` and `setDoc`s the whole `users/{uid}` document.
3. `renderToday` redraws the row in its new state.
4. On your other device, `onSnapshot` fires with the updated document → replaces
   `habits/logs/journal` → re-renders whatever view is active there.
5. Open Calendar → `renderCalendar` reads `logs` and paints today's cell with the new
   state (phone: in the chosen habit's month; desktop: as one bar in today's cell, and
   in the day panel). Same data, different view.

---

## Part 5 — How to change things (recipes)

| You want to… | Where | What to do |
|---|---|---|
| Add a habit-day state | `CYCLE`, `STATUS_LABEL`, `SEG_OPTIONS`, `STATUS_CLASS`/`GRID_CLASS` + CSS | Extend the cycle; style the new state |
| Change a colour | `:root` tokens at the top of `<style>` | Every component reads the tokens |
| Phone-only or desktop-only piece | `.mob-only` / `.desk-only` | Breakpoint is 1024px; `isDesktop()` in JS |
| Rename a habit safely | `HABIT_RENAMES` | Map its `id` → new name/icon; applies on next load |
| Add a view | a `.view` + nav button, `VIEW_TITLES`, `renderHeader`, `renderActive` | Register it so `go()` and snapshots re-render it |
| Change the JDI counter | `adjJDI` / `.jdi-*` CSS | It's a per-day integer in `logs[dk].jdi` |
| Backup format | `exportBackup`/`importBackup` | Whole-state is three plain objects |

**Golden rule:** it's one document per user — every write re-saves the whole thing and
every snapshot replaces the whole thing. That simplicity is the design; don't reach for
per-item docs unless the data outgrows it.

---

## Part 6 — The 13-week view (added 24 December 2026)

**Files:** `thirteen-core.js` (rules, no DOM), `thirteen.js` (screens and saving), `thirteen.css`.
`index.html` only mounts it, hands it the signed-in user, and adds it to backup/restore.

**What it shows:** up to four 13-week goals. A day holds one must-do and two "if there is room"
items; a finished item tied to a goal is one step. Phone opens on Today. PC opens on Squares,
which also holds the scoreboard and the week's tactics; Goals is the other tab.

**Plan (PC tab):** 13 weeks by 7 days, Sunday to Saturday, printed on one A4 page. Entries live in
`duties`, with optional `kind`, `repeat`, `until`, `end`, `time` and `prep`. Think of a repeat as a
stamp: only the first date and the rule are saved, and `duties()` works out the rest for the dates
on screen. Preparation is saved as "days before", so moving an event moves its preparation too.
An app window older than this version drops the new fields when it saves, so reload every device after deploying.

**The planning worksheet (inside Plan):** think of one notebook with two facing pages, saved in the same 13-week record.
- *Dates* are the `duties` above with three more optional fields: `area`, `on` (chosen weekdays, 0 is Sunday) and `ex` (exceptions to a repeat). `ex` maps the date the rule gave to `''` (skipped) or a new date (moved), like a sticky note on a printed timetable. `rounds()` applies it; `occurrences()` stays the plain rule.
- *Week table* is the `levels` map, one record per line: week (`w`), row, level 1 to 3, text, owner. One record per line means two devices seldom touch the same one.
- *Areas* always carry two letters beside the colour, so black-and-white print still reads.
- *Undo* is a removal flag taken back: `restoreRecord()` writes the old record with a newer time, so it also wins on other devices.
- *Older windows:* they strip unknown fields but keep the time. At equal times `merge()` keeps the copy with more fields, so the device that still has them puts them back.
- *Trying it without deploying:* `node tests/serve.mjs`, then `http://localhost:8500`. This uses your real sign-in and live data.

**The chain and the scoreboard:** think of a gear train. The day is the only gear you turn; the rest move because of it.
- `tactics` are the week's jobs, keyed by their Sunday (`w`). "Do today" (`pullTactic`) copies one onto an empty day line and stores its id there as `w`. `tacticDone()` looks for a ticked line with that id, so a tactic has no tick of its own that could disagree.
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

**Tests:** `node --test tests/core.test.mjs` (rules) and `node tests/ui.mjs` (the real page in
headless Edge with a stand-in for Firebase; add `shots` for screenshots in `tests/.out`).
`node tests/sweep.mjs` opens every screen at ten sizes, with normal and very long names, measures what is cut off or
cannot be reached, and saves a picture of each. It takes about two minutes for three sizes: `size=390x844 screen=plan`.

## Signing in, and why the button waits

Think of the login screen as a receptionist. While Google is still confirming you, the button is off, because a second tap would tear up the first request. `patch-signin-tried` in localStorage remembers which way was used (full-page redirect or popup window). If you come back signed out, the next tap uses the other one. A small plain script beside the main one offers Reload if the app code never loads.

## Loading the cloud copy safely

Nothing is written until the cloud record has been read, because reading it is the first step of every write (Part 2.1). When a save fails, a line under the page title says so, and it is tried again every 30 seconds, when the connection returns and when you leave the app. If someone else signs in on the same device, the first person's copy is put aside under their own name (`ownData()` in `index.html`). Tests: `tests/sync-merge.test.mjs`.

## The guide

`help.js` holds the text behind every ? button. Change a control, change its line there.

## The linear year

Think of a ruler for each month, laid one under the other: day 1 is always at the left, day 31 at the right. Plan > Year draws it (look: Nick Milo's Linear Calendar).

- **Worked out:** `linearYear(state, year, off)` in `thirteen-core.js` cuts anything that runs past the end of a month, decides where each name fits (in the line, right of it, or left of it near the edge) and gives it a line of its own, so names never overlap.
- **By day name:** each month slides right by the weekday of its 1st (`shift`), across 37 columns instead of 31, so weekends line up. This is the default; the choice is kept on the device.
- **Small marks:** weekly repeats sit as small marks under their days and are named once in the Every week row. Preparation and the month-end reports are left out until asked for. Both switches are kept on the device, not in the record.
- **Saved:** one new map, `someday`: `{ m: 'YYYY-MM', t, area }`. Giving one a date makes a normal entry and removes the Sometime line only once that entry is saved.
- **The form:** the same Plan form, floating over the page (`panelOpen`), so the year keeps the full width.

## The Energy view and energy cost

Think of each weekday as a tall glass, and each commitment as something poured into it every week. Plan > Energy draws seven columns (weekdays) by 53 rows (weeks). A band is as wide as the share of one day's energy it takes, so a weekly commitment fills its column from January to December and the white space is what is left.

- **Saved:** two optional fields on a duty, `cost` (1 to 100) and `why`. `clean()` drops a cost that is not a number above zero.
- **Worked out:** `yearLoad(state, year)` in `thirteen-core.js` reuses `rounds()`, so skipped and moved rounds are right without extra code. Weekday figures are averages over the whole year.
- **No cost yet:** drawn as a thin striped band and left out of every percentage, never guessed.

## Plan has its own page

Think of two doors into one room. The 13 weeks and Plan buttons both open `#view-t13`; `go('plan')` calls `Thirteen.openPlan()` and `go('t13')` calls `home()`. They share one record, so nothing is saved twice. On the PC the grid and the form scroll separately, and `render()` puts both scroll positions back after a redraw.

## Who may read what

`firestore.rules` is the source for the Firestore rules. Publish with `firebase deploy --only firestore:rules`. Each signed-in person can reach only their own `users/{uid}` record and the 13-week record under it. The `inviteCodes` and `sharedBabies` blocks are leftovers from the baby app and are open to any signed-in person; Patch does not use them.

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
- **Data:** `resets['<that Sunday>'] = { glad, v, her, ex, q, u }`. `v` says per unfinished tactic: `a` keep, `b` only the first step, `c` drop. `q` marks the two-tap version.
- **What it changes:** a kept tactic moves to this week, a dropped one is flagged as gone, a missing date becomes a duty, and Monday's must-do goes through `planNext()`. It all happens on Done, so closing half way changes nothing.
- **Changing answers:** decided tactics stay in the list through `v`, so Drop can go back to Keep.
- **Nothing gets stranded:** leftovers go back to the last full reset, four weeks at most. The two-tap version moves only the job you picked.
- **The Reset page:** `go('reset')` opens it through `Thirteen.openReset()`, like Plan. `status()` in `check.js` and `week.js` says what each row can do. `openScreen()` remembers where a check was opened from, so Close leads back there.
- **Done late:** Monday to Friday, `d` holds the day it was done. The must-do goes to the next day, and the nightly check still comes.
- **How sure** (0 to 10) was asked in both checks until 27 December 2026. Old `sure` and `fix` values are kept but no longer shown.
