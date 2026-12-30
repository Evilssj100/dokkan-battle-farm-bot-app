# Think like Capablanca

A chess trainer built around the games of José Raúl Capablanca. One 60-minute session a day:
recall (7), your chapter (20), quiet rest (10), a fight, sparring game or ending (13), a memory
exercise (5), look back (5). There is also a 20-minute day.

The front page is a book: 24 chapters in five parts. A chapter has six pages (see it, pick it, find it,
faster, mix it, the test). Eight of ten on the test opens the next chapter, and you can take the test at once if you
already know the idea. A passed chapter comes back after 1, 3 and 10 days; three clean refreshes lock it in.

Each of his games is a fight. He shows a short round of moves with the idea drawn on the board, then you
play that round. A rematch on a later day is without help. A training rating rises with right answers;
it is not an official rating and reads higher than one.

It is a static site with no build step and no server code. It is separate from the rest of this repository.

## Run it

    cd capablanca
    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` directly from disk does not work, because
browsers block modules and workers on `file://`.

## Windows program

`desktop/` wraps the site in a single `.exe` that works without internet. It uses the Edge WebView2 runtime that comes
with Windows 11 and nearly all Windows 10 PCs, and offers to install it if it is missing. It needs Go and go-winres:

    go install github.com/tc-hib/go-winres@v0.3.3
    capablanca/desktop/build.sh            # -> desktop/dist/Think like Capablanca.exe

Progress is kept in `%APPDATA%\Think like Capablanca\progress.json`, with the previous copy beside it. The program is not
code-signed, so Windows warns about an unknown publisher the first time.

## Layout

| Path | What it is |
|---|---|
| `js/app.js` | Pages, the one-hour plan, the training clock |
| `js/book.js` | The book: chapters, pages, tests, refreshes, weak spots |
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
| `data/` | Generated: games with engine scores, endings, and the book's positions |
| `desktop/` | The Windows program around the site |
| `tools/` | Source games and notes, and the scripts that generate `data/` |

## Rebuild the games

The scripts need Node and Stockfish at `/usr/games/stockfish`. Any game with an illegal move is skipped and reported.

    node tools/build.mjs                       # the 27 annotated games -> data/games.json
    node tools/endings.mjs                     # data/endings.json

The full collection (`data/more.json`) comes from https://www.pgnmentor.com/players/Capablanca.zip:

    node tools/collection.mjs Capablanca.pgn parts 4
    LIGHT=1 DEPTH=12 ENGINES=1 node tools/build.mjs parts/part0.pgn parts/out0.json   # and part1 to part3
    node tools/merge.mjs data/more.json parts/out*.json

## Rebuild the lessons

`data/book.json` holds the 1,452 positions of the book, with every legal move scored so the app can answer without waiting for
an engine. 50 come from resigned games that the engine played on, and 54 are generated pawn endings; the app labels both.
Run the numbered steps of one line at the same time to save time:

    node tools/book.mjs pick work.json                                  # positions by theme, from the games
    node tools/book.mjs finish 0 3 f0.json                              # also 1 and 2: play resigned games out
    node tools/book.mjs pawns pawns.json 1                              # generated pawn endings
    node tools/book.mjs mix work.json work2.json pawns.json f0.json f1.json f2.json
    node tools/book.mjs score work2.json 0 4 out0.json                  # also 1 to 3
    node tools/book.mjs join data/book.json out0.json out1.json out2.json out3.json

Of the 27 annotated games, 24 match that collection move for move. Three 1914 and 1918 exhibition games
(Bernstein, Villegas, Fonaroff) are not in it, so their moves are unconfirmed.

## Credits and licences

- Stockfish.js 10 (`vendor/stockfish.js`), GNU GPL v3. Source: https://github.com/niklasf/stockfish.js
- chess.js (`vendor/chess.js`), BSD 2-Clause.
- Piece drawings (`vendor/pieces.svg`) by Colin M.L. Burnett (Cburnett), CC BY-SA 3.0.
- Game collection: PGN Mentor.
- Fonts: Saira Extra Condensed and Saira Semi Condensed, SIL Open Font License. Loaded from Google Fonts on the web, and included in the Windows program.
- Wails (`desktop/`), MIT.
