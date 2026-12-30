// Builds data/games.json from tools/games.pgn (+ tools/notes.json).
//   node tools/build.mjs [pgn] [out]      needs a native `stockfish` on PATH or in STOCKFISH
import fs from 'fs'; import { spawn } from 'child_process'; import os from 'os'
import { parsePgn, replay } from './pgn.mjs'
import { readMove, winp, flipped } from '../js/lens.js'
import { Chess } from '../vendor/chess.js'
// LIGHT=1 is for big collections: four candidate moves and no running score. ENGINES sets how many run at once.
const SF = process.env.STOCKFISH || '/usr/games/stockfish', DEPTH = +(process.env.DEPTH || 16), LIGHT = !!process.env.LIGHT
const [pgn = 'tools/games.pgn', out = 'data/games.json'] = process.argv.slice(2)
const notes = fs.existsSync('tools/notes.json') ? JSON.parse(fs.readFileSync('tools/notes.json', 'utf8')) : {}
const cacheFile = process.env.CACHE || '', cache = cacheFile && fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {}

class Engine {
  constructor() { this.p = spawn(SF); this.buf = ''; this.p.stdout.on('data', d => { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { this.on?.(this.buf.slice(0, i).trim()); this.buf = this.buf.slice(i + 1) } }); this.send('setoption name Hash value 128') }
  send(s) { this.p.stdin.write(s + '\n') }
  go(fen, multipv, depth) {
    const key = `${fen}|${multipv}|${depth}`; if (cache[key]) return Promise.resolve(cache[key])
    return new Promise(res => {
      const L = []
      this.on = l => {
        const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/)
        if (m && !/bound/.test(l)) L[m[1] - 1] = { cp: m[2] === 'cp' ? +m[3] : Math.sign(+m[3] || -1) * (10000 - Math.abs(+m[3])), pv: m[4].split(' ').slice(0, 5) }
        if (l.startsWith('bestmove')) { cache[key] = L; res(L) }
      }
      this.send(`setoption name MultiPV value ${multipv}`); this.send(`position fen ${fen}`); this.send(`go depth ${depth}`)
    })
  }
}
const san = (fen, uci) => { const c = new Chess(fen); return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san }

// notes are keyed "14w" / "14b"; turn that into a half-move index and check the move named really is there
function byPly(n = {}, moves, id) {
  const o = {}
  for (const [k, v] of Object.entries(n)) {
    const [when, want] = k.split(' '), i = (parseInt(when) - 1) * 2 + (when.endsWith('b') ? 1 : 0), bare = x => x.replace(/[+#]/g, '')
    if (!moves[i] || bare(moves[i].san) !== bare(want)) throw new Error(`note ${k} does not match ${moves[i]?.san} in ${id}`)
    o[i] = v
  }
  return o
}

async function doGame(e, g) {
  const { moves, fens, end } = replay(g.tokens), side = /Capablanca/.test(g.h.White) ? 'w' : 'b'
  const ev = [], a = {}, t = {}, thr = {}
  for (let i = 0; i < moves.length; i++) {
    const mine = moves[i].color === side, L = await e.go(fens[i], mine ? (LIGHT ? 4 : 5) : 1, DEPTH)
    ev.push(Math.round((moves[i].color === 'w' ? 1 : -1) * (L[0]?.cp ?? 0)))
    if (!mine) continue
    const list = L.map(x => [san(fens[i], x.pv[0]), x.cp])
    if (!list.some(x => x[0] === moves[i].san)) { // his move is outside the top five: score it on its own
      const r = moves[i + 1] || !end.isGameOver() ? await e.go(fens[i + 1], 1, DEPTH - 1) : null
      list.push([moves[i].san, r?.[0] ? -r[0].cp : 0])
    }
    a[i] = list
    const cp = list.find(x => x[0] === moves[i].san)[1]
    // what would the opponent do with a free move?
    const c = new Chess(fens[i])
    if (i >= 12 && !c.isCheck()) {
      const f = flipped(fens[i]), free = f && (await e.go(f.fen(), 1, 10))[0]
      if (free && winp(L[0].cp) - winp(-free.cp) > 14) {
        const s = san(f.fen(), free.pv[0]); thr[i] = s
      }
    }
    // only call it an answer to the threat when that same reply no longer works
    let stops = null
    if (thr[i]) { const n = new Chess(fens[i + 1]), r = n.moves().includes(thr[i]) && (n.move(thr[i]), await e.go(n.fen(), 1, 10)); if (!r || !r[0] || winp(r[0].cp) > winp(cp) - 6) stops = thr[i] }
    const again = moves[i].captured && moves[i - 1]?.captured && moves[i].to === moves[i - 1].to // plain recapture
    const tags = readMove(fens[i], moves[i].san, { cp, thr: stops }).tags.filter(x => !again || x === 'shot')
    if (stops) thr[i] = '!' + thr[i]
    if (tags.length) t[i] = tags
  }
  const n = notes[g.h.Id] || {}
  // good quiz positions: his move is the best one and clearly beats the runner-up
  const quiz = Object.keys(a).map(Number).filter(i => {
    const L = a[i], his = L.find(x => x[0] === moves[i].san)[1]
    if (i < 14 || L.length < 2 || Math.abs(L[0][1]) > 1200 && L[1][1] > 900) return false
    if (moves[i].captured && moves[i - 1]?.captured && moves[i].to === moves[i - 1].to) return false
    const rest = L.filter(x => x[0] !== moves[i].san)[0][1]
    return winp(L[0][1]) - winp(his) < 1.5 && winp(his) - winp(rest) > 7
  })
  return { id: g.h.Id, white: g.h.White, black: g.h.Black, event: g.h.Event, year: +g.h.Year || +(g.h.Date || '').slice(0, 4) || 0, result: g.h.Result, opening: g.h.Opening || g.h.ECO || '', side,
    title: n.title || '', intro: n.intro || '', lesson: n.lesson || '', moves: moves.map(m => m.san).join(' '), notes: byPly(n.notes, moves, g.h.Id), ...(LIGHT ? {} : { ev }), a, t, thr, quiz }
}

const games = parsePgn(fs.readFileSync(pgn, 'utf8')), res = [], N = Math.min(+process.env.ENGINES || os.cpus().length, games.length); let next = 0
await Promise.all(Array.from({ length: N }, async () => {
  const e = new Engine()
  while (next < games.length) { const i = next++; try { res[i] = await doGame(e, games[i]) } catch (err) { console.log('skip', games[i].h.Id || i, err.message) } }
  e.send('quit')
}))
const list = res.filter(Boolean)
fs.writeFileSync(out, '[\n' + list.map(g => JSON.stringify(g)).join(',\n') + '\n]\n')
if (cacheFile) fs.writeFileSync(cacheFile, JSON.stringify(cache))
console.log(`${list.length} games, ${list.reduce((s, g) => s + Object.keys(g.a).length, 0)} of his moves, ${list.reduce((s, g) => s + g.quiz.length, 0)} quiz positions, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`)
// big swings are either famous mistakes or transcription slips: list them for a human to check
if (!LIGHT) for (const g of list) g.ev.forEach((x, i) => { const nx = g.ev[i + 1]; if (nx === undefined) return; const w = i % 2 === 0, d = (w ? 1 : -1) * (winp(x) - winp(nx)); if (d > 22) console.log('swing', g.id, `${(i >> 1) + 1}${w ? '.' : '...'}${g.moves.split(' ')[i]}`, x, '->', nx) })
