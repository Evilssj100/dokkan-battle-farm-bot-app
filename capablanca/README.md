# Think like Capablanca

A chess trainer built around the games of José Raúl Capablanca. One 60-minute session a day:
recall (7), guess his moves (20), quiet rest (10), an ending or a practice game (10), a memory
exercise (8), look back (5). There is also a 20-minute day.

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
| `js/play.js` | His games, endings, practice games |
| `js/memory.js` | Snapshot, blindfold, by heart, word route, flash cards |
| `js/pages.js` | Habits, progress, and the research behind the design |
| `js/lens.js` | Rules that name the idea behind a move |
| `js/store.js` | Saved progress |
| `data/` | Generated: games with engine scores, and endings |
| `tools/` | Source games and notes, and the scripts that generate `data/` |

## Add games

The scripts need Node and Stockfish at `/usr/games/stockfish`.

    node tools/build.mjs tools/games.pgn data/games.json
    node tools/endings.mjs

`build.mjs` rejects any game with an illegal move and scores every position.
The 27 games in `tools/games.pgn` were typed in from memory, then checked for legality and against
the engine. They have not been compared with a published collection.

## Credits and licences

- Stockfish.js 10 (`vendor/stockfish.js`), GNU GPL v3. Source: https://github.com/niklasf/stockfish.js
- chess.js (`vendor/chess.js`), BSD 2-Clause.
- Piece drawings (`vendor/pieces.svg`) by Colin M.L. Burnett (Cburnett), CC BY-SA 3.0.
- Fonts: Jost and Figtree, loaded from Google Fonts, SIL Open Font License.
