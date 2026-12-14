# Sim Golf League

The sim golf league's scoring app (same app as McClurg Golf Sim): a saved list of golfers, one-off matches, and leagues with weekly matchups. Installable as an app (PWA).

## How it works
- **Golfers:** name, 18-hole course handicap and every round they've played. Nine-hole rounds use half the handicap.
- **New match:** pick golfers, a format, 9 or 18 holes and net or gross scoring. The app makes teams by handicap or at random, and you can move golfers between teams.
- **New league:** set the rules once and get a weekly schedule, with new partners each week or the same teams all season. Each week is a match, and standings rank golfers by **Score**, their average final net (lowest wins).
- **Formats:** alternate shot, scramble (2–4 golfers), best ball (2–4) and stroke play.
- **Handicap allowances** (World Handicap System defaults, editable in Settings):
  - Alternate shot: 60% low + 40% high, or 50% of combined
  - Scramble: 2 golfers 35/15, 4 golfers 25/20/15/10, 3 golfers 30/20/10 (no official number)
  - Best ball: 85% of each golfer's handicap
  - Stroke play: 95%
- **Placement bonus** (optional): strokes off net by finish, e.g. 4, 3, 2, 1.

## Who can change what
- **Anyone:** start matches and leagues, enter scores, swap in a sub, finish a match.
- **Admin password:** golfers and handicaps, settings, renaming leagues and adding weeks, reopening finished matches, deleting.

The server enforces these rules too (`api/_rules.js`), so they can't be bypassed from the browser.

## Data
All data is one JSON document in Vercel Blob, read and written by `api/state.js`. Every save is a new version, and the last 50 are kept as history. Saves carry a revision number, so if two people save at once, the second save is replayed on top of the first.

## Setup (Vercel)
1. Connect a Blob store to the project (this sets `BLOB_READ_WRITE_TOKEN`).
2. The admin password is the `ADMIN_PIN` environment variable (or `ADMIN_PASSWORD` if set).
3. Moving from the old app: until the first admin save, the app reads the old league from `api/league` (read-only) and converts it, keeping every golfer, sub, week, score and locked team handicap. The first admin unlock saves it in the new format.

## Files
- `index.html`: layout and styles
- `app.js`: the app
- `api/`: storage, password check and permission rules
- `sw.js`: offline support
- `manifest.webmanifest`, `icons/`: install as an app
