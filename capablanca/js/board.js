// The chessboard: click or drag to move, slides pieces, draws arrows and marks.
import { Chess } from '../vendor/chess.js'
import { cur } from './store.js'
import { snd, wait, hurry } from './fx.js'
const localCalm = () => !!cur.calm
const F = 'abcdefgh', calm = matchMedia('(prefers-reduced-motion: reduce)')
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const piece = (color, type) => `<svg class="pc" viewBox="0 0 40 40" aria-hidden="true"><use href="#${color}${type}"/></svg>`
export async function loadPieces() {
  const t = await (await fetch(new URL('../vendor/pieces.svg', import.meta.url))).text()
  const d = new DOMParser().parseFromString(t.replace(/<\?xml.*?\?>/, '').replace(/ id="(?![wb][kqrbnp]")[^"]*"/g, ''), 'image/svg+xml')
  const s = document.importNode(d.documentElement, true); s.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden'); s.setAttribute('aria-hidden', 'true'); document.body.prepend(s)
}
export class Board {
  constructor(host, { onMove, onPick } = {}) {
    this.host = host; this.onMove = onMove; this.onPick = onPick; this.sel = null; this.live = false; this.flip = false; this.fen = null
    host.classList.add('board'); host.tabIndex = 0; host.setAttribute('role', 'application')
    host.innerHTML = '<div class="sqs"></div><svg class="lines" viewBox="0 0 8 8" aria-hidden="true"></svg><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="promo" hidden></div>'
    this.sqs = host.querySelector('.sqs'); this.svg = host.querySelector('.arrows'); this.lines = host.querySelector('.lines'); this.promo = host.querySelector('.promo')
    this.sqs.addEventListener('pointerdown', e => this.down(e)); host.addEventListener('keydown', e => this.key(e))
    this.cursor = 'e4'; this.grid()
  }
  grid() {
    const o = []; for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const file = this.flip ? 7 - f : f, rank = this.flip ? r + 1 : 8 - r, sq = F[file] + rank
      o.push(`<div class="sq ${(file + rank) % 2 ? 'dk' : 'lt'}" data-sq="${sq}">${f === 0 ? `<i class="rk">${rank}</i>` : ''}${r === 7 ? `<i class="fl">${F[file]}</i>` : ''}</div>`)
    }
    this.sqs.innerHTML = o.join(''); this.el = {}; for (const e of this.sqs.children) this.el[e.dataset.sq] = e
  }
  // put a position on the board. live: may the user move? last: {from,to} to mark (and slide)
  set(fen, { live = false, flip = this.flip, last = null, slide = false, hide = false, arrows = [], marks = {}, fresh = false } = {}) {
    if (fresh) this.freshAt = Date.now() // a new question: a tap that skipped the last one must not pick up a piece here
    if (flip !== this.flip) { this.flip = flip; this.grid() }
    if (fen === this.fen) slide = false // already there: do not play the same move twice
    this.fen = fen; this.live = live; this.sel = null; this.promo.hidden = true; this.chess = fen && !hide ? new Chess(fen, { skipValidation: true }) : null
    for (const x of this.host.querySelectorAll('.ind,.tagl')) x.remove()
    for (const sq in this.el) { const e = this.el[sq]; for (const x of e.querySelectorAll('.pc')) x.remove(); e.className = 'sq ' + (e.classList.contains('dk') ? 'dk' : 'lt') + (last && (sq === last.from || sq === last.to) ? ' last' : '') + (marks[sq] ? ' ' + marks[sq] : '') }
    let say = []
    if (this.chess) {
      for (const p of this.chess.board().flat()) if (p) { this.el[p.square].insertAdjacentHTML('beforeend', piece(p.color, p.type)); say.push(`${p.color === 'w' ? 'white' : 'black'} ${PN[p.type]} ${p.square}`) }
      if (this.chess.inCheck()) { const k = this.chess.board().flat().find(p => p && p.type === 'k' && p.color === this.chess.turn()); this.el[k.square].classList.add('chk') }
      if (slide && last && !calm.matches) this.slide(last.from, last.to)
    }
    this.host.setAttribute('aria-label', hide ? 'Hidden chessboard' : 'Chessboard. ' + (say.length <= 12 ? say.join(', ') : 'Move pieces by dragging, tapping, arrow keys and Enter, or type a move in the panel.'))
    this.arrows(arrows); this.paintControl(); this.paintTargets()
  }
  slide(from, to, ms = 190) {
    const p = this.el[to].querySelector('.pc'); if (!p) return
    const a = this.el[from].getBoundingClientRect(), b = this.el[to].getBoundingClientRect()
    p.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' })
  }
  // a move with weight behind it: lift, lunge, land. A captured piece stays until it is hit
  async strike(m, power = 1) {
    const p = this.el[m.to]?.querySelector('.pc'); if (!p) return
    const dropped = this.dropped; this.dropped = false; const mine = m.color === (this.flip ? 'b' : 'w'), foe = m.color === 'w' ? 'b' : 'w'
    if (!this.fx || calm.matches || localCalm()) { if (!dropped) this.slide(m.from, m.to, 130); await wait(dropped ? 0 : 130); this.fx?.impact(m.to, m.captured ? foe : null, power, mine); return }
    let ghost; if (m.captured && !dropped) { p.insertAdjacentHTML('beforebegin', piece(foe, m.captured)); ghost = p.previousElementSibling }
    const a = this.el[m.from].getBoundingClientRect(), b = this.el[m.to].getBoundingClientRect(), x = dropped ? 0 : a.left - b.left, y = dropped ? 0 : a.top - b.top, T = dropped ? 50 : mine ? 130 : 190 // your own move lands almost at once
    p.style.zIndex = 8; p.animate([{ transform: `translate(${x}px,${y}px) scale(${dropped ? 1.35 : 1})` }, { transform: `translate(${x * .88}px,${y * .88}px) scale(1.38)`, offset: .4, easing: 'cubic-bezier(.75,0,1,.6)' }, { transform: 'none' }], { duration: T })
    if (!dropped) this.fx.trail(m.from, m.to, mine)
    await wait(T - 10); ghost?.remove(); p.style.zIndex = ''; this.fx.impact(m.to, m.captured ? foe : null, power, mine)
  }
  // thin lines to every enemy piece you attack; a crosshair on the ones you can win
  paintTargets() {
    if (!this.lines) return; const c = this.tgt && this.chess, me = this.flip ? 'b' : 'w', them = me === 'w' ? 'b' : 'w', V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }; if (!c) { this.lines.innerHTML = ''; return }
    this.lines.innerHTML = c.board().flat().filter(p => p && p.color === them && p.type !== 'k').map(p => {
      const by = c.attackers(p.square, me); if (!by.length) return ''
      const guards = c.attackers(p.square, them).length, low = Math.min(...by.map(s => V[c.get(s).type])), hot = !guards || low < V[p.type], [x, y] = this.xy(p.square)
      return by.map(s => { const [a, b] = this.xy(s), d = Math.hypot(x - a, y - b); return `<line x1="${a}" y1="${b}" x2="${(x - (x - a) / d * .46).toFixed(2)}" y2="${(y - (y - b) / d * .46).toFixed(2)}"${hot ? ' class="hot"' : ''}/>` }).join('') + (hot ? `<g class="aim" transform="translate(${x} ${y})"><circle r=".45"/><path d="M0-.55V-.32M0 .55V.32M-.55 0H-.32M.55 0H.32"/></g>` : '')
    }).join('')
  }
  // a ring that opens on one square: 'ok' or 'no'
  ring(sq, kind) { const r = document.createElement('span'); r.className = 'ring ' + kind; this.el[sq].append(r); setTimeout(() => r.remove(), 900) }
  // the whole board reacts for a moment
  flash(kind) { const c = this.host.parentNode.classList; c.remove('f-ok', 'f-no'); void this.host.offsetWidth; c.add('f-' + kind); setTimeout(() => c.remove('f-' + kind), 700) }
  // light up everything the piece on this square now reaches, nearest squares first
  reach(sq) {
    if (!this.chess) return; const p = this.chess.get(sq); if (!p) return
    const f = F.indexOf(sq[0]), r = +sq[1]
    for (const to in this.el) if (this.chess.attackers(to, p.color).includes(sq)) { const d = Math.max(Math.abs(F.indexOf(to[0]) - f), Math.abs(to[1] - r)); const g = document.createElement('span'); g.className = 'glow'; g.style.animationDelay = calm.matches ? '0ms' : d * 70 + 'ms'; this.el[to].append(g); setTimeout(() => g.remove(), 2600) }
  }
  // light a group of squares until the next position, with a label by the piece
  beam(squares, label, at) {
    squares.forEach((s, i) => { const g = document.createElement('span'); g.className = 'ind'; g.style.animationDelay = calm.matches ? '0ms' : i * 45 + 'ms'; this.el[s].append(g) })
    if (label) { const [x, y] = this.xy(at), e = document.createElement('span'); e.className = 'tagl'; e.textContent = label; e.style.left = Math.min(6.6, Math.max(1.4, x)) / 8 * 100 + '%'; e.style.top = (y < 1.2 ? y + .62 : y - .66) / 8 * 100 + '%'; this.host.append(e) }
  }
  // point at squares or draw arrows without touching the position
  look(...sq) { for (const e of Object.values(this.el)) e.classList.remove('look'); for (const s of sq) this.el[s]?.classList.add('look') }
  // tint each square for the side that controls it
  paintControl() {
    const me = this.flip ? 'b' : 'w', on = this.ctl && this.chess
    for (const sq in this.el) { const n = on ? this.chess.attackers(sq, me).length - this.chess.attackers(sq, me === 'w' ? 'b' : 'w').length : 0; this.el[sq].style.setProperty('--ctl', n ? `rgb(${n > 0 ? '24 88 255' : '255 28 60'} / ${Math.min(.72, .26 + Math.abs(n) * .15)})` : 'transparent') }
  }
  xy(sq) { const f = F.indexOf(sq[0]), r = +sq[1]; return this.flip ? [7.5 - f, r - .5] : [f + .5, 8.5 - r] }
  arrows(list) {
    this.svg.innerHTML = list.map(({ from, to, kind = 'his' }) => {
      const [x1, y1] = this.xy(from), [x2, y2] = this.xy(to), d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d, uy = (y2 - y1) / d
      const ex = x2 - ux * .42, ey = y2 - uy * .42, w = .085, h = .24
      const pt = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`
      return `<polygon class="${kind}" points="${[pt(x1 - uy * w, y1 + ux * w), pt(ex - uy * w, ey + ux * w), pt(ex - uy * h, ey + ux * h), pt(x2 - ux * .08, y2 - uy * .08), pt(ex + uy * h, ey - ux * h), pt(ex + uy * w, ey - ux * w), pt(x1 + uy * w, y1 - ux * w)].join(' ')}"/>`
    }).join('')
  }
  targets(sq) { return this.live && this.chess ? this.chess.moves({ square: sq, verbose: true }) : [] }
  select(sq) {
    for (const e of Object.values(this.el)) e.classList.remove('sel', 'dot', 'cap')
    this.sel = null; if (!sq) return false; const t = this.targets(sq); if (!t.length) return false
    snd('pick'); this.sel = sq; this.el[sq].classList.add('sel'); for (const m of t) this.el[m.to].classList.add(m.captured ? 'cap' : 'dot'); return true
  }
  async go(from, to) {
    const t = this.targets(from).filter(m => m.to === to); if (!t.length) return false
    let m = t[0]; if (t.length > 1) { const p = await this.ask(m.color); if (!p) return true; m = t.find(x => x.promotion === p) }
    this.select(null); this.onMove?.(m); return true
  }
  ask(color) {
    return new Promise(res => {
      this.promo.innerHTML = '<p>Promote to</p>' + ['q', 'r', 'b', 'n'].map(p => `<button type="button" data-p="${p}" aria-label="${PN[p]}">${piece(color, p)}</button>`).join('') + '<button type="button" data-p="">Cancel</button>'
      this.promo.hidden = false; this.promo.querySelector('button').focus()
      this.promo.onclick = e => { const b = e.target.closest('button'); if (b) { this.promo.hidden = true; res(b.dataset.p) } }
    })
  }
  down(e) {
    const sq = e.target.closest('.sq')?.dataset.sq; if (!sq || e.button) return
    this.cursor = sq
    if (this.onPick) return this.onPick(sq)
    if (!this.live) { if (!hurry()) this.onTap?.(); else { let n = 0; const t = setInterval(() => { if (this.live || ++n > 12) { clearInterval(t); if (this.live && !this.sel && Date.now() - (this.freshAt || 0) > 250) this.select(sq) } }, 15) } return } // a tap skips whatever is playing
    if (this.sel && this.sel !== sq && this.targets(this.sel).some(m => m.to === sq)) { this.go(this.sel, sq); return }
    const was = this.sel === sq; if (!this.select(sq)) return
    e.preventDefault(); this.host.focus({ preventScroll: true })
    const pc = this.el[sq].querySelector('.pc'), x0 = e.clientX, y0 = e.clientY; let drag = false
    const mv = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!drag && Math.hypot(dx, dy) < 5) return; drag = true; pc.classList.add('drag'); pc.style.transform = `translate(${dx}px,${dy}px) scale(1.12)` }
    const up = ev => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); pc.classList.remove('drag'); pc.style.transform = ''
      if (drag && ev.type === 'pointerup') { const to = document.elementsFromPoint(ev.clientX, ev.clientY).find(n => n.classList?.contains('sq'))?.dataset.sq; if (to && to !== sq) { this.dropped = this.targets(sq).some(m => m.to === to); this.go(sq, to) } } else if (was) this.select(null)
    }
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  key(e) {
    if (e.target !== this.host) return
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (d) { e.preventDefault(); const s = this.flip ? -1 : 1; const f = Math.max(0, Math.min(7, F.indexOf(this.cursor[0]) + d[0] * s)), r = Math.max(1, Math.min(8, +this.cursor[1] + d[1] * s)); this.el[this.cursor].classList.remove('cur'); this.cursor = F[f] + r; this.el[this.cursor].classList.add('cur') }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (this.onPick) return this.onPick(this.cursor); if (this.sel && this.targets(this.sel).some(m => m.to === this.cursor)) this.go(this.sel, this.cursor); else this.select(this.cursor) }
    else if (e.key === 'Escape') this.select(null)
  }
}
export function typed(fen, text) { // accept "Nf3", "nf3", "e2e4", "0-0"
  const c = new Chess(fen), t = text.trim().replace(/0/g, m => 'O').replace(/[+#!?]/g, ''); if (!t) return null
  const all = c.moves({ verbose: true }), bare = m => m.san.replace(/[+#]/g, '')
  return all.find(m => bare(m) === t) || all.find(m => m.from + m.to + (m.promotion || '') === text.trim().toLowerCase().replace(/[- =]/g, '')) || (x => x.length === 1 ? x[0] : null)(all.filter(m => bare(m).toLowerCase() === t.toLowerCase())) || null
}
