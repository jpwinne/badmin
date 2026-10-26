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
  After providing the required name and rankings, a 'Save' button is clickable in the popup, and this saves the 'player' to local storage with local storage name 'male-playerName', which keeps a simple json structure of the player name, gender and the 3 rankings (of which mixed ranking may still be blank in the storage). Override any player already stored in local storage, but first ask the user to confirm to overwrite it.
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
