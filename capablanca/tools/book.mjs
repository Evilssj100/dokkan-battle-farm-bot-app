// Builds the lesson positions for the 24 chapters: node tools/book.mjs pick work.json
// The other steps are in README.md under "Rebuild the lessons".
// Every legal move of every position is scored here, so the app can answer at once without an engine.
import { readFileSync, writeFileSync } from 'fs'
import { spawn } from 'child_process'
import { Chess } from '../vendor/chess.js'
import { winp, worstPiece, flipped, VAL } from '../js/lens.js'
const [mode, ...arg] = process.argv.slice(2), F = 'abcdefgh', J = f => JSON.parse(readFileSync(f)), other = c => (c === 'w' ? 'b' : 'w'), V = { ...VAL, k: 99 }
const SQ = [...F].flatMap(f => [1, 2, 3, 4, 5, 6, 7, 8].map(r => f + r))
const ray = (c, from, df, dr) => { const o = []; let f = F.indexOf(from[0]) + df, r = +from[1] + dr; while (f >= 0 && f < 8 && r > 0 && r < 9) { const s = F[f] + r, p = c.get(s); if (p) o.push({ ...p, square: s }); f += df; r += dr } return o }

// what does this move do? -> [[theme, squares for the "tap it" question]]
function themes(fen, san, cp, tags, thr) {
  const a = new Chess(fen), c = new Chess(fen), m = c.move(san), me = m.color, them = other(me), o = [], P = x => x.board().flat().filter(Boolean), all = P(a), out = all.length
  const mine = P(c).filter(p => p.color === me), foes = P(c).filter(p => p.color === them), big = all.filter(p => !'pk'.includes(p.type)), end = big.length <= 6 && !big.some(p => p.type === 'q') || big.length <= 3
  if (m.captured && m.captured !== 'p' && (!a.attackers(m.to, them).length || V[m.captured] >= V[m.piece] + 2)) o.push(['hang', all.filter(p => p.color === them && p.type !== 'k' && a.attackers(p.square, me).length && (!a.attackers(p.square, them).length || p.square === m.to)).map(p => p.square)])
  if (cp >= 9994) o.push(['mate', null])
  const hits = foes.filter(p => c.attackers(p.square, me).includes(m.to) && (p.type === 'k' || !c.attackers(p.square, them).length || V[p.type] > V[m.piece]) && (p.type !== 'p'))
  if (hits.length >= 2 && !c.attackers(m.to, them).filter(s => V[c.get(s).type] < V[m.piece]).length) o.push(['fork', [m.to]])
  if ('brq'.includes(m.piece)) for (const [df, dr] of m.piece === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : m.piece === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const [x, y] = ray(c, m.to, df, dr); if (x && y && x.color === them && y.color === them && x.type !== 'p' && y.type !== 'p' && (V[y.type] > V[x.type] || V[x.type] > V[y.type] && V[x.type] > V[m.piece]) && V[y.type] >= 3) { o.push(['pin', [x.square, y.square]]); break } }
  for (const p of mine) if (p.square !== m.to && 'brq'.includes(p.type)) { const t = foes.find(f => (V[f.type] > V[p.type] || f.type === 'k' || !c.attackers(f.square, them).length && f.type !== 'p') && c.attackers(f.square, me).includes(p.square) && !a.attackers(f.square, me).includes(p.square)); if (t && m.piece !== p.type) { o.push(['discover', [p.square]]); break } }
  const home = me === 'w' ? '1' : '8', asleep = all.filter(p => p.color === me && 'nb'.includes(p.type) && p.square[1] === home).map(p => p.square), w = worstPiece(fen, me)
  if (tags.includes('develop')) o.push(['develop', asleep.length ? asleep : null])
  if (tags.includes('worst') && w && w.moves <= 6) o.push(['worst', [w.square]])
  if (tags.includes('file')) o.push(['file', [1, 2, 3, 4, 5, 6, 7, 8].map(r => m.to[0] + r).concat([...F].map(f => f + m.to[1]))])
  if (thr?.[0] === '!' && !m.captured && !c.isCheck()) { const f = flipped(fen); let t = null; try { t = f?.move(thr.slice(1)) } catch { /* not legal from here */ } o.push(['calm', t ? [t.from, t.to] : null]) }
  if (tags.includes('trade')) o.push(['trade', m.captured ? [m.to] : null])
  if (tags.includes('squeeze')) { const x = worstPiece(fen, them); o.push(['squeeze', x ? [x.square] : null]) }
  if (tags.includes('passer')) o.push(['passer', [m.from]])
  if (tags.includes('king')) o.push(['king', null])
  const kinds = new Set(big.map(p => p.type)); if (!big.length) o.push(['pawns', null]); else if (kinds.size === 1 && kinds.has('r') && big.length <= 4) o.push(['rooks', null])
  const k = foes.find(p => p.type === 'k').square, near = SQ.filter(s => Math.abs(F.indexOf(s[0]) - F.indexOf(k[0])) <= 1 && Math.abs(s[1] - k[1]) <= 1)
  const zone = x => near.reduce((n, s) => n + x.attackers(s, me).length, 0); if (!end && out > 14 && zone(c) - zone(a) >= 2 && zone(c) >= 4) o.push(['attack', null])
  const taken = c.moves({ verbose: true }).some(x => x.to === m.to && x.captured && V[x.piece] < V[m.piece] - (m.captured ? V[m.captured] : 0) - 1); if (tags.includes('shot') || taken && cp > 60) o.push(['sac', null])
  if (!m.captured && !c.isCheck() && !tags.includes('develop')) o.push(['quiet', null])
  return { o, m, end, out }
}
if (mode === 'pick') {
  const NEED = { hang: 6, mate: -99, fork: 5, pin: 6, discover: 3, develop: 1.5, worst: 2, file: 2.5, calm: 5, trade: 2, squeeze: 1, passer: 4, king: 4, pawns: 6, rooks: 4, attack: 5, sac: 5, quiet: 14 }, pool = {}
  const add = (t, x) => (pool[t] ||= []).push(x)
  for (const g of [...J('data/games.json'), ...J('data/more.json')]) {
    const c = new Chess(), s = g.moves.split(' '), foe = g.side === 'w' ? g.black : g.white
    let last = null
    for (const [k, san] of s.entries()) {
      const L = g.a[k], back = last?.captured && c.moves({ verbose: true }).find(x => x.san === san)?.to === last.to // taking back is no puzzle
      if (L && k >= 8 && !back) {
        const his = L.find(x => x[0] === san)[1], hv = winp(his), top = winp(L[0][1]), gap = hv - Math.max(0, ...L.filter(x => x[0] !== san).map(x => winp(x[1])))
        if (top - hv <= 2 && L.length > 1 && his > -250) {
          const fen = c.fen(), { o, m, end, out } = themes(fen, san, his, g.t[k] || [], g.thr[k]), good = L.filter(x => top - winp(x[1]) <= 3).length
          const d = (/[x+#]/.test(san) ? 0 : 30) + (good - 1) * -8 + Math.min(30, out) + (his >= 9998 ? -40 : his >= 9996 ? -15 : 0) - Math.min(35, gap) * .8 + (g.title ? -12 : 0), x = (t, s) => add(t, { k: `${g.id}:${k}`, d: Math.round(d), s, g: g.id, gap })
          for (const [t, sq] of o) if (gap >= (NEED[t] ?? 5)) x(t, sq)
          if (gap >= 14 && his < 90 && his > -250) x('only', null)
          if (his > 250 && his < 9000 && gap >= 7) x('convert', null)
          if (gap >= 2 && /^Em\. Lasker/.test(foe)) x('lasker', null)
          if (gap >= 5 && /Alekhine/.test(foe)) x('alekhine', null)
          if (gap >= 7 && /Nimzowitsch|Nimzovich|Rubinstein|Marshall|Euwe|Botvinnik|Reti|Tartakower|Bogoljubow|Vidmar|Flohr|Fine|Keres|Spielmann|Schlechter|Bernstein|Tarrasch|Janowski|Maroczy/.test(foe)) x('best', null)
          if (gap >= 9 && d > 18) x('title', null)
        }
      }
      last = c.move(san)
    }
  }
  const work = {}; let n = 0; const used = new Map() // spread positions over chapters and games
  for (const t of Object.keys(pool).sort((a, b) => pool[a].length - pool[b].length)) {
    const per = {}, list = pool[t].filter(x => (used.get(x.k) || 0) < 1).sort((a, b) => b.gap - a.gap).filter(x => (per[x.g] = (per[x.g] || 0) + 1) <= (t === 'lasker' ? 5 : 3)).slice(0, 60).sort((a, b) => a.d - b.d)
    for (const x of list) used.set(x.k, 1); work[t] = list.map(({ k, d, s }) => ({ k, d, s })); n += list.length; console.log(t.padEnd(9), String(pool[t].length).padStart(5), 'found,', list.length, 'kept')
  }
  writeFileSync(arg[0], JSON.stringify(work)); console.log(n, 'positions')
}
const sf = () => {
  const e = spawn('/usr/games/stockfish'); let buf = '', on = null; e.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); l.forEach(x => on?.(x)) }); const send = s => e.stdin.write(s + '\n'); send('setoption name Hash value 64'); send('setoption name Threads value 1')
  return { send, think: (fen, n, limit) => new Promise(r => { const L = {}; on = l => { const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/); if (m && !/bound/.test(l)) L[m[1]] = { cp: m[2] === 'cp' ? +m[3] : (+m[3] > 0 ? 1 : -1) * (10000 - Math.abs(m[3])), pv: m[4].split(' ') }; if (l.startsWith('bestmove')) { on = null; r(Object.values(L)) } }; send(`setoption name MultiPV value ${n}`); send(`position fen ${fen}`); send('go ' + limit) }) }
}
// his opponents usually resigned. Play those games on to the end, and keep the mates and pawn endings that come up
if (mode === 'finish') {
  const [i, of, out] = arg, { send, think } = sf(), W = { mate: [], pawns: [] }, won = [...J('data/games.json'), ...J('data/more.json')].filter(g => (g.result === '1-0') === (g.side === 'w') && g.result.length === 3).filter((_, k) => k % 2 === 0).filter((_, k) => k % of === +i)
  for (const g of won) {
    const c = new Chess(); for (const s of g.moves.split(' ')) c.move(s); let n = 0, lastP = -9
    for (; n < 70 && !c.isGameOver(); n++) {
      const [a, b] = await think(c.fen(), 2, 'depth 13 movetime 70'), v = new Chess(c.fen()).move({ from: a.pv[0].slice(0, 2), to: a.pv[0].slice(2, 4), promotion: a.pv[0][4] }), p = c.history().length
      if (c.turn() === g.side && b) { const only = c.board().flat().filter(x => x && !'pk'.includes(x.type)).length === 0, gap = winp(a.cp) - winp(b.cp), x = { k: `${g.id}:${p}`, f: c.fen(), b: v.san, s: null }
        if (a.cp >= 9995) W.mate.push({ ...x, d: (10000 - a.cp) * 12 + (/[x+#]/.test(v.san) ? 0 : 8) }); else if (only && gap > 8 && p > lastP + 5) { lastP = p; W.pawns.push({ ...x, d: 30 - Math.round(gap / 2) }) } }
      c.move(v)
    }
  }
  for (const t in W) { const per = {}; W[t] = W[t].filter(x => { const q = `${x.k.split(':')[0]} ${t === 'mate' ? x.d / 24 | 0 : ''}`; return (per[q] = (per[q] || 0) + 1) <= (t === 'mate' ? 1 : 4) }) }
  writeFileSync(out, JSON.stringify(W)); console.log(out, W.mate.length, 'mates', W.pawns.length, 'pawn endings'); send('quit')
}
// pawn endings: random small ones, kept only when one or two moves win (or hold) and every other move throws it away
if (mode === 'pawns') {
  const [out, seed] = arg, { send, think } = sf(), got = [], want = { k1: 16, k2: 10, two: 14, three: 14 }, have = {}; let r = +seed || 7; const rnd = n => (r = (r * 48271) % 2147483647) % n
  const sq = (lo = 1, hi = 8) => F[rnd(8)] + (lo + rnd(hi - lo + 1)), t0 = Date.now(), seen = new Set()
  while (Object.keys(want).some(k => (have[k] || 0) < want[k]) && Date.now() - t0 < 100000) {
    const kind = Object.keys(want).filter(k => (have[k] || 0) < want[k])[rnd(Object.keys(want).filter(k => (have[k] || 0) < want[k]).length)], c = new Chess(); c.clear()
    const put = (type, color, s) => c.get(s) ? false : c.put({ type, color }, s), n = kind === 'two' ? [2, 1] : kind === 'three' ? [2 + rnd(2), 2] : [1, 0]
    put('k', 'w', sq(1, 6)); if (!put('k', 'b', sq(3, 8))) continue; for (let i = 0; i < n[0]; i++) put('p', 'w', sq(2, 6)); for (let i = 0; i < n[1]; i++) put('p', 'b', sq(3, 7))
    const p = c.fen().split(' '), side = kind === 'k2' ? 'b' : 'w', fen = [p[0], side, '-', '-', '0', '1'].join(' '); let d; try { d = new Chess(fen) } catch { continue }
    const k = q => d.board().flat().find(x => x && x.type === 'k' && x.color === q).square, a = k('w'), b = k('b'); if (Math.max(Math.abs(F.indexOf(a[0]) - F.indexOf(b[0])), Math.abs(a[1] - b[1])) < 2 || d.attackers(k(other(side)), side).length || d.inCheck() || d.moves().length < 4) continue
    const L = (await think(fen, d.moves().length, 'depth 18 movetime 400')).sort((x, y) => y.cp - x.cp), win = side === 'w', good = L.filter(x => win ? x.cp > 350 : x.cp > -40), rest = L.filter(x => !good.includes(x))
    if (!good.length || good.length > 2 || !rest.length || (win ? rest[0].cp > 60 : rest[0].cp > -350 || good[0].cp > 60)) continue
    const m = d.move({ from: good[0].pv[0].slice(0, 2), to: good[0].pv[0].slice(2, 4), promotion: good[0].pv[0][4] }), shape = p[0].replace(/\d/g, ''); if (m.promotion || m.captured || seen.has(p[0])) continue
    seen.add(p[0]); have[kind] = (have[kind] || 0) + 1; got.push({ k: `pawn${got.length}:0`, f: fen, b: m.san, s: null, d: { k1: 5, k2: 20, two: 35, three: 55 }[kind] + rnd(12) + (good.length - 1) * -6, cp: good[0].cp })
  }
  writeFileSync(out, JSON.stringify({ pawns: got })); console.log(JSON.stringify(have), Math.round((Date.now() - t0) / 1000) + 's'); send('quit')
}
if (mode === 'mix') { // add the played-on mates and the generated pawn endings to what pick found
  const [work, out, pawns, ...more] = arg, W = J(work), x = more.flatMap(f => J(f).mate), seen = new Set(), once = l => l.filter(p => !seen.has(p.k) && seen.add(p.k))
  W.mate = once([...[[0, 24, 14], [24, 48, 22], [48, 999, 18]].flatMap(([lo, hi, n]) => x.filter(p => p.d >= lo && p.d < (hi === 999 ? 999 : hi + 9)).slice(0, n)), ...(W.mate || []).slice(0, 24)])
  W.pawns = once([...J(pawns).pawns, ...(W.pawns || []).slice(0, 24)]); writeFileSync(out, JSON.stringify(W))
}
if (mode === 'score') {
  const [file, i, of, out, old] = arg, have = {}; if (old) for (const [t, l] of Object.entries(J(old))) for (const x of l) { have[t + x.k] = x; if (t !== 'mate' && t !== 'pawns') have[x.k] = x } // scored before: reuse it
  const W = J(file), list = Object.entries(W).flatMap(([t, l]) => l.map(x => ({ t, ...x }))).filter((_, k) => k % of === +i), G = Object.fromEntries([...J('data/games.json'), ...J('data/more.json')].map(g => [g.id, g]))
  const { send, think } = sf(), look = (fen, n, t) => think(fen, n, t === 'pawns' ? 'depth 18 movetime 2600' : 'depth 12 movetime 2600')
  const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), done = []; let drop = 0
  for (const x of list) {
    const was = have[x.t + x.k] || (x.t !== 'mate' && x.t !== 'pawns' && have[x.k]); if (was) { const top = was.m.split('|').filter(y => +y.split(' ')[1] <= 3).map(y => new Chess(was.f).move(y.split(' ')[0]).to); done.push({ ...was, t: x.t, d: x.d, s: x.s || [...new Set(top)] }); continue }
    const j = x.k.lastIndexOf(':'), g = G[x.k.slice(0, j)], p = +x.k.slice(j + 1), c = x.f ? new Chess(x.f) : new Chess(), s = x.f ? { [p]: x.b } : g.moves.split(' '); let last; if (!x.f) for (let k = 0; k < p; k++) last = c.move(s[k])
    const fen = c.fen(), L = (await look(fen, c.moves().length, x.t)).map(r => { const d = new Chess(fen), a = d.move(uci(r.pv[0])).san; let b = ''; try { if (r.pv[1]) b = d.move(uci(r.pv[1])).san } catch { /* none */ } return { a, b, cp: r.cp, w: winp(r.cp) } })
    const his = L.find(y => y.a === s[p]), top = Math.max(...L.map(y => y.w)); if (!his || top - his.w > 5) { drop++; continue } // the deeper look disagrees: leave it out
    if (x.t === 'mate') { if (his.cp < 9990) { drop++; continue } for (const y of L) y.w = y.cp >= his.cp ? his.w : y.cp > 9000 ? his.w - 6 : Math.min(y.w, his.w - 14) } // here only the quickest mate counts
    else for (const y of L) if (x.t === 'pawns') y.w = y.cp > 300 ? 100 : y.cp < -300 ? 0 : 50; else if (y.cp >= 500 && his.cp >= 500) y.w = Math.max(y.w, his.w - 8) // still winning easily: slower, not wrong
    const m = L.map(y => { const loss = Math.max(0, Math.round((x.t === 'mate' || x.t === 'pawns' ? his.w : Math.max(his.w, top - 2)) - y.w)); return y.a === s[p] ? `${y.a} 0` : `${y.a} ${loss}${loss > 3 && y.b ? ' ' + y.b : ''}` }).join('|')
    const bad = L.map(y => ({ ...y, loss: his.w - y.w })).filter(y => y.loss >= 11), hm = new Chess(fen).move(s[p]), alt = bad.sort((y, z) => { const q = v => { const t = new Chess(fen).move(v.a); return Math.abs(v.loss - 20) + (t.piece === hm.piece ? -9 : 0) + (t.captured ? -7 : 0) }; return q(y) - q(z) })[0]
    const good = L.filter(y => his.w - y.w <= 3).map(y => new Chess(fen).move(y.a).to); done.push({ t: x.t, k: x.k, d: x.d, s: x.s || [...new Set(good)], m, f: fen, b: s[p], c: his.cp, ...(alt ? { x: alt.a } : {}), ...(x.f ? { o: g ? 1 : 2, g: [] } : { l: (y => y.from + y.to + (y.captured ? 'x' : ''))(last), g: g.t[p] || [], h: g.thr[p] || '' }), ...(g ? { w: `${g.white} \u2013 ${g.black}, ${g.year}` } : {}), a: themes(fen, s[p], his.cp, x.f ? [] : g.t[p] || [], x.f ? '' : g.thr[p]).o.map(y => y[0]) })
  }
  writeFileSync(out, JSON.stringify(done)); console.log(out, done.length, 'scored,', drop, 'dropped'); send('quit')
}
if (mode === 'join') {
  const [out, ...files] = arg, B = {}; for (const f of files) for (const { t, ...x } of J(f)) (B[t] ||= []).push(x)
  for (const t in B) B[t].sort((a, b) => a.d - b.d); writeFileSync(out, JSON.stringify(B)); console.log(Object.entries(B).map(([t, l]) => `${t} ${l.length}`).join(', '), Math.round(JSON.stringify(B).length / 1024) + ' KB')
}
