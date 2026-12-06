# Introduction

Create a single page angular app.ts / app.html (to simulate the scoreline of a badminton competition match) using:

- angular (basic hello world already installed)
- basic html and css
- local storage

Do not use:

- ngrx (all cross session state must be kept in the local storage)
- any backend or any backend calls

Make sure to:

- create seperate components for almost each step, do not create one major file
- limit method lengths to 50 lines of coding
- make sure that the site is responsive, it will be mostly used on smartphones of any size.
- make comment references in the coding to the step which is being implemented, e.g. S2.2.1

Basically, the idea is to have the following steps in order.

# Steps must be done in the following order:

Each step Si should be done before step S(i+1).
Substeps are possible for each step. Most actions in the setup should be undoable.

S1 select the type of competition match (men, woman or mixed)

- This is a simple radio button choice 'men', 'woman', 'mixed'.
- Used icons to reflect 'male', 'female' or both icons for 'mixed'.
- It indicates the type of of competition to play. A men's competition team requires minimum 3 men and maximum 8 man. A women's competition requires minimum 2 women and maximum 8 women.
  A mixed team should contain at least 3 persons and maximum 8 persons, with minimum 1 and maximum 4 of each gender. Ideally a team must have 4 persons, otherwise not all matches will be able to be played, but you can still win a match with 3 persons.
- A (wo)men's competition match will contain 8 matches (4 double games and 4 single games).
- A mixed competition match will also contain 8 matches (1 men double, 1 women double, 2 single men, 2 single women, 2 mixed double games).
- For men competition, the matches are labelled HD1, HD2, HD3, HD4, (4 men doubles) HE1, HE2, HE3, HE4 (4 men singles)
- For women competition, the matches are labelled DD1, DD2, DD3, DD4, (4 women doubles) DE1, DE2, DE3, DE4 (4 women singles)
- For mixed competition, the matches are labelled HD (double men), DD (double women), HE1, HE2, (2 singles men) DE1, DE2, (2 singles women), MD1, MD2 (2 mixed doubles)
- show a button 'reset all' to reset the entire page, make sure to ask for confirmation by end user with a popup, as this will erase the complete match setup.

S1.1 import a competition match from JSON

- S1 shows, below the competition types, an 'import from JSON' button. Its popup accepts pasted text (or a file) holding competition JSON, e.g. the GraphQL response of the competition website ('encounterCompetitions.rows').
- The parser is flexible: text around the JSON is ignored, any object with a 'home' and an 'away' team counts as a team match (encounter), and all irrelevant fields are ignored.
- All team matches found are listed (date, teams, division, played score or 'not played yet'); the user selects exactly one to import.
- Competition type: from the team type / event type (M = men, F = women, MX = mixed). Game order per type: men HD1-4 then HE1-4; women DD1-4 then DE1-4; mixed HD, DD, HE1, DE1, HE2, DE2, MD1, MD2. Player names and rankings come from the games; the most recent encounter gives the rankings. In a mixed competition the genders are derived: players of a single or a men's/women's double share one gender, mixed partners differ, and the standard mixed game order (HD, DD, HE1, DE1, HE2, DE2, MD1, MD2) tells which group is male or female. The player number in a mixed double (usually 1 = man) only counts as a weak hint, since submitted line-ups sometimes list the woman first.
- A game counts as played once it has a winner code (also unusual ones such as 12) or a set score.
- When only one team submitted its line-up, that team's roster and match setup are filled in; the other team is set up as for a match without line-ups.
- With known line-ups (games with players), the rosters are the players who played, and both match setups are filled in (games in order: HD1..HD4, HE1..HE4, etc.). Games already played are marked as played in S8, and the app opens S8; with line-ups but nothing played, it opens S6.
- Without line-ups (not played yet), a roster holds the team's base players plus everybody who played for that team in another encounter of the JSON; the app opens S2. Players without a known name or ranking are left out.
- Imported players are saved to the player library under their player id, overwriting what was stored, so a reimport updates a stored player (name and rankings as in the imported encounter).
- Team matches of youth or other competitions the app cannot set up (team type other than M / F / MX, e.g. NATIONAL, or more than 8 games) are not listed; the list says how many were left out.
- Some mixed team matches label all 8 games as mixed: the game kinds are then taken from the standard mixed order (a game with one player per team is a single).
- Team players listed with a name, gender and ranking (badman.app) are used as they are: their ranking is the current one.

S1.2 import today's match from badman.app

- S1 shows an 'import from badman' button next to 'import from JSON'. It can only be clicked once a competition type (or a game leader, see S1.5) is chosen (a hint says so), which keeps the download small. Its popup loads right away all team matches of today (local calendar day) of that type, over all competitions, from the public GraphQL API of https://badman.app (POST to https://api.badman.app/graphql, no login). The type cannot be filtered on the matches themselves, so the query goes through the competitions of the current season (a season starts in July and is named after that year), their sub-events of the event type (M / F / MX) and their draws, down to the matches of today. This is the only network use of the app, and only on the user's request.
- The matches found are listed as in S1.1, with competition and division. Each match also shows its game leader when badman.app has one. From 8 matches on, a search box filters the list on team, club, division, competition or game leader (every word must match; case and accents ignored). The last search text is remembered (local storage 'badmin-import-filter').
- When a match is selected, all matches of both teams in their season are loaded too, so the rosters also hold the players who played for the teams before (reserves). Importing waits for this; if it fails, only today's data is used.
- When badman.app cannot be reached, an error asks to check the internet connection, with a 'try again' button.

S1.3 show the set scores of imported games

- The app does not keep scores itself. When an imported match (badman or JSON) has set scores, they are shown in S6 and S8 in a small, grey font under the players of that match, home score first (e.g. '21-15 18-21 21-19').
- A score is only shown while the match still has exactly the players who played it (a changed setup, replacement or rearrangement hides it).
- S8 always shows the scores; there is no option to hide them. S6 never shows scores.
- The scores are kept with the match state; choosing another competition type, a new import or 'reset all' drops them.

S1.4 refresh from badman.app

- For a match imported from badman.app (S1.2), S6 and S8 show a button 'refresh from badman' on top, next to 'hide scores'. The id of the imported encounter is kept in the match state for this.
- A refresh loads only that one encounter again (by its id, about 2 KB). The players' genders, names and rankings the app already has fill what the data lacks (in a mixed competition the genders cannot be derived from one encounter alone). Its scores replace the shown scores, and every game badman shows as played that is not played in the app yet is marked as played (in game order), after all actions already recorded. Injuries, replacements, rearrangements and matches played in the app are kept; nothing is unmarked. These new 'played' actions can be undone like any other.
- When the live match had not started yet (S6), a refresh with played games starts it (S8), without the S6.1 correction, as on import.
- Next to the button a short line tells how many matches were newly played, or that the match was not found or badman.app could not be reached.

S1.5 game leader (wedstrijdleider)

- badman.app knows the game leader of most team matches ('gameLeader' / 'gameLeaderId' of an encounter); a leader usually leads a few home matches of the club on a day, of any competition type.
- S1 shows 'Game leader: <name>' with a 'choose' / 'change' button, and 'clear' when one is chosen. 'Choose' opens a popup that loads the game leaders of today's matches from badman.app (a light query with only team names, about 10 KB), each with the matches he/she leads today, sorted by name, with a search box (name, team or club). Clicking a leader chooses him/her.
- The chosen leader is remembered apart from the match state (local storage 'badmin-game-leader'), so it stays for the next match day; 'reset all' keeps it.
- With a game leader chosen, S1 loads all of today's matches of that leader right away (filter 'gameLeaderId', about 1 KB), whatever competition type is chosen (the type is not used then), and lists them with radio buttons; the first match is selected. 'Open selected match' (instead of 'import from badman') opens it: the active match is refreshed from badman.app, a match opened before comes back as it was (S1.7) and a new one is imported. A match left on S1 continues at its live play (S8), else its overview (S6), else its rosters (S2). Each match shows whether it is the current one, opened before or not opened yet; when the current match was not imported from badman.app, a warning says that opening another one replaces it.
- Without a leader, 'import from badman' needs the type as in S1.2.

S1.7 switch between the matches of a game leader

- A game leader often follows 2 or 3 matches at a time. When a game leader is chosen (S1.5), the app loads his/her matches of today from badman.app when it starts (only ids, dates and teams, about 1 KB). With 2 or more, the black header shows a 'switch game' button.
- The button opens a popup with those matches: the current one is marked, the others say 'opened before' or 'not opened yet'. Choosing one switches to it.
- Every match imported from badman.app is kept by its encounter id: the active match in the normal match state, the others parked in local storage ('badmin-match-state:<encounter id>'), with everything recorded (step, setups, injuries, replacements, played matches, scores).
- Switching parks the active match and brings the chosen one back as it was, then refreshes it from badman.app (S1.4: new scores and played matches; injuries and other actions stay). A match not opened before is imported (as in S1.2, with the season of both teams). When badman.app cannot be reached, the active match stays.
- Importing another badman match from the S1 popup also parks the active badman match instead of erasing it. A match not imported from badman.app cannot be parked: the popup warns that switching replaces it.
- Parked matches of other days are dropped once today's matches of the leader are known.

S1.8 match day

- S1 shows a date picker 'match day'. It is not stored: it is set to today whenever the app is loaded, and goes back to today when the app is shown again on a later day (a phone often keeps the app running in the background).
- Everything loaded per day from badman.app uses that day: 'import from badman' (S1.2), the game leaders to choose from (S1.5), the matches of the chosen game leader on S1 and behind 'switch game' (S1.5 / S1.7). The texts name the day (e.g. 'Matches of 28/11/2026 on badman.app').
- Parked matches of other days are only dropped when the match day is today.

S2 create home team

S2.1 provide a 'team name' in an input text box, max length 64
S2.1.1 By default, the name 'home team' should be prefilled

S2.2 show a 'new male player' button (only shown for 'men' and 'mixed' games)
S2.2.1 After clicking the 'add male player', a popup shows up which allows to enter a

- 'player name' (max length 32)
- 'single ranking'
- 'double ranking'
- only in case for the 'mixed' game type (see S1), a 'mixed ranking'.
  Each ranking is an integer number in the range [1,12], where 1 is the highest ranking (best player) and 12 is the lowest possible ranking. The 'mixed ranking' is irrelevant in a men or women only game, hence not asked for in that case.
  After providing the required name and rankings, a 'Save' button is clickable in the popup, and this saves the 'player' to local storage with local storage name 'badmin-player-<id>' (a unique player id: a generated one, or the federation id for imported players, see S1.1), which keeps a simple json structure of the player id, name, gender and the 3 rankings (of which mixed ranking may still be blank in the storage). Override any player already stored in local storage, but first ask the user to confirm to overwrite it.
  Players of a 'male game', could later be reused in a mixed game, but the mixed ranking will have to be asked.

S2.3 show 'load male player' button (only shown for 'men' and 'mixed' games)
S2.3.1 This brings up all stored male players of local storage (anything stored with prefix 'male-') and presents them as a multiselectable list with checkboxes, and the label should be the something like
'Arnold 7/8' which indicates player Arnold with singles ranking 7 and doubles ranking 8. In case of a mixed game, also present the final mixed ranking, so e.g. Arnold 7/8/7.
After selecting a checkbox, check if all available rankings are available for that player according to the game type, if not, provide 3 dropdowns where all are mandatory. Finally, an 'add' button is clickable which adds all selected players to the game (giving an error if a player is chosen which does not specify all rankings).

S2.4 show a 'new female player' button (only shown for 'woman' and 'mixed' games)
S2.4.1 The same considerations apply here as mentioned in S2.2.1

S2.5 show 'load female player' button (only shown for 'men' and 'mixed' games)
S2.5.1 Same applies here as in S2.3.1 but now for female players.

S2.6 Underneath all the buttons to add the players, represent the current list of male and/or female players (seperate lists for each gender), where each player can be removed via a garbage bin icon (this should not delete from local storage, just remove from the current list of players for this game).
Also, it allows to edit any player (this allows edit of name and ranking, not of gender, the edit of name should lead to a new local storage item)

S2.7 Show button 'Complete players list' to complete the choice of players for the home team.
It should contain at least 3 players before the player list can be completed.

S3 create home team match setup

S3.1 men competition

S3.1.1 Double games
For the 4 games HD1, HD2, HD3, HD4, each team requires 2 male players, which should be selected with a dropdown box.
The available male players are the ones which were added in S2.
The following rules apply:

- the 2 chosen players must be different (obviously)
- each player can play in at most 2 double matches
- identical teams are allowed.
  The ranking of the couples must be from best to worst players.
  Only the double ranking applies here, not the single or mixed ranking.
  Say that we have the following teams:
- Jan (7), Joost (9)
- Jurgen (8), Ed (8)
- Jurgen (8), Patrick (8)
- Ed (8), Joost (9)
  Then:
- Team Jan-Joost must be put as HD1, as 7+9 = 16 is the lowest sum, and 7 is the best player.
- Teams Jurgen-Ed and Jurgen-Patrick can be either of HD2 and HD3, as they are equal in ranking (16 sum, highest rank 8)
- Team Ed-Joost (8+9 = 17) is the worst team, so must be in HD4.

S3.1.2 Single games

For the 4 single men games HE1, HE2, HE3, HE4, each team requires 1 male players, which should be selected with a dropdown box.
The available male players are the ones which were added in S2.
The following rules apply:

- each player can play in at most 1 single match
  The ranking of the couples must be from best to worst players.
  Only the singles ranking applies here, not the doubles or mixed ranking.
  Say that we have the following teams:
- Jan (7)
- Jurgen (8)
- Ed (8)
- Joost (9)
  Then:
- Jan must be put as HD1, as 7 is the best player.
- Jurgen or Ed can be either of HD2 and HD3, as they are equal in ranking (8 each)
- Joost has the worst ranking (9), so must be in HD4.
  Of course, when there are more than 5 players available, only 4 will play a single game.
  In case only 3 players form the team, the fourth match will not be played (forfait game), so no choice is mandatory for HE4 nor for HD4 in case only 3 players are available. You can still play 6 matches with just 3 players (3 double and 3 singles), so you can still win the competition overall with 6-2.

S3.2 woman competition
Identical as S3.1 and its subsections, but now for female competition.

S3.3 mixed competition

S3.3.1 Double games

Here we have one double men game and one double female game, so you have to select 2 males and 2 females from the available players.
It could be that one double game can't be played in case there are not 2 males (or not 2 females).
There is only one game per gender, so no ranking rules apply.

S3.3.2 Single games

Here we have 2 single men, and 2 single women games. Same rules apply here for the order of players.

S3.3.3 Mixed game

Here we have 2 mixed games, so each team has one male and one female.
The order of the 2 games is based on the sum to the mixed ranks, where the best player must be placed first in case of a tie.
Each player can play maximum one mix game.

S3.4 Complete team setup

- In case there is an error message shown about the order of team setup (can be for the doubles games, for the single games, or for the 2 mixed games), provide one button 'Fix order' which rearranges the order of the team setup. If there are other errors such as one player playing too many matches, don't provide this 'Fix order' yet. In case only two matches of 4 doubles are entered, do provide already the fix order button which will only rearrange the filled matches.
- Add a button to complete the setup of the home team, this moves the application to step 4.

S4 create away team
Exactly the same can be done here as for the home team of S2. So repeat all steps here for the away team.

S5 create away team match setup
Exactly the same can be done here as for the away team of S3. So repeat all steps here for the away team.

S6 Create matches:
Now that all setups of each team are completed, we will create the matches visually (show in read only mode)

- HD1 playerHomeTeam1 (8) - playerHomeTeam2 (9) VS playerAwayTeam1 (9) - playerAwayTeam2 (10)
- HD2
- HD3
- HD4
- HE1
- HE2
- HE3
- HE4

S6.1 Verify match setup

There is one thing that can go wrong with a match setup, and that is when two identical matches arise in a double games.
So that means exactly the same home team against exactly the same away team two times.
In case this happens, then show an error message stating which matches are the same, and add a button 'Fix identical matches' which will fix the matches.

The fixing logic goes as follows (it only applies to doubles games, as single games and mixed games can't have a clash), note that the fixing logic ignores the ranking, as this can usually not be guaranteed to be possible.
Locate the first match which is identical to a previous match:

- if this is HD2 match, then try to switch the away team of HD2 and HD3 to fix the issue. If that doesn't help, then try switch of HD2 and HD4, and finally try switch of HD2 and HD1.
- if this is HD3 match, then try to switch the away team of HD3 and HD4 to fix the issue. If that doesn't help, then try switch of HD3 and HD2, and finally try switch of HD3 and HD1.
- if this is HD4 match, then try to switch HD4 with HD3, if that doesn't help, try HD4 with HD2, and finally try HD4 with HD1
- if for some reason none of the above fixes the issue (maybe not possible), then try any permutation of the away team which fixes the issue, hereby also ignoring the ranking.
- so after swapping the away teams, you should not check the rankings anymore, just check if we don't have 2 identical matches anymore.

The 'fix identical matches ' should fix the order, and write out an explanation to what happened on the next screen S6.2 (switched HD2 and HD3 of away team to avoid identical matches), and bring the app to S6.2 screen.
In lack of duplicate matches conflicts, show immediately a button 'start match' instead on this screen, which will bring us directly to S7, so skips S6.2 'Corrected match' screen.

S6.2 Corrected match

This shows the corrected match, and show a button 'start match'.
Also a back button should bring us back to the previous screen with the original match.

S7. Started match

When entering this screen, immediately show a proposed play order, e.g.
(1) HD1 - HD3 - HD2 - HD4

Usually there are two courts available, so 2 matches can be played in parallel, but of course one player can not partipicate in two matches at the same time.
Hence it could be that a player of the home team plays in HD1 and HD2, and another home team player plays in HD3 and HD4. Hence HD1 and HD2 can not be played in parallel, but we could play HD1 together with HD3, and then HD2 and HD4.
Always try first to match HD1 with HD2, then with HD3 if not possible, then HD1 with HD4. If none of the games can be played together with HD1, then try to match HD2 with any other match to be played together (first try HD3, then HD4).
It is possible that no two games can be played together, then the order remains absolute HD1 - HD2 - HD3 - HD4.
For the single games there are no clashes possible, but it could be allowed to play the games out of order to give some players more rest from the doubles games.

S8. Play the entire competition

Basically there are four events which can move the competition further.

S8.1 Play a match

Next to each match, show a 'play' icon which plays the match. Clicking the play icon, moves the match to the top of the list of matches (but keep the original indication HD2), and colour the entire match in light green to indicate it was played, use the same green for the play icon.

S8.2 Undo play match

You can only undo the last played match, bringing it back to the unplayed state in the correct position.

S8.3 Add injury of player

Note that this can even be the first action before any match is played, as a player might get injured during warmup.

S8.3.1 Bring up a popup with two choices:

- radio choice home team or away team (auto select home team)
- after selecting home team or away team, enable the second dropdown which is populated with players from that team which are not yet injured

S8.3.2 Consequences of injury added

S8.3.2.1 Add the injury as an undoable action

After clicking OK in the injury player selection popup of S8.3.1, add a list entry between the already played green matches and the rest of the remaining matches which states
'Injury home team male Koen (8/7)' with a button next to it to 'UNDO' the injury (see S8.4 action), this undo button is only shown if this event was the last event.
Colour the injured player as 'light red' and striked through in the remaining unplayed matches. We now need to try to choose a replacer for the injured player. Provide a dropdown next to the striked through player, which is populated by players which could replace him or her following these rules:

- standard dropdown selected choice is 'no replacer' option
- replacer must be part of the original home/away team (it is not mandatory that he/she already was listed in any match)
- replacer must be of correct gender
- the replacer should have an equal or worse ranking for that particular type of game, so an injured player with a doubles ranking of 10, can be replaced by a player of double ranking 10, 11 or 12
- the replacer must not play more matches than allowed (same as original rules: each player can play max 2 double/1 single game for men/women; and max 1 double, 1 mixed and 1 one single for a mixed competition)
- it is possible that the only option in the dropdown will be the 'no replacer'

S8.3.2.2 Choosing a replacer for a doubles/mixed match

After choosing a replacer for a double match:

- if only one player is injured of one team, then there is no need to rearrange the setup of the remaining double or mixed games, so the rank of the couple (sum of two ranks) is ignored
- once the replacer is shown, the match gets a 'play' button again, allowing the match to be played.
- if multiple players are injured of one team (action S8.3.2 has been repeated after each other, maybe two people bumped into each other and injured each other in a double match), it could leave two incomplete couples with just one player left, and no replacer can be found for either of the matches, but it could be possible to join the two left players of two incomplete couple together, to form a new couple.
  In case this situation arises, add a button 'join couple' next to both incomplete couples, which brings up a popup which allows to select a player of another incomplete couple. The couple will be formed for the highest of the two matches (so if HD2 and HD4 are joined, both players to to HD2, leaving HD4 without any players, that match will be forfaited and won by the team with players for HD4).
- if no replacer is chosen for an injured player of a double/mixed match (and the couple is not joined), the couple is incomplete. The remaining unplayed matches of that category must then be rearranged: the incomplete couple moves down to the highest unplayed match (e.g. DD4 when DD4 is not played yet), and the complete couples below it move up. Technically: give the incomplete couple a ranking of 37, worse than any complete couple, and apply the normal resorting. Show the same error and 'arrange doubles' button as for a fully replaced couple. When the incomplete couple is already in the last unplayed match, no rearrange is needed.
- if multiple players are injured of one team, it could leave en entire double team without any players at all. In this case, a dropdown should be presented for both empty spots, and the rules of the ranking apply for each player. However, in this case (complete couple replaced), the order of the remaining not played matches must be rearranged by the rank (sum of ranks, normal rules like in setup of teams). So as soon as both dropdowns are selected with a replace, an error message should be shown that we need to arrange all the remaining double matches. This action should also be undoable.

S8.3.2.3 Choosing a replacer for a single players match

After choosing a replacer for a single player match, the remaining unplayed single player matches must be rearranged after choosing a replacer, such that the ranking order of
HE1 - HE2 - HE3 - HE4 is still ok. So this is different from the rules for the double/mixed games: only in case complete couples must be replaced, then we need to rearrange all remaining matches.
Example: suppose the single men setup of HE1: Sylvio(9), HE2: Koen(10), HE3: Joost(10), HE4: Ivan (12).
Say that Koen was injured in one of the already played double games, and we still have Didier(11) available which could substitute Koen.
Then after the substitution we have HE1: Sylvio(9), HE2: Didier(11), HE3: Joost(10), HE4: Ivan (12); which is not ok because Joost is better than Didier, so it should be rearranged as:
HE1: Sylvio(9), HE2: Joost(10), HE3: Didier(11), HE4: Ivan (12)
When this happens, after choosing the replacer, show an error explaining this situation, and show a button 'rearrange singles'.
Also when no replacer can be found for a single player match, the remaining unplayed single matches must be rearranged. Example: the player of HE2 is injured and no replacer is chosen: the player of HE3 moves to HE2, the player of HE4 moves to HE3, and HE4 gets a fixed 'no replacer' (the dropdown disappears; it is played as forfaited). Show the same error and 'rearrange singles' button. When the gap is already in the last unplayed single match, no rearrange is needed.

Blocking: as long as such a rearrange (with or without replacer) has not been done, none of the remaining matches of that category can be played: pressing play shows a popup explaining that the matches must first be rearranged, with the buttons 'Cancel' and 'Rearrange now'.
A game with no replace can also be 'played', but that will mean it is forfaited, that's not important for this application, we don't keep track of
who wins in this application, so an incomplete game can just be marked as played just like any normal game.

S8.4 Remove injury of player

This can only be done when the last action taken was the injury of this player
