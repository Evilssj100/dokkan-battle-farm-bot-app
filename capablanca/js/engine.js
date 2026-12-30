// Talks to Stockfish in a background worker, one question at a time.
import { Chess } from '../vendor/chess.js'
let w = null, ready = null, queue = Promise.resolve(), listen = null, gen = 0
export const engine = { ok: null }
function boot() {
  return ready ||= (async () => {
    const url = new URL('../vendor/stockfish.js', import.meta.url)
    const start = src => new Promise((res, rej) => {
      let k; try { k = new Worker(src) } catch (e) { return rej(e) }
      const t = setTimeout(() => { k.terminate(); rej(new Error('slow')) }, 25000)
      k.onerror = e => { clearTimeout(t); rej(e) }
      k.onmessage = e => { if (/uciok/.test(e.data)) { clearTimeout(t); res(k) } }
      k.postMessage('uci')
    })
    try { w = await start(url) } catch { const b = new Blob([await (await fetch(url)).text()], { type: 'text/javascript' }); w = await start(URL.createObjectURL(b)) }
    w.onmessage = e => listen?.(String(e.data)); w.onerror = null
    w.postMessage('setoption name Hash value 32'); engine.ok = true
  })().catch(e => { engine.ok = false; throw e })
}
// -> [{cp, pv:[uci...]}], best first, scored for the side to move
export function think(fen, { depth = 12, multipv = 1, ms = 0, skill = 20 } = {}) {
  const g = gen
  const job = queue.then(async () => {
    if (g !== gen) throw new Error('cancelled')
    await boot()
    return new Promise(res => {
      const L = []
      listen = l => {
        const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/)
        if (m && !/bound/.test(l)) L[m[1] - 1] = { d: +l.match(/ depth (\d+)/)[1], cp: m[2] === 'cp' ? +m[3] : (+m[3] > 0 ? 1 : -1) * (10000 - Math.abs(+m[3])), pv: m[4].trim().split(' ') }
        if (l.startsWith('bestmove')) { listen = null; const r = L.filter(Boolean); r.best = l.split(' ')[1]; res(r) }
      }
      w.postMessage(`setoption name MultiPV value ${multipv}`); w.postMessage(`setoption name Skill Level value ${skill}`)
      w.postMessage(`position fen ${fen}`); w.postMessage(`go depth ${depth}` + (ms ? ` movetime ${ms}` : ''))
    })
  })
  queue = job.catch(() => {}); return job
}
export function cancel() { gen++; w?.postMessage('stop') }
// score every legal move while the player is still thinking; take() hands over what is known so far
export function warm(fen) {
  const n = new Chess(fen).moves().length, job = think(fen, { depth: 12, multipv: n, ms: 7000 }); job.catch(() => {})
  let done = null; job.then(r => { done = r }).catch(() => {})
  return { take: async () => { if (!done) w?.postMessage('stop'); const r = await job; return new Map(r.map(x => [toSan(fen, x.pv, 1)[0], { cp: x.cp, d: x.d, pv: x.pv }])) }, stop: () => { if (!done) w?.postMessage('stop') } }
}
export const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
export function toSan(fen, line, n = 4) { const c = new Chess(fen), o = []; for (const u of line.slice(0, n)) { try { o.push(c.move(uci(u)).san) } catch { break } } return o }
// score of a move for the player who makes it
export async function scoreMove(fen, san, depth = 11) {
  const c = new Chess(fen); c.move(san)
  if (c.isCheckmate()) return { cp: 10000, reply: [] }
  if (c.isDraw() || c.isStalemate()) return { cp: 0, reply: [] }
  const [r] = await think(c.fen(), { depth }); return { cp: -r.cp, reply: toSan(c.fen(), r.pv, 3) }
}
