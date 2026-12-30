// Checks every practice ending with a strong engine and writes data/endings.json.
import fs from 'fs'
import { Chess } from '../vendor/chess.js'
const games = Object.fromEntries(JSON.parse(fs.readFileSync('data/games.json', 'utf8')).map(g => [g.id, g]))
const from = (id, ply) => { const c = new Chess(); games[id].moves.split(' ').slice(0, ply).forEach(m => c.move(m)); return c.fen() }
const E = [
  { id: 'kqk', level: 1, name: 'Queen mate', goal: 'mate', fen: '8/8/8/4k3/8/8/8/Q3K3 w - - 0 1', tip: 'Use the queen to shrink the box the king lives in. Then bring your own king. Watch for stalemate.' },
  { id: 'krk', level: 1, name: 'Rook mate', goal: 'mate', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', tip: 'The rook cuts the king off, your king walks up, and the two of them push it to the edge.' },
  { id: 'kpk1', level: 1, name: 'King in front of the pawn', goal: 'win', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', tip: 'With your king on the sixth rank in front of the pawn, you win no matter who moves.' },
  { id: 'kpk2', level: 2, name: 'The spare move', goal: 'win', fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', tip: 'The kings face each other. Whoever has to move gives way, so save a pawn move for this moment.' },
  { id: 'kpk3', level: 2, name: 'Hold the draw', goal: 'draw', fen: '8/8/4k3/8/4PK2/8/8/8 b - - 0 1', tip: 'Stay in front of the pawn. When you must step back, go straight back so you can face the king again.' },
  { id: 'kbbk', level: 2, name: 'Two bishops mate', goal: 'mate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', tip: 'Side by side, the bishops build a wall. Push the king to an edge, then into a corner.' },
  { id: 'break', level: 2, name: 'The breakthrough', goal: 'win', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', tip: 'Three against three. Give two pawns so that the third one runs.' },
  { id: 'outside', level: 2, name: 'The outside passed pawn', goal: 'win', fen: '8/5pk1/6p1/8/P7/6P1/5PK1/8 w - - 0 1', tip: 'The far pawn is a decoy. While the enemy king chases it, your king eats the others.' },
  { id: 'lucena', level: 3, name: 'Building the bridge', goal: 'win', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', tip: 'Your king is stuck in front of its pawn. Bring the rook to the fourth rank to shield it from checks.' },
  { id: 'philidor', level: 3, name: 'The third-rank defence', goal: 'draw', fen: '4k3/7R/8/3KP3/8/8/8/1r6 b - - 0 1', tip: 'Keep your rook on your third rank until the pawn steps forward, then check from behind.' },
  { id: 'vidmar', level: 3, name: 'His ending against Vidmar', goal: 'win', game: 'vidmar1927', fen: from('vidmar1927', 48), tip: 'You are a pawn up. Trade pieces, bring the king, make a passed pawn.' },
  { id: 'majority', level: 3, name: 'His ending against Marshall', goal: 'win', game: 'marshall1909', fen: from('marshall1909', 51), tip: 'You have three pawns against two on the queenside. Get the rook active, then roll them.' },
  { id: 'buried', level: 3, name: 'The buried bishop', goal: 'win', game: 'winter1919', fen: from('winter1919', 45), tip: 'White\'s bishop is locked in on g3. Open the queenside, where you are effectively a piece up.' },
  { id: 'kingwalk', level: 4, name: 'The king walk', goal: 'win', game: 'tartakower1924', fen: from('tartakower1924', 68), tip: 'Your pawns are under attack. Think about where your king wants to be, not what you might lose.' },
]
import { spawn } from 'child_process'
for (const e of E) {
  const info = await new Promise(r => { const p = spawn('/usr/games/stockfish'); let last = ''; p.stdout.on('data', d => { for (const l of d.toString().split('\n')) { if (/ score /.test(l) && / pv /.test(l)) last = l; if (l.startsWith('bestmove')) { p.kill(); r(last.match(/score (\w+ -?\d+).* pv (.*)/).slice(1)) } } }); p.stdin.write(`position fen ${e.fen}\ngo depth 26\n`) })
  console.log(e.id.padEnd(10), e.goal.padEnd(5), info[0].padEnd(9), info[1].slice(0, 40))
}
fs.writeFileSync('data/endings.json', '[\n' + E.map(e => JSON.stringify(e)).join(',\n') + '\n]\n')
