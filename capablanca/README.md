# Think like Capablanca

A chess trainer built around the games of José Raúl Capablanca. One 60-minute session a day:
recall (7), a fight (20), quiet rest (10), an ending or a sparring game (10), a memory
exercise (8), look back (5). There is also a 20-minute day.

Each of his games is a fight. He shows a short round of moves with the idea drawn on the board, then you
play that round. A rematch on a later day is without help. A training rating rises with right answers;
it is not an official rating and reads higher than one.

It is a static site with no build step and no server code. It is separate from the rest of this repository.

## Run it

    cd capablanca
    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` directly from disk does not work, because
browsers block modules and workers on `file://`.

## Layout

| Path | What it is |
|---|---|
| `js/app.js` | Pages, the one-hour plan, the training clock |
| `js/core.js` | The "what did he play?" question and its feedback |
| `js/play.js` | Fights (his games), endings, sparring |
| `js/teach.js` | Rounds he shows you, ideas drawn on the board, "tap it" follow-ups |
| `js/fight.js` | Health, damage, ranks, and the timed Rush mode |
| `js/elo.js` | The training rating and its titles |
| `js/memory.js` | Snapshot, blindfold, by heart, word route, flash cards |
| `js/pages.js` | Habits, progress, and the research behind the design |
| `js/lens.js` | Rules that name the idea behind a move |
| `js/fx.js` | Impact effects, sounds, the combo counter, and sending a wrong move back |
| `js/store.js` | Saved progress |
| `data/` | Generated: games with engine scores, and endings |
| `tools/` | Source games and notes, and the scripts that generate `data/` |

## Rebuild the games

The scripts need Node and Stockfish at `/usr/games/stockfish`. Any game with an illegal move is skipped and reported.

    node tools/build.mjs                       # the 27 annotated games -> data/games.json
    node tools/endings.mjs                     # data/endings.json

The full collection (`data/more.json`) comes from https://www.pgnmentor.com/players/Capablanca.zip:

    node tools/collection.mjs Capablanca.pgn parts 4
    LIGHT=1 DEPTH=12 ENGINES=1 node tools/build.mjs parts/part0.pgn parts/out0.json   # and part1 to part3
    node tools/merge.mjs data/more.json parts/out*.json

Of the 27 annotated games, 24 match that collection move for move. Three 1914 and 1918 exhibition games
(Bernstein, Villegas, Fonaroff) are not in it, so their moves are unconfirmed.

## Credits and licences

- Stockfish.js 10 (`vendor/stockfish.js`), GNU GPL v3. Source: https://github.com/niklasf/stockfish.js
- chess.js (`vendor/chess.js`), BSD 2-Clause.
- Piece drawings (`vendor/pieces.svg`) by Colin M.L. Burnett (Cburnett), CC BY-SA 3.0.
- Game collection: PGN Mentor.
- Fonts: Saira Extra Condensed and Saira Semi Condensed, loaded from Google Fonts, SIL Open Font License.
