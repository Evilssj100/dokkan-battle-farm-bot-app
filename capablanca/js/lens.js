// The "lens": plain rules that name the idea behind a chess move.
// Used by the build (to tag Capablanca's moves) and by the page (to explain them and to give hints).
import { Chess } from '../vendor/chess.js'

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const other = c => (c === 'w' ? 'b' : 'w')
const FILES = 'abcdefgh'

export const HABITS = [
  { id: 'develop', name: 'Develop simply', rule: 'Get every piece out and the king safe before you look for an attack.',
    why: 'He rarely tried to win the opening. A sound position with no weaknesses was enough, because he trusted himself to outplay people later.' },
  { id: 'worst', name: 'Improve your worst piece', rule: 'When nothing is forced, find the piece doing least and give it a job.',
    why: 'This is the engine behind his "effortless" play. One quiet improvement at a time, until the position plays itself.' },
  { id: 'file', name: 'Own the open file', rule: 'Rooks go where the pawns are not, then on to the seventh rank.',
    why: 'Again and again a single rook on an open file or the seventh rank decides his games.' },
  { id: 'squeeze', name: 'Take away squares', rule: 'Before you attack a piece, take away the places it can go.',
    why: 'He restricted first and attacked second. A piece with no moves is as good as captured.' },
  { id: 'trade', name: 'Trade into a better ending', rule: 'Swap pieces when the ending that follows favours you.',
    why: 'He saw the ending from far away. When he offered a trade, he usually already knew who would like the result.' },
  { id: 'king', name: 'Walk the king', rule: 'Once the queens are off, the king is a fighting piece. Bring it to the centre.',
    why: 'Against Tartakower in 1924 he gave up pawns, one with check, just to march his king forward. It is his most famous ending.' },
  { id: 'passer', name: 'Make a passed pawn, and push it', rule: 'Turn a small edge into a passed pawn. It ties down everything the opponent has.',
    why: 'His conversions are short on fireworks: create the passer, support it, promote it.' },
  { id: 'calm', name: 'Answer the threat, no more', rule: 'Ask what your opponent wants. Stop it with the smallest move that works.',
    why: 'Marshall sprang a prepared attack on him in 1918. He defended one threat at a time and won.' },
  { id: 'shot', name: 'The small combination', rule: 'Look for the short, exact tactic. Two or three moves deep is plenty.',
    why: 'He called these little combinations. Most of his tactics are brief, and they usually win something simple.' },
]

const flip = fen => { const p = fen.split(' '); p[1] = other(p[1]); p[3] = '-'; return p.join(' ') }
export function flipped(fen) { try { return new Chess(flip(fen)) } catch { return null } }

const pieces = c => c.board().flat().filter(Boolean)
// A square's piece can be won? Swap-off value for the side to move, by legal recaptures only.
function see(c, sq, depth = 0) {
  if (depth > 8) return 0
  const caps = c.moves({ verbose: true }).filter(m => m.to === sq && m.captured)
  if (!caps.length) return 0
  caps.sort((a, b) => (VAL[a.piece] || 99) - (VAL[b.piece] || 99))
  const m = caps[0]; c.move(m)
  const gain = VAL[m.captured] + (m.promotion ? VAL[m.promotion] - 1 : 0) - see(c, sq, depth + 1)
  c.undo(); return Math.max(0, gain)
}
export function mobility(fen, color) {
  const c = fen.split(' ')[1] === color ? new Chess(fen) : flipped(fen)
  if (!c) return null
  const n = {}; for (const m of c.moves({ verbose: true })) n[m.from] = (n[m.from] || 0) + 1
  return n
}
export const isEnding = fen => {
  const b = fen.split(' ')[0], count = s => (b.match(new RegExp(s, 'g')) || []).length
  const heavy = count('[qQ]') * 9 + count('[rR]') * 5 + count('[nNbB]') * 3
  return count('[qQ]') === 0 && heavy <= 26
}
export function worstPiece(fen, color = fen.split(' ')[1]) {
  const mob = mobility(fen, color); if (!mob) return null
  const c = new Chess(fen), list = pieces(c).filter(p => p.color === color && 'nbrq'.includes(p.type))
  if (list.length < 2) return null
  return list.map(p => ({ ...p, moves: mob[p.square] || 0 })).sort((a, b) => a.moves - b.moves)[0]
}
function fileState(c, file, color) {
  let own = 0, opp = 0
  for (const p of pieces(c)) if (p.type === 'p' && p.square[0] === file) p.color === color ? own++ : opp++
  return own ? 'closed' : opp ? 'half-open' : 'open'
}
export function isPassed(c, sq, color) {
  const f = FILES.indexOf(sq[0]), r = +sq[1]
  return !pieces(c).some(p => p.type === 'p' && p.color !== color &&
    Math.abs(FILES.indexOf(p.square[0]) - f) <= 1 && (color === 'w' ? +p.square[1] > r : +p.square[1] < r))
}
const centre = sq => Math.max(Math.abs(FILES.indexOf(sq[0]) - 3.5), Math.abs(+sq[1] - 4.5))

// Name the ideas in a move. `info` = {cp: eval for the mover, thr: opponent's threat (SAN) if any}
export function readMove(fen, san, info = {}) {
  const c = new Chess(fen), us = c.turn(), them = other(us), moveNo = +fen.split(' ')[5]
  const m = c.moves({ verbose: true }).find(x => x.san === san || x.san.replace(/[+#]/, '') === san.replace(/[+#]/, ''))
  if (!m) return { tags: [], notes: [] }
  const worst = worstPiece(fen, us), mobBefore = mobility(fen, them), sum = o => o ? Object.values(o).reduce((a, b) => a + b, 0) : null
  c.move(m)
  const after = c.fen(), tags = [], notes = [], add = (t, n) => { if (!tags.includes(t)) { tags.push(t); if (n) notes.push(n) } }
  const cp = info.cp ?? 0, risk = see(new Chess(after), m.to), got = m.captured ? VAL[m.captured] : 0
  const quiet = !m.captured && !m.promotion

  if ((m.promotion && m.promotion !== 'q')) notes.push('An underpromotion, for once, is the right choice.')
  if (risk - got >= 2 && cp > -80 && m.piece !== 'k') add('shot', `He lets the ${NAME[m.piece]} be taken on ${m.to}. The point is what comes after.`)
  else if (c.isCheckmate()) add('shot', 'It is checkmate.')

  if (m.captured && VAL[m.captured] === VAL[m.piece] && VAL[m.piece] >= 3 && cp >= -30)
    add('trade', `He swaps ${m.piece === m.captured ? NAME[m.piece] + 's' : `${NAME[m.piece]} for ${NAME[m.captured]}`}.` + (cp > 60 ? ' With the better position, fewer pieces suit him.' : ''))
  else if (quiet && VAL[m.piece] >= 3 && m.piece !== 'k') {
    const hits = (flipped(after)?.moves({ verbose: true }) || []).filter(x => x.from === m.to && x.captured === m.piece)
    const back = new Chess(after).moves({ verbose: true }).some(x => x.to === m.to && x.piece === m.piece)
    if (hits.length && back && cp >= -30 && risk <= VAL[m.piece] - 1) add('trade', `He offers to swap ${NAME[m.piece]}s.`)
  }
  if (m.piece === 'k' && !/O-O/.test(m.san) && isEnding(fen)) {
    const fwd = us === 'w' ? +m.to[1] > +m.from[1] : +m.to[1] < +m.from[1]
    if (centre(m.to) < centre(m.from) || fwd) add('king', 'The king joins the fight.')
  }
  if (m.piece === 'r') {
    const st = fileState(new Chess(fen), m.to[0], us), seventh = m.to[1] === (us === 'w' ? '7' : '2')
    if (seventh) add('file', 'The rook reaches the seventh rank.')
    else if (st !== 'closed' && m.from[0] !== m.to[0]) add('file', `The rook takes the ${st} ${m.to[0]}-file.`)
  }
  if (m.piece === 'p' && !m.promotion) {
    const now = isPassed(c, m.to, us), was = isPassed(new Chess(fen), m.from, us)
    if (now && (us === 'w' ? +m.to[1] >= 5 : +m.to[1] <= 4)) add('passer', was ? 'The passed pawn moves on.' : 'That makes a passed pawn.')
  }
  if (m.promotion) add('passer', 'The pawn promotes.')
  if (moveNo <= 12 && quiet) {
    const home = us === 'w' ? '1' : '8'
    if (/O-O/.test(m.san)) add('develop', 'He castles. The king is safe and the rooks can meet.')
    else if ('nb'.includes(m.piece) && m.from[1] === home) add('develop', `He brings the ${NAME[m.piece]} out.`)
  }
  if (quiet && moveNo > 8 && 'nbrq'.includes(m.piece) && worst && worst.square === m.from) {
    const now = mobility(after, us)?.[m.to] || 0
    if (now >= worst.moves + 2) add('worst', `The ${NAME[m.piece]} on ${m.from} had ${worst.moves || 'no'} move${worst.moves === 1 ? '' : 's'}. Now it has ${now}.`)
  }
  if (quiet && moveNo > 8 && !c.isCheck()) {
    const a = sum(mobBefore), b = sum(mobility(after, them))
    if (a && b != null && a - b >= 4) add('squeeze', `It cuts Black's options`.replace('Black', them === 'b' ? 'Black' : 'White') + ` from ${a} legal moves to ${b}.`)
  }
  // Only a quiet move with no other purpose counts as "answering the threat"; otherwise it is just worth a mention.
  if (info.thr) { quiet && !c.isCheck() && !tags.length ? add('calm', `It deals with the threat of ${info.thr}.`) : notes.push(`It also stops ${info.thr}, which was coming.`) }
  return { tags, notes, move: m }
}

// Chances to win, 0 to 100, from an engine score in centipawns.
export const winp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1)
