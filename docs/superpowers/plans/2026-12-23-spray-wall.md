# Backspace Spray Wall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-first website where Backspace climbers browse, set and log climbs on a photo of the spray wall, and the owner adds a new wall after each reset with AI hold detection.

**Architecture:** A static React app on GitHub Pages talks to Supabase. Every write goes through a Postgres function that checks the rules, and reads are guarded by row-level security. The app only knows an `Api` interface, with a Supabase version for real use and an in-memory demo version for tests and previews. Hold detection runs in a web worker in the owner's browser.

**Tech Stack:** Vite, React 19, TypeScript, react-router (HashRouter), @supabase/supabase-js (PKCE sign-in), onnxruntime-web, fflate, qrcode, vite-plugin-pwa, Vitest, PGlite (database tests), Playwright (phone tests).

**Spec:** `docs/superpowers/specs/2026-12-23-spray-wall-design.md`

## Global Constraints

- Role colours, exact: start `#2fd048`, hand and foot `#2a7dff`, foot only `#dc8cff`, top `#ff3b3b`, each with a thin black edge. Label pills: start `#1c7c2a`, top `#d32626`. No label on foot or hand holds.
- Start and top are each 1 or 2 holds. One means match, two means one hand on each. A climb can't go up without both.
- Grades V0 to V17, stored as 0 to 17. Foot rules: `follow` ("Feet follow hands", default), `any` ("Any feet"), `campus` ("Campus").
- Brand: background `#000`, text `#fff`, secondary text `#a8a8a8`, Backspace Blue `#1d428a`, star blue `#2a60ca`, light blue `#8fb0ee`. Headlines and climb names in Stranger Things with Covered By Your Grace for numbers, everything else Poppins, all self-hosted.
- Touch targets at least 44px. Text contrast at least 4.5:1. Phone first at 390px wide, also usable at 1280px.
- Google name, photo and email are never stored in a readable table or shown.
- No personal data in the repo: no climb names from the real wall, no wall photo, no owner email, no keys except the public Supabase URL and publishable key.
- No code copied from BrianBrenner/spraywall or tobyshooters/spray (no licence). Model files keep their licences beside them.
- Tests never call a real Supabase project.

## Review Focus

1. More than 1000 rows: Supabase returns at most 1000 per request, so logs would silently vanish. Every list read must page until done. (Task 4)
2. Tapping "Sent it" or "Put it up" twice, or on slow gym signal: must not make two climbs or two sends, and a failure must keep what was typed and say what to do. (Tasks 8, 9)
3. A phone photo with rotation data, or a HEIC file: holds must land on the right place, and a file that can't be read must say so. (Task 12)
4. A log near midnight: the day must be the climber's own day, not UTC. (Task 1)
5. Long, empty, emoji or script-like climb names: must be trimmed, limited to 40 characters, and shown as plain text without breaking the layout. (Tasks 3, 7)

## File Structure

```
supabase/migrations/001_schema.sql    tables, functions, row-level security
supabase/migrations/002_storage.sql   photo bucket and its policy (Supabase only)
src/lib/types.ts        shared types
src/lib/climbing.ts     grades, sends, flashes, stats: pure rules
src/lib/geometry.ts     points, polygons, hit test, framing
src/data/api.ts         Api interface and ApiError
src/data/demo.ts        in-memory Api
src/data/supabase.ts    Supabase Api
src/data/walldata.ts    React context: session, current wall, reload
src/ui/                 Shell, Nav, Star, Name, Stepper, Sheet, icons, styles.css
src/wall/ClimbPicture.tsx  still picture of a climb
src/wall/WallView.tsx      pan, zoom, tap, draw
src/pages/              Climbs, Climb, SetClimb, Climber, Join, OldWalls, WallSettings, AddWall, HoldEditor
src/detect/             decode.ts, polygon.ts, engine.ts, worker.ts, client.ts
src/lib/wallfile.ts     backup and wall file (zip)
public/models/          detector and outline models with licences
tests/                  database rules, phone tests
```

---

### Task 1: Project and climbing rules

**Files:** Create the Vite project files, `src/lib/types.ts`, `src/lib/climbing.ts`. Test: `src/lib/climbing.test.ts`.

**Interfaces — Produces:**
- `type Role = 'start'|'hand'|'foot'|'top'`, `type Feet = 'follow'|'any'|'campus'`, `type Point = [number, number]`
- `Hold {id, wallId, outline: Point[], area, source: 'ai'|'tap'|'drawn', createdBy: string|null}`
- `Wall {id, status: 'draft'|'live'|'archived', photoUrl, thumbUrl, width, height, publishedAt, archivedAt}`
- `Climb {id, wallId, setterId, name, grade, feet, note, status: 'draft'|'up', createdAt, holds: {holdId, role}[]}`
- `Log {id, climbId, climberId, day: string /* YYYY-MM-DD */, tries, sent}`, `Vote {climbId, climberId, grade: number|null, stars: number|null}`
- `Profile {id, name, doodle, isOwner, blocked}`
- `today(now?: Date): string`, `shownGrade(climb, votes): number`, `sendCount(climbId, logs): number`, `averageStars(climbId, votes): number|null`, `isFlash(log, allLogsOfThatClimber): boolean`, `climberStats(climberId, climbs, logs, votes): {sends, flashes, hardest: number|null, byGrade: number[]}`, `checkClimb(holds): string|null`, `cleanName(raw): string`

- [ ] **Step 1: Write failing tests**
  - `shownGrade`: setter 4 with votes [5,5] gives 5; setter 4 with [5] gives 4 (tie, setter wins); setter 4 with [6,6,3,3] gives 3 (tie without the setter's grade: nearest to it, then lower); the setter's own vote row is ignored.
  - `isFlash`: first-ever log, sent, tries 1 is a flash; not when an earlier day has a log; not with tries 2.
  - `sendCount`: one climber sending on two days counts once.
  - `today(new Date(2026, 11, 23, 23, 50))` is `2026-12-23` with `TZ=Asia/Kuala_Lumpur`.
  - `checkClimb`: no start gives "Pick a start hold first."; no top gives "Pick a top hold first."; three starts gives "Two start holds at most."; 1 or 2 of each gives null.
  - `cleanName('  Slow   Burn 2.0 ')` is `Slow Burn 2.0`; 60 characters are cut to 40; an emoji is never cut in half.
- [ ] **Step 2: Run `npx vitest run src/lib/climbing.test.ts`.** Expected: FAIL, module missing.
- [ ] **Step 3: Implement `climbing.ts`** as pure functions with the signatures above.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `Add project and climbing rules`

### Task 2: Geometry

**Files:** Create `src/lib/geometry.ts`. Test: `src/lib/geometry.test.ts`.

**Interfaces — Produces:** `area(p: Point[]): number`, `contains(p: Point[], at: Point): boolean`, `bounds(ps: Point[][]): Box` with `Box {x, y, w, h}`, `pathOf(p: Point[]): string`, `hitTest(holds: Hold[], at: Point, tolerance: number): Hold|null`, `frameFor(outlines: Point[][], aspect: number, pad: number, wall: {width, height}): Box`, `simplify(p: Point[], tolerance: number): Point[]`

- [ ] **Step 1: Failing tests:** a small hold on a big one wins at its centre, the big one wins on its bare part; a tap 10px outside a hold with tolerance 14 picks it, 20px outside picks nothing; `frameFor` has the asked aspect, contains every outline, and stays inside the wall when the wall is big enough; `simplify` keeps a square's 4 corners from 400 points.
- [ ] **Step 2: Run, expect FAIL. Step 3: Implement. Step 4: Run, expect PASS. Step 5: Commit** `Add geometry`

### Task 3: Database rules

**Files:** Create `supabase/migrations/001_schema.sql`, `002_storage.sql`. Test: `tests/db.test.ts` (PGlite with a stub `auth` schema and the `anon` and `authenticated` roles).

**Interfaces — Produces** tables `profiles, walls, holds, climbs, climb_holds, logs, votes, gym (owner only)` and functions:
- `join_gym(code text, name text, doodle text)`, `update_profile(name text, doodle text)`
- `save_climb(p_id uuid, p_wall uuid, p_name text, p_grade int, p_feet text, p_note text, p_holds jsonb, p_publish boolean, p_day date default null) returns uuid`. The caller makes `p_id`, so a repeat of the same save changes the same climb.
- `delete_climb(p_id uuid)`, `add_hold(p_id uuid, p_wall uuid, p_outline jsonb, p_source text) returns uuid`
- `set_log(p_climb uuid, p_day date, p_tries int, p_sent boolean)`, `set_vote(p_climb uuid, p_grade int, p_stars int)`
- owner only: `create_wall(p_id uuid, p_photo text, p_thumb text, p_width int, p_height int)`, `save_holds(p_wall uuid, p_upsert jsonb, p_delete uuid[])`, `publish_wall(p_id uuid)`, `archive_wall(p_id uuid)`, `delete_wall(p_id uuid)`, `set_gym_code(p_code text)`, `get_gym_code() returns text`, `set_blocked(p_climber uuid, p_blocked boolean)`
- errors use `raise exception` with the sentence the climber should read.

- [ ] **Step 1: Failing tests,** each as its own test:
  - a visitor can read live climbs and can't read drafts, draft walls, or the gym code
  - a wrong gym code is refused, and 10 wrong tries in an hour locks that account out for the hour
  - the owner email joins without a code and becomes owner; nobody can make themselves owner by updating `profiles` directly
  - a signed-in person who has not joined can't set or log
  - `save_climb` with `p_publish` refuses no start, no top, 3 starts, an empty name, and a hold from another wall; saving twice with one id leaves one climb
  - a climber can't edit or delete someone else's climb; the owner can
  - after someone else logs it, the setter can change name and note, and can't change holds, grade, feet, or delete it
  - `set_log` twice on one day keeps one row; 0 tries and not sent removes it; a vote without a send is refused; the setter's own vote saves stars only
  - nothing can be set or logged on an archived wall
  - `publish_wall` archives the old live wall, and there is never more than one live wall
  - a hold used in a climb can't be deleted, and can be reshaped
  - a blocked climber can't write
  - `<script>` in a name is stored as plain text, and 41 characters are refused
- [ ] **Step 2: Run `npx vitest run tests/db.test.ts`, expect FAIL. Step 3: Write the SQL:** functions are `security definer set search_path = public`, no write policies on tables, `revoke execute` from `public` and grant only what each role needs. **Step 4: Run, expect PASS. Step 5: Commit** `Add database and its rules`

### Task 4: Data layer

**Files:** Create `src/data/api.ts`, `src/data/demo.ts`, `src/data/supabase.ts`, `src/data/page.ts`. Test: `src/data/demo.test.ts`, `src/data/page.test.ts`.

**Interfaces — Produces:**
- `WallData {wall, holds, climbs, logs, votes, profiles}`; `Session {userId, profile: Profile|null} | null`
- `interface Api { session(); onSession(cb); signIn(); signOut(); join(code, name, doodle); updateProfile(name, doodle); listWalls(); loadWall(id: string|'live'): Promise<WallData|null>; loadClimber(id); saveClimb(input: ClimbInput); deleteClimb(id); addHold(wallId, hold: NewHold); setLog(climbId, day, tries, sent); setVote(climbId, grade, stars); createWall(photo: Blob, thumb: Blob, width, height); saveHolds(wallId, upsert, remove); publishWall(id); archiveWall(id); deleteWall(id); gymCode(); setGymCode(code); climbers(); setBlocked(id, blocked) }`
- `class ApiError extends Error {}` whose message is safe to show; network failures become "No signal. Nothing was lost, try again."
- `readAll<T>(page: (from: number, to: number) => Promise<T[]>, size = 1000): Promise<T[]>`

- [ ] **Step 1: Failing tests:** `readAll` returns 2500 rows from pages of 1000 and stops after a short page; demo: save, publish, log and vote round trip; the same rule errors as Task 3 for no start, no top and vote without send.
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add data layer`

### Task 5: Shell, brand and joining

**Files:** Create `src/main.tsx`, `src/App.tsx`, `src/ui/*`, `src/pages/Join.tsx`, `src/data/walldata.tsx`, `public/brand/*`. Test: `tests/e2e/join.spec.ts`.

**Interfaces — Produces:** `useApp(): {api, session, data: WallData|null, loading, error, reload()}`, `useNeedAccount(): () => boolean` (sends a visitor to `/join` and brings them back), components `Name`, `StarButton`, `Doodle({id, size})`, `Stepper`, `Sheet`, `Button`. Routes: `/`, `/climb/:id`, `/set`, `/set/:id`, `/climber/:id`, `/join`, `/walls`, `/wall/:id`, `/settings`, `/settings/add`, `/settings/holds/:id`.

- [ ] **Step 1: Failing phone test:** a visitor on a climb taps "Sent it", lands on join, signs in, types the code, a name and a doodle, and returns to that climb. A wrong code says "That code is not right. Ask at the gym."
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add shell, brand and joining`

### Task 6: Wall picture

**Files:** Create `src/wall/ClimbPicture.tsx`, `src/wall/WallView.tsx`, `src/wall/view.ts` (pan and zoom maths). Test: `src/wall/view.test.ts`, `tests/e2e/wall.spec.ts`.

**Interfaces — Produces:** `ClimbPicture({wall, holds, climb, aspect, labels?: boolean, src: 'photo'|'thumb'})`; `WallView({wall, holds, roles: Record<string, Role>, showAll: boolean, fit: Box, drawing: boolean, onTap(hold: Hold|null, at: Point), onDrawn(p: Point[]), labels: boolean})`; `zoomAt(view, factor, at)`, `panBy(view, dx, dy)`, `clampView(view, wall, screen)`.

- One SVG holds the photo, a black layer at 44%, the bright photo clipped to the climb's holds, then outlines.
- [ ] **Step 1: Failing tests:** `zoomAt` keeps the pinched point still; `clampView` never shows past the wall by more than a quarter screen; on the phone, start and top show labels and foot does not; a tap picks the hold under it after zooming.
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add wall picture`

### Task 7: Climbs list and old walls

**Files:** Create `src/pages/Climbs.tsx`, `src/pages/OldWalls.tsx`, `src/lib/filters.ts`. Test: `src/lib/filters.test.ts`, `tests/e2e/climbs.spec.ts`.

**Interfaces — Produces:** `filterClimbs(data, me: string|null, {show: 'all'|'unsent'|'sent', from: number, to: number}): Climb[]`, newest first, the climber's own drafts on top.

- [ ] **Step 1: Failing tests:** filters by shown grade, not the setter's; sent and not sent; a 40-character name and an emoji name stay inside a 390px row; an empty wall says "Nobody has set anything. Go on then."; an archived wall has no Set button.
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add climbs list`

### Task 8: Climb page and logging

**Files:** Create `src/pages/Climb.tsx`, `src/pages/LogSheet.tsx`. Test: `tests/e2e/log.spec.ts`.

- Tries counter saves today's tries 600ms after the last tap. "Sent it" opens the sheet: tries it took, "Feels like" (three grades around the shown one), stars, Save. The setter sees no grade vote.
- Copy: first try "Show off", "Logged as a flash."; else "Ugly send", "Still counts. Logged in N tries."
- [ ] **Step 1: Failing tests:** 3 tries then Sent it saves one log with 3 tries; first try is a flash; double-tapping Save makes one log; a failed save keeps the sheet and its values with "No signal. Nothing was lost, try again."; Share copies the climb's link; an unknown climb says "That climb is gone."
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add climb page and logging`

### Task 9: Set a climb

**Files:** Create `src/pages/SetClimb.tsx`, `src/lib/setting.ts`. Test: `src/lib/setting.test.ts`, `tests/e2e/set.spec.ts`.

**Interfaces — Produces:** `tapHold(roles, holdId, role): {roles, note: string|null}`; `hintFor(role, count): string`

- Hints: start with none "Tap one or two holds to start on."; one start "Match on this one, or tap a second for the other hand."; the same for top; hand "Tap the holds for hands and feet."; foot "Tap holds that are for feet only."
- What was picked is kept on the device until it is saved, so leaving the page loses nothing.
- [ ] **Step 1: Failing tests:** third start gives "Two is the limit. Tap one to remove it."; tapping again removes; changing colour on a picked hold changes its role; full run: start, hands, foot, two tops, name, V4, note, "Put it up", and it shows in the list; double-tap makes one climb; draw a missing hold, use it, and it is on the wall for everyone; draft is only seen by its setter; reload mid-way keeps the picks.
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add setting`

### Task 10: Profiles

**Files:** Create `src/pages/Climber.tsx`, `src/ui/GradeChart.tsx`. Test: `tests/e2e/climber.spec.ts`.

- Doodle, name, sends, flashes, hardest, one-colour bar chart with a number on each bar, recent logs, climbs set. On your own: change name and doodle, sign out, and Wall settings for the owner. Counts include archived walls.
- [ ] **Step 1: Failing tests:** numbers match `climberStats` across two walls; another climber's page has no edit buttons; no sends says "No sends yet. Go climb."
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add profiles`

### Task 11: Hold detection

**Files:** Create `src/detect/decode.ts`, `polygon.ts`, `engine.ts`, `worker.ts`, `client.ts`, `public/models/*`. Test: `src/detect/decode.test.ts`, `polygon.test.ts`, `tests/detect.spec.ts`.

**Interfaces — Produces:** `decodeBoxes(data, n, scale, minScore = 0.25, overlap = 0.5): BoxScore[]`, `maskToOutline(logits, size, toPhoto): Point[]|null`, `detector(): {find(photo: ImageBitmap, onProgress(done, total)): Promise<Point[][]>, outlineAt(at: Point): Promise<Point[]|null>, close()}`

- Detector: 2560 square input, grey 114 padding, output `[1,5,n]`. Outliner: 1024 crops with 300 overlap plus one full view, boxes as two-corner prompts (labels 2 and 3), taps as one point (label 1). Keep a mask when over 25% of its box is filled and 88% of its edge stays within 12% of the box. A box with no good mask becomes an oval, so no hold is lost.
- WebGPU when there is one, else WebAssembly.
- [ ] **Step 1: Failing tests:** overlapping boxes collapse to the best; a filled circle mask becomes an outline within 3% of its area; two blobs keep the bigger; in a real browser, the real wall photo (outside the repo, skipped when missing) gives over 200 holds, and a tap on a rail gives an outline.
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add hold detection`

### Task 12: Wall settings

**Files:** Create `src/pages/WallSettings.tsx`, `AddWall.tsx`, `HoldEditor.tsx`, `src/lib/photo.ts`, `src/lib/wallfile.ts`. Test: `src/lib/wallfile.test.ts`, `tests/e2e/owner.spec.ts`.

**Interfaces — Produces:** `readPhoto(file: File): Promise<ImageBitmap>` (applies rotation; unreadable files throw ApiError "Can't read that photo. Save it as a JPEG and try again."), `cropPhoto(bmp, box): Promise<{photo: Blob, thumb: Blob, width, height}>` (longest side 2400 and 800), `writeBackup(all): Promise<Blob>`, `readWallFile(blob): Promise<WallFile>` with `WallFile {version: 1, wall: {width, height}, photo: Blob, thumb: Blob, holds: {id, outline, source}[], climbs: {name, grade, feet, note, day, holds}[]}`

- Add a wall: photo, crop, find holds with progress, fix, publish. Fix tools: tap a missed hold to outline it, draw, reshape by redrawing, delete, undo. "Load a wall file" fills in a draft wall and its climbs, set by the owner.
- Publishing warns: "This archives the current wall and its N climbs. People can still look, not log."
- Also here: gym code, climbers with Block, QR picture download, Download backup, old walls with Delete behind typing the word delete.
- [ ] **Step 1: Failing tests:** backup then load gives the same holds and climbs; a rotated JPEG comes out upright; a text file renamed .jpg shows the message; full run: photo, crop, holds (demo detector), delete one, draw one, publish, old wall is archived; a climber who opens `/settings` is told "Only the owner can open this."
- [ ] **Steps 2 to 5:** FAIL, implement, PASS, commit `Add wall settings`

### Task 13: Going live

**Files:** Create `vite.config.ts` PWA part, `.github/workflows/deploy.yml`, `.github/workflows/keep-awake.yml`, `SETUP.md`, `LICENSE` (AGPL-3.0), `README.md`. The December wall file is made outside the repo and handed to the owner.

- Deploy runs tests, builds and publishes to Pages. Keep-awake reads one row on Mondays and Thursdays. `SETUP.md` covers GitHub, Supabase, Google sign-in, owner email and first wall, one action per step.
- [ ] **Step 1:** Build and serve; phone run passes against the built site; the shell opens with the network off.
- [ ] **Step 2:** Load the December wall file in the demo: 8 climbs, each with a start and a top, one of them with two tops.
- [ ] **Step 3: Commit** `Add deployment and setup guide`
- [ ] **Step 4:** Whole-project review, then hand over.
