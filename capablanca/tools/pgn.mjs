// Reads a PGN file and replays every move with chess.js, so an illegal move stops the build.
import { Chess } from '../vendor/chess.js'
export function parsePgn(text) {
  return text.replace(/\r/g, '').split(/\n(?=\[(?:Id|Event) )/).reduce((a, b) => {
    // glue header blocks that belong to one game back together
    if (a.length && !/\n\n[^\[]/.test(a[a.length - 1])) a[a.length - 1] += '\n' + b
    else a.push(b)
    return a
  }, []).map(block => {
    const h = {}
    block.replace(/^\[(\w+) "(.*)"\]$/gm, (_, k, v) => { h[k] = v })
    let body = block.replace(/^\[.*\]$/gm, '').replace(/\{[^}]*\}/g, ' ')
    while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ')
    const tokens = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/)
      .filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))
    return { h, tokens }
  }).filter(g => g.tokens.length)
}
export function replay(tokens) {
  const c = new Chess(), moves = [], fens = [c.fen()]
  for (const t of tokens) {
    let m; try { m = c.move(t.replace(/[!?]+$/, '')) } catch { throw new Error(`illegal move ${moves.length + 1}: ${t} in ${c.fen()}`) }
    moves.push(m); fens.push(c.fen())
  }
  return { moves, fens, end: c }
}
