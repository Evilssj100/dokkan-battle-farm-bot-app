// Teaching on the board: what a move is for, drawn where it happens. Used when he shows you a round,
// after you find a move, and for the "tap it" follow-ups.
import { Chess } from '../vendor/chess.js'
import { esc, habit, item, moveNo } from './core.js'
import { readMove, flipped, NAME } from './lens.js'
import { snd, quietFx } from './fx.js'
const FILES = 'abcdefgh', ALL = [...FILES].flatMap(f => [1, 2, 3, 4, 5, 6, 7, 8].map(r => f + r))

// -> {tag, label, squares, arrow?, tap?: {ask, ok, yes}}
export function ideaOf(q) {
  const c = new Chess(q.fen), before = new Chess(q.fen), m = c.move(q.his), me = m.color, them = me === 'w' ? 'b' : 'w', tag = q.tags[0]
  const hits = ALL.filter(s => c.attackers(s, me).includes(m.to)), foes = hits.filter(s => c.get(s)?.color === them), big = foes.filter(s => c.get(s).type !== 'p'), aim = big.length ? big : foes
  const reach = { tag, label: 'Now it works', squares: hits, tap: hits.length ? { ask: `Tap a square your ${NAME[m.piece]} controls now.`, ok: hits, yes: 'Every blue square is yours now.' } : null }
  if (tag === 'file' && 'rq'.includes(m.piece)) {
    const seventh = m.to[1] === (me === 'w' ? '7' : '2'), blocked = [1, 2, 3, 4, 5, 6, 7, 8].some(r => { const p = c.get(m.to[0] + r); return p && p.type === 'p' && p.color === me })
    const sq = seventh && blocked ? [...FILES].map(f => f + m.to[1]) : [1, 2, 3, 4, 5, 6, 7, 8].map(r => m.to[0] + r)
    return { tag, label: seventh && blocked ? 'Seventh rank' : 'Open file', squares: sq, tap: { ask: `Tap the ${seventh && blocked ? 'rank' : 'file'} he took over.`, ok: sq, yes: 'That line belongs to the rook now.' } }
  }
  if (tag === 'squeeze') {
    const f = flipped(q.fen), took = f ? [...new Set(f.moves({ verbose: true }).filter(x => x.color === them && 'nbrq'.includes(x.piece)).map(x => x.to))].filter(s => hits.includes(s) && !before.attackers(s, me).length) : []
    if (took.length) return { tag, label: 'Taken away', squares: took, tap: { ask: 'Tap a square he just took away from them.', ok: took, yes: 'One less place for their pieces to go.' } }
  }
  if (tag === 'calm') {
    const f = flipped(q.fen), t = q.stops && f ? (() => { try { return f.move(q.stops) } catch { return null } })() : null
    if (t) return { tag, label: 'Threat stopped', squares: [t.to], arrow: { from: t.from, to: t.to, kind: 'threat' }, tap: { ask: 'Tap the square they were aiming at.', ok: [t.to], yes: `${q.stops} was coming. Not any more.` } }
  }
  if (tag === 'passer' && m.piece === 'p') { const up = me === 'w' ? 1 : -1, end = me === 'w' ? 8 : 1, s = []; for (let r = +m.to[1] + up; r !== end + up; r += up) s.push(m.to[0] + r); if (s.length) return { tag, label: 'Runway', squares: s, tap: { ask: 'Tap where this pawn wants to end up.', ok: [m.to[0] + end], yes: 'Everything else has to stop that.' } } }
  if ((tag === 'shot' || c.isCheck()) && aim.length) return { tag, label: c.isCheck() ? 'Check' : aim.length > 1 ? 'Two targets' : 'Target', squares: aim, tap: { ask: `Tap ${aim.length > 1 ? 'something' : 'what'} the move hits.`, ok: aim, yes: 'Hit first, and they have to answer you.' } }
  if (tag === 'trade') return { tag, label: 'Trade', squares: [m.to] }
  if (tag === 'king') return { tag, label: 'King joins the fight', squares: hits }
  if (tag === 'worst' || tag === 'develop') return tag === 'develop' ? { ...reach, label: m.san.startsWith('O-O') ? 'King safe' : 'In the fight' } : reach
  if (m.captured) return { tag, label: q.last?.captured && q.last.to === m.to ? 'Takes back' : 'Takes', squares: [m.to] }
  return { tag, label: aim.length ? 'Target' : '', squares: aim, tap: null }
}
// draw it. The position after his move must already be on the board
export function mark(board, idea, to) { if (!idea) return; board.beam(idea.squares, idea.label, to); if (idea.arrow) board.arrows([idea.arrow]) }
export function tellMove(q) {
  const m = new Chess(q.fen).move(q.his), cp = q.list.find(x => x[0] === q.his)?.[1] ?? 0, r = readMove(q.fen, q.his, { cp, thr: q.stops }), h = habit(q.tags[0])
  // when no habit explains the move, say what it does in plain words
  const c = new Chess(q.fen), them = m.color === 'w' ? 'b' : 'w', back = q.last?.captured && q.last.to === m.to, free = m.captured && !c.attackers(m.to, them).length, plain = []
  if (m.captured) plain.push(back ? `They took on ${m.to}, so he takes back.` : free ? `The ${NAME[m.captured]} on ${m.to} was unprotected, so he takes it.` : `He takes the ${NAME[m.captured]} on ${m.to}.`)
  c.move(q.his); const hit = c.board().flat().filter(p => p && p.color === them && !'pk'.includes(p.type) && c.attackers(p.square, m.color).includes(m.to)).slice(0, 2)
  if (c.isCheck()) plain.push('It is check.'); if (hit.length) plain.push(`It hits the ${hit.map(p => `${NAME[p.type]} on ${p.square}`).join(' and the ')}.`)
  if (h && m.captured) plain.shift() // the habit's own line already covers the capture
  const notes = [...(h ? r.notes : [...plain, ...r.notes]), ...(h ? plain.slice(-1) : [])].slice(0, 2)
  if (!notes.length) notes.push(quiet(new Chess(q.fen), c, m, them))
  return { m, name: h?.name || (m.san.startsWith('O-O') ? 'Castles' : m.captured ? `${back ? 'Takes back' : 'Takes'} the ${NAME[m.captured]}` : `${NAME[m.piece][0].toUpperCase() + NAME[m.piece].slice(1)} to ${m.to}`), text: q.note || notes.join(' ') }
}
// a quiet move: the plainest true thing the board says about it
function quiet(a, c, m, them) {
  const me = m.color, reach = (x, s) => ALL.filter(t => x.attackers(t, me).includes(s))
  if (/O-O/.test(m.san)) return 'The king goes to safety and the rook comes out.'
  const saved = c.board().flat().find(p => p && p.color === me && p.type !== 'k' && p.square !== m.to && a.attackers(p.square, them).length && !a.attackers(p.square, me).length && c.attackers(p.square, me).includes(m.to))
  if (saved) return `It guards the ${NAME[saved.type]} on ${saved.square}, which was hanging.`
  if (m.piece !== 'k' && a.attackers(m.from, them).length && !c.attackers(m.to, them).length) return `The ${NAME[m.piece]} was under attack on ${m.from}. On ${m.to} it is safe.`
  if (m.piece === 'p') {
    const foe = reach(c, m.to).find(s => c.get(s)?.color === them), k = c.board().flat().find(p => p && p.type === 'k' && p.color === me).square
    if (foe) return `The pawn challenges the ${NAME[c.get(foe).type]} on ${foe}.`
    if ('cdef'.includes(m.to[0]) && '45'.includes(m.to[1])) return 'The pawn claims space in the middle.'
    if (Math.abs(FILES.indexOf(k[0]) - FILES.indexOf(m.to[0])) <= 1 && 'gh'.includes(m.to[0])) return 'A small step that gives the king some air.'
    const own = reach(c, m.to).find(s => c.get(s)?.color === me); if (own) return `The pawn supports the ${NAME[c.get(own).type]} on ${own}.`
    return `The pawn takes ${reach(c, m.to).join(' and ')} away from their pieces.`
  }
  if (m.piece === 'k') return 'The king steps to a better square. No rush, no risk.'
  const n = reach(c, m.to).length, was = reach(a, m.from).length
  return n > was ? `From ${m.to} the ${NAME[m.piece]} covers ${n} squares. It had ${was} before.` : `The ${NAME[m.piece]} moves to ${m.to} without giving anything up. He is in no hurry.`
}

// He plays, you watch: moves from ply `from` to `to`, each with its idea on the board
export function demo(board, panel, g, from, to, { round, rounds, his, done, opening = 0, last = 'My turn' }) {
  let dead = false, paused = false, skip = null, p = from; const flip = g.side === 'b', total = his.length
  const nap = ms => new Promise(res => { let left = ms; const t = setInterval(() => { if (dead) { clearInterval(t); return } if (!paused && (left -= 60) <= 0) { clearInterval(t); skip = null; res() } }, 60); skip = () => { clearInterval(t); skip = null; res() } })
  const card = (title, name, text, n) => { panel.innerHTML = `<p class="crumb">${rounds ? `Round ${round} of ${rounds}` : esc(g.title || '')} <span>Watch him</span></p><h1 class="big${/^\d/.test(title) ? ' mv' : ''}">${title}</h1><p class="ideaname">${name}</p><p class="lead" role="status">${text}</p><div class="dots" aria-hidden="true">${his.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><div class="row"><button type="button" class="btn go" data-t="next">Next</button><button type="button" class="quiet" data-t="pause" aria-pressed="${paused}">${paused ? 'Resume' : 'Pause'}</button><button type="button" class="quiet" data-t="end">${last}</button></div>` }
  const click = e => { const k = e.target.closest('[data-t]')?.dataset.t; if (k === 'next') { paused = false; skip?.() } if (k === 'pause') { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; e.target.setAttribute('aria-pressed', paused) } if (k === 'end') finish() }
  const finish = () => { if (dead) return; stop(); done() }
  const tap = board.onTap, stop = () => { dead = true; board.onTap = tap; panel.removeEventListener('click', click) }
  panel.addEventListener('click', click); board.onTap = () => { if (!dead) { paused = false; skip?.() } } // tap the board for the next move
  ;(async () => {
    if (opening && !quietFx()) { card('Watch first', 'The opening, fast', 'This is how they got here.', 0); for (let k = 0; k < opening; k++) { board.set(g.fens[k + 1], { flip, last: g.mv[k], slide: true }); if (k % 2) snd('back'); await nap(150); if (dead) return } }
    board.set(g.fens[from], { flip, last: g.mv[from - 1] }); card(round > 1 ? `Round ${round}` : 'Watch first', `${total} moves, then you play them`, round > 1 ? 'He shows you the next moves. Look for the idea, not the notation.' : 'He shows you the moves and what each one is for. Then it is your turn.', 0); await nap(1500)
    let n = 0
    for (; p <= to; p++) {
      if (dead) return
      if (g.a[p]) {
        const q = item(g, p), t = tellMove(q), idea = ideaOf(q); n++
        card(`${moveNo(p)} ${esc(q.his)}`, esc(t.name), esc(t.text), n); board.set(g.fens[p], { flip, arrows: [{ from: t.m.from, to: t.m.to, kind: 'his' }] }); await nap(420); if (dead) return
        board.set(g.fens[p + 1], { flip, last: t.m }); await board.strike(t.m, 1.15); if (dead) return; mark(board, idea, t.m.to); await nap(1500 + Math.min(4200, t.text.length * 38))
      } else { board.set(g.fens[p + 1], { flip, last: g.mv[p] }); await board.strike(g.mv[p]); await nap(320) }
    }
    if (!dead) { snd('ok', 3); finish() }
  })()
  return stop
}
