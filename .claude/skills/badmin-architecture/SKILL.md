---
name: badmin-architecture
description: Architecture map of the Badmin app (Angular badminton team-competition helper with injury/replacement handling). Use this FIRST for any change, bug fix or question in this repository, so you can go straight to the right file instead of scanning the code base or the full requirements.
---

# Badmin: architecture guide

Badmin is a single-page **Angular 22** app (standalone components and signals; no NgRx, no backend).
It also ships as an Android app through **Capacitor**. Users set up a badminton team match
(two teams of players, who plays which match). Its real job is the **live match day**: when a
player gets injured, it shows who may replace them and how the remaining matches must be
rearranged.

- Requirements: `vibecoding/README.md`, organised by step ids (S1 … S8.4). **Do not read it
  all.** Grep for the step id you need, e.g. `grep -n "S8.3.2.3" -A20 vibecoding/README.md`.
- Code comments use the same step ids (e.g. `// S8.3.2.1`). Grep `src/app` for a step id
  to find its code.

## Commands

| What | Command |
|---|---|
| Unit tests (vitest, ~5 s) | `npx ng test --watch=false` |
| Type check only (fast) | `npx tsc -p tsconfig.app.json --noEmit` |
| Production build | `npx ng build` |
| Format | `npx prettier --write <files>` (printWidth 100, single quotes) |
| Dev server | `.claude/launch.json` config `badmin` (ng serve on 4200; moves to another port if busy) |

## Coding rules (from the spec; keep them)

- One component per step or sub-part. **Methods ≤ 50 lines.**
- Put step-id references in comments (`/** S8.3.2.2: ... */`).
- Responsive and mobile-first: it is mostly used on phones.
- All state lives in `localStorage`. Never add a backend or NgRx. The only HTTP call is the
  user-triggered S1.2 "Import from badman" (`services/badman-api.ts`); add no others.
- Put pure logic in `src/app/services/*.ts` as exported functions, with a `*.spec.ts` next to it.
  Components only build view models.
- **No hard-coded UI text.** Every visible text comes from a translation key (see Translations).

## Wizard flow

`MatchState.step` drives `src/app/app.html` (`@switch`). Step numbers **do not** equal the S-numbers:

| step | Spec | Component (`src/app/steps/...`) |
|---|---|---|
| 1 | S1 competition type men/women/mixed, S1.1 JSON import, S1.2 today's matches, S1.5 game leader | `competition-type-step` + `import-dialog`, `game-leader-dialog` |
| 2 / 4 | S2 / S4 home / away roster | `team-setup-step` (`side` input) + `player-form-dialog`, `player-load-dialog`, `player-list`, `team-name-input` |
| 3 / 5 | S3 / S5 home / away match setup | `match-setup-step` + `doubles-assignment`, `singles-assignment`, `mixed-doubles-assignment` |
| 6 | S6 / S6.1 overview + identical-match check | `matches-overview` |
| 7 | S6.2 corrected matches | `matches-corrected` |
| 8 | S7 proposed play order, "Start" button | `play-order-step` |
| 9 | S8 live match day | `live-match-step` + `add-injury-dialog`, `join-couple-dialog` |

Navigation is linear (Back / Complete buttons call `matchState.goToStep(n)`). There is no real routing.
Shared UI: `src/app/shared/confirm-dialog` (generic "are you sure?") and `shared/gender-icon`.

## Files you will touch most

| File | Contents |
|---|---|
| `models/player.model.ts` | `Gender`, `CompetitionType`, `StoredPlayer` (library entry), `TeamPlayer` (= StoredPlayer + `id`) |
| `models/match-state.model.ts` | the whole persisted state + the live (S8) types |
| `services/match-state.service.ts` | **the only state holder** (`MatchStateService`, signals + localStorage) |
| `services/live-replay.ts` | S8 pure reducer: `buildStartMatches`, `replayLive`, `applyAction` |
| `services/back-navigation.ts` | `previousStep`: target of the Android hardware back button (handled in `app.ts`; keep in sync with each step's Back button) |
| `services/live-match.ts` | S8 pure helpers: labels, slots, `needsRearrange`, `sidesBlockingPlay`, `unplayedEarlierMatches`, `computeReplacerOptions` |
| `services/ranking-rules.ts` | rank keys (`doubleRankingKey`, …), order validation, `fix*Order` (S3.4), `sortByRankThenName` (order of **every** player dropdown: S3 setup and S8 replacers) |
| `services/team-rules.ts` | roster size rules per competition type (S1/S2) |
| `services/match-verification.ts` | S6.1 identical doubles detection/fix, `correctedAwaySetup` |
| `services/match-rows.ts` | S6 read-only row texts |
| `services/play-order.ts` | S7 play order proposal (two courts, no player clashes) |
| `services/player-storage.service.ts` | player library in localStorage, keys `badmin-player-<id>` (migrates old `male-<name>` keys). Team players keep the library id |
| `services/competition-import.ts` | S1.1 parser: finds JSON in any text (`parseCompetitionText`) or an API answer (`parseCompetitionData`), finds encounters (objects with home/away), players and games; skips unsupported team types (youth) |
| `services/badman-api.ts` | S1.2: GraphQL requests to api.badman.app (today's encounters of one competition type, via season events -> sub-events -> draws; a team's season) and `fetchBadman`. S1 enables "Import from badman" only once a type is chosen |
| `services/import-genders.ts` | S1.1: derives genders in mixed competitions (same/different-gender relations plus weighted hints: game order, mixed position, stated gender) |
| `services/import-plan.ts` | S1.1: one encounter -> `ImportPlan` (type, rosters, setups, played slots); `MatchStateService.importMatch` applies it. Also `encounterMatchesFilter` (S1.2 search) |
| `services/empty-setup.ts` | `emptySetup()` |
| `services/match-scores.ts` | S1.3: `scoreText`: the imported set scores of a slot, only while it has the same players |
| `services/badman-refresh.service.ts` | S1.4: "Refresh from badman" (button in `app.html` on S6/S8): reloads only the encounter in `state.badman` (`encounterRequest` by id; app roster genders fill gaps via `withKnownPlayers`) and calls `MatchStateService.applyBadmanRefresh` (new scores + `play` actions appended for newly played games; existing actions kept) |
| `services/game-leaders.ts`, `services/game-leader.service.ts` | S1.5: game leaders of today (`gameLeadersOf`), the chosen leader (localStorage `badmin-game-leader`); picker `competition-type-step/game-leader-dialog`. With a leader the badman import uses `leaderDayEncountersRequest` (type optional) |
| `services/parked-matches.service.ts`, `leader-matches.service.ts`, `match-switch.service.ts` | S1.7: other badman matches parked in localStorage `badmin-match-state:<encounterId>`; today's matches of the leader (header button `app.html` + `switch-game-dialog/` when 2+); `switchTo` parks the active match, then restores + refreshes (or imports) the chosen one via `MatchStateService.replaceState` / `replaceWithImport` (no erase guard). S1 imports go through `importPlan` (parks instead of erasing). With a leader, S1 lists his/her matches (radio, first selected) and `open` opens one (refresh / restore / import, then `resumeStep` when left on S1) |
| `services/match-day.ts`, `match-day.service.ts` | S1.8: the match day of the S1 date picker (not stored; today on load and on a new day); every day-based badman request uses `MatchDayService.day()` |
| `services/text-search.ts` | `matchesAllWords`: the search boxes (case and accents ignored) |
| `i18n/en.json`, `i18n/nl.json` | **all UI texts**, one flat key→text file per language |
| `i18n/i18n.service.ts`, `i18n/translate.pipe.ts`, `i18n/message.ts` | translation service, `t` / `teamName` pipes, `Message` type |

## Data model

### Setup part (S1–S7): static

```
MatchState { step: 1..9, competitionType, homeTeam: TeamState, awayTeam: TeamState, live: LiveMatchState,
             scores: MatchScore[],
             badman: BadmanLink | null }   // S1.4: {encounterId} of a badman import, for the refresh   // S1.3: imported set scores, display only ({category, index, homeIds, awayIds, sets})
TeamState  { name, players: TeamPlayer[], playersCompleted, setup: TeamMatchSetup }
TeamMatchSetup {                      // ALWAYS has all arrays, whatever the competition type
  menDoubles: DoublePair[4]           // {player1Id, player2Id}
  menSingles: (id|null)[4]
  womenDoubles: DoublePair[4]
  womenSingles: (id|null)[4]
  mixedDoubles: MixedPair[2]          // {maleId, femaleId}
  completed }
```

- men: HD1-4 + HE1-4. women: DD1-4 + DE1-4. mixed: HD (menDoubles[0]), DD (womenDoubles[0]),
  HE1-2, DE1-2, MD1-2. `allMatchSlots(type)` and `labelFor(ref, type)` encode this. In mixed,
  the HD/DD labels have **no number**.
- `MatchCategory` = `'menDoubles'|'womenDoubles'|'menSingles'|'womenSingles'|'mixedDoubles'`.
  A slot is `MatchSlotRef {category, index}`.
- Ranking: 1 is best and 12 is worst. Each player has `singleRanking`, `doubleRanking` and
  optional `mixedRanking`. `gameKindOf(category)` returns 'single' | 'double' | 'mixed', and
  `rankingField(kind)` picks the matching field.
- Max matches per player: `maxMatchesFor(type)`. Men/women: 2 doubles and 1 single. Mixed: 1 of each kind.
- The S6.1 identical-match fix is **not written into the away setup**. It is recomputed with
  `correctedAwaySetup(home, away, type)` when needed. S7 uses it, and so does the S8 start.

### Live part (S8): event sourced

```
LiveMatchState (persisted) {
  start:   LiveMatch[]     // frozen at "Start" (S7 -> S8), includes the S6.1 correction
  rosters: {home, away}    // TeamPlayer[] frozen at start: S8 must use these, NOT homeTeam().players
  actions: LiveAction[]    // chronological user actions; undo = drop the last one
}
LiveMatch    { category, index, home: LivePosition[], away: LivePosition[], played }
LivePosition { originalId,  // planned player at start, never changes (shown struck through when replaced)
               playerId,    // who plays now (null = nobody / forfeit)
               injuredId }  // set while an injury gap is open; then playerId = chosen replacer or null
LiveAction = play | injury | replace{side,category,index,position,replacerId} | rearrange{side,category}
           | joinCouple{side,category,keepIndex,mergeIndex}
LiveSnapshot (derived, never stored) { matches, injuries, playedOrder, joinedCategories }
```

- `matchState.liveSnapshot()` is `replayLive(start, actions, rosters)`, a computed signal. **All
  S8 UI is derived from it.**
- Positions: singles have 1 position. Doubles have 2. Mixed has 2: index 0 is the man and index 1 the woman.
- Reducer rules (`live-replay.ts`):
  - **Played matches are frozen**: `updateSide` skips them.
  - **injury**: the player leaves every unplayed position (`playerId=null`, `injuredId=player`).
  - **replace**: only applies to a position with `injuredId`.
  - **rearrange**: re-sorts the unplayed matches of one category and side by rank. Order is
    complete groups, then incomplete couples, then empty slots. It clears `injuredId`.
  - **joinCouple**: the survivors of two incomplete couples go to the lower index; the other
    match is emptied. It also flags `joinedCategories`, so "Arrange doubles" is shown.
  - Actions that no longer apply are ignored. Never throw.
- `applyAction` must stay **pure and deterministic**: no `Date`, no `crypto.randomUUID()`, no
  reads from the service. Generate any ids in the service *before* pushing the action.
- `setReplacement` overwrites the last action if it was a replace of the same position, so
  changing a dropdown does not stack undo steps.
- Rearrange warnings come from `needsRearrange(snapshot, side, category)` in `live-match.ts`:
  - all categories: an open gap (`isOpenGap`: injured, no replacer) in a match that still has a
    more complete unplayed match below it (`hasGapToMoveDown`). The rearrange moves the incomplete
    match down (as if ranked 37) and clears `injuredId`, which makes the "no replacer" final. A
    gap that is already in the last unplayed match needs no rearrange (its dropdown stays);
  - singles: an injured position with a chosen replacer;
  - doubles: a couple fully replaced (two replacers), or a join happened;
  - mixed: a couple fully replaced (two replacers).
  - One replaced member of a couple never needs a rearrange.

  Only `rearrangeableCategories(type)` can get a warning; the single-slot HD and DD of a mixed
  competition never do. The warning is shown just above the **first remaining match of its
  category** (`buildRemainingRows` in `live-match-step.ts`). While a warning is open,
  `sidesBlockingPlay` blocks playing any match of that category. Pressing ▶ then opens a popup
  (`playBlocked`) with Cancel and "Rearrange now". "Rearrange now" rearranges that category for each
  blocking side, but does not play the match.
- Usual play order: doubles, then singles, then (mixed) mixed doubles. `playPhaseOf` and
  `unplayedEarlierMatches` in `live-match.ts` detect a match played out of that order. This is only
  a **warning**: `play()` in `live-match-step.ts` shows a confirm popup ("Play anyway"). The
  rearrange block is checked first and is a hard block.
- Replacer dropdown: `computeReplacerOptions` in `live-match.ts`. A candidate must have the same
  gender, an equal or worse rank, must not be injured, must not be the partner in that match,
  and must be under the max match count. The selected replacer is always kept in the list.
  Results are sorted by rank, then by name ignoring case.

### Setup changes while a match is in play

- `matchInPlay` = `live.actions.length > 0`. Setup steps (1–7) then show a banner
  (`app.html`), and the user may still look around.
- Every mutator that changes setup data goes through `changeTeam` / `changeSetup` /
  `guardSetupChange` in the service:
  - With a match in play, the change is queued and `app.html` shows the "Erase the match play?" dialog.
  - `confirmSetupChange()` erases `live` and then applies the queued changes.
  - `cancelSetupChange()` drops the queued changes and bumps `setupRevision`, which re-creates
    the step component so its controls show the stored values again.
- **New setup mutators must use `changeTeam` / `changeSetup`.** Exceptions on purpose: the team
  name and the `playersCompleted` / `completed` flags.
- `startMatch()` rebuilds `start` and `rosters` only when there are no actions yet. Otherwise it
  just continues the match.

### Translations (English default, Dutch)

- Texts live in `src/app/i18n/en.json` (reference) and `nl.json`. They are flat keys grouped by
  prefix: `common.*`, `side.*`, `kind.*`, `gender.*`, `app.*`, `s1.*`, `team.*`, `form.*`,
  `load.*`, `setup.*`, `rules.*`, `verify.*`, `overview.*`, `corrected.*`, `order.*`,
  `live.*`, `injury.*`, `join.*`. Placeholders look like `{name}`.
- Templates: `{{ 'live.title' | t }}`, `{{ 'rules.gap' | t: { slot: 2 } }}`, `{{ message | t }}`.
  Import `TranslatePipe` (and `TeamNamePipe` where team names are shown) in the component.
  The pipes are impure, so a language switch re-renders everything.
- **Services never return finished sentences.** They return `Message` objects,
  `msg(key, params)` from `i18n/message.ts`. A parameter can itself be a `Message`
  (e.g. `side: msg('side.home')`); `I18nService` translates it recursively.
- **Adding a text:** add the key to **both** JSON files with the same placeholders. Then:
  - `TranslationKey = keyof en.json`, so a missing `nl` key fails compilation.
  - `strictTemplates` is on, so a mistyped key in a template fails `ng build`.
  - `i18n.service.spec.ts` checks that `en` and `nl` have the same keys and placeholders.
- **The state never depends on the language.** The chosen language is stored apart from
  the match state, under localStorage key `badmin-language`. `resetAll()` does not touch it.
  An empty team name means "default name": `teamName` shows "Home team" or "Thuisploeg".
- Match labels (HD1, HE2, DD, MD1…) are codes and are never translated.
- The language switch is a select in the header (`app.html`), visible on every page.

### Persistence

- Everything is stored under localStorage key `badmin-match-state`, written by an `effect` in the
  service. That effect also `console.log`s the whole state.
- **If you change the persisted shape, update `migrate()`** in `match-state.service.ts`.
  `migrate()` currently does two things:
  - If `live` has no `start`/`actions` arrays (the old snapshot model), it restarts live play.
  - If `live` has them but no `rosters`, it freezes the current team rosters into `live`.
  - Old English default team names ("Home team" / "Away team") become empty names.
- `resetAll()` returns to the default state. Changing the competition type also clears the
  teams and `live`.

## Recipes for common changes

- **Change a text** (any screen): edit `src/app/i18n/en.json` **and** `nl.json`. To find the
  key, grep the JSON for the current text. To find where it is used, grep `src/app` for the key.
- **S8 log lines, warnings, injury text** (which message is built, with which parameters): `live-match-step.ts`
  (`describeAction`, `describeInjury`, `buildRearrangeWarnings`, `buildRemainingRows`, `play`, `playerText`) and
  `live-match-step.html`.
- **Replacer eligibility**: `computeReplacerOptions` in `live-match.ts`. **Dropdown order**
  (setup and replacers): `sortByRankThenName` in `ranking-rules.ts`. Replacer tests are in
  `describe('computeReplacerOptions'…)` in `live-match.spec.ts`.
- **When a rearrange is required**: `needsRearrange` / `hasGapToMoveDown` / `isCoupleFullyChanged` in `live-match.ts`.
- **What a rearrange or join does**: `applyRearrange` / `applyJoinCouple` in `live-replay.ts`.
- **New live action type**, in this order:
  1. Add it to the `LiveAction` union in the model.
  2. Add a `case` in `applyAction` (keep it pure).
  3. Add a service method that calls `pushAction`.
  4. Add a `case` in `describeAction` in `live-match-step.ts`; TypeScript forces exhaustiveness.
  5. Add a replay test in `live-match.spec.ts`.
- **Setup validation (S3)**: `ranking-rules.ts`, plus `validityChange` / `fixableChange` in the
  `*-assignment` components.
- **Roster rules (S1/S2)**: `team-rules.ts`.
- **S6 identical matches**: `match-verification.ts`. **Play order**: `play-order.ts`.
- **New setup field**: add it to the model and `emptySetup()` / `emptyTeam()`. Add a guarded
  mutator (`changeSetup`). Consider `migrate()`.

## Testing tips

- Service-level tests: `match-state.service.spec.ts` uses `setUpMenMatch(service)`. It builds 4
  home and 4 away men, assigns HD1, HD2, HE1 and HE2, and calls `startMatch()`.
- Pure replay tests: `live-match.spec.ts` uses `exampleStart()` (the S8.3.2.3 example: Sylvio 9,
  Koen 10, Joost 10, Ivan 12, plus Didier 11, Piet 11) together with `replayLive(start, actions, ROSTERS)`.
- Manual testing in the browser: write a state to `localStorage['badmin-match-state']` with
  `step: 9` and `live: {}`, then reload. `migrate()` builds the live start from the setups. To
  start with recorded actions, set `live.actions` in storage afterwards and reload again.

## Known open points (check with the user before changing behaviour)

- The S8 header's proposed play order is still computed from the static setup, not from the
  remaining live matches.
- Only the live phase has undo. Setup steps S1–S5 have none, although the spec says "most
  actions in the setup should be undoable".
- `TeamMatchSetup` uses three different slot shapes (DoublePair, MixedPair, id), which causes
  three-way branches in many places. A refactor to one shape has been suggested.
