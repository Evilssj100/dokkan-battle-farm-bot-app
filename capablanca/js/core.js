// Shared pieces: game data, small HTML helpers, and the "what would he play?" question.
import { Chess } from '../vendor/chess.js'
import { Board, typed } from './board.js'
import { scoreMove, warm, toSan } from './engine.js'
import { HABITS, readMove, winp, worstPiece, isEnding, flipped, NAME } from './lens.js'
import * as st from './store.js'
import { snd, chain, controls, sendBack, wait, hurry } from './fx.js'
import { Fight, STAKE } from './fight.js'
import { rate, bump, levelOf, fmt } from './elo.js'
import { ideaOf, mark } from './teach.js'

export const $ = (s, r = document) => r.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const habit = id => HABITS.find(h => h.id === id)
export const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0;[a[i], a[j]] = [a[j], a[i]] } return a }
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
export const colour = c => (c === 'w' ? 'White' : 'Black')
export const D = { games: [], by: {}, endings: [] }
const get = async p => (await fetch(new URL(p, import.meta.url))).json()
const add = list => { for (const g of list) { g.san = g.moves.split(' '); g.notes ||= {}; if (!D.by[g.id]) { D.by[g.id] = g; if (!D.games.includes(g)) D.games.push(g) } } }
export async function loadData() { // the 27 annotated games first, so the board appears at once
  const [g, e] = await Promise.all([get('../data/games.json'), get('../data/endings.json')]); add(g); D.endings = e
}
export const loadRest = () => D.rest ||= get('../data/more.json').then(add).catch(e => { D.rest = null; console.warn('The full collection did not load', e) })
export function line(g) { // positions and moves of a game, worked out once
  if (!g.fens) { const c = new Chess(); g.fens = [c.fen()]; g.mv = g.san.map(s => { const m = c.move(s); g.fens.push(c.fen()); return { from: m.from, to: m.to, san: m.san, captured: m.captured, color: m.color, piece: m.piece } }) }
  return g
}
export const moveNo = ply => `${(ply >> 1) + 1}${ply % 2 ? '...' : '.'}`
export const versus = g => `${g.white} – ${g.black}`
export function item(g, ply) {
  line(g); const thr = g.thr[ply] || ''
  return { key: `${g.id}:${ply}`, g, ply, fen: g.fens[ply], side: ply % 2 ? 'b' : 'w', his: g.san[ply], list: g.a[ply], thr: thr.replace('!', ''), stops: thr[0] === '!' ? thr.slice(1) : null, tags: g.t[ply] || [], note: g.notes[ply], last: g.mv[ply - 1], quiz: g.quiz.includes(ply), him: true }
}
// ----- positions of the book: every legal move is scored in the file, so the verdict is there at once
export const loadBook = () => D.loading ||= get('../data/book.json').then(b => { D.book = b; for (const t in b) b[t].forEach((x, i) => { x.i = i; x.n = b[t].length }) }).catch(e => { D.loading = null; throw e })
export function bookItem(t, x, part = 0) {
  return { key: `@${t}/${x.k}`, theme: t, x, i: x.i, fen: x.f, side: x.f.split(' ')[1], his: x.b, list: [[x.b, x.c]], thr: (x.h || '').replace('!', ''), stops: x.h?.[0] === '!' ? x.h.slice(1) : null, tags: x.g, last: x.l ? { from: x.l.slice(0, 2), to: x.l.slice(2, 4), captured: x.l[4] } : null, him: !x.o, from: x.o === 2 ? 'a training position' : `${x.w}${x.o ? ', played on after they resigned' : ''}`, level: Math.max(500, Math.min(2400, 760 + part * 150 + Math.round(x.i / x.n * 650))), map: x.map ||= new Map(x.m.split('|').map(y => { const [s, l, r] = y.split(' '); return [s, { loss: +l, reply: r ? [r] : [] }] })) }
}
export function fromKey(k) {
  if (!k) return null
  if (k[0] === '@') { const [t, id] = [k.slice(1, k.indexOf('/')), k.slice(k.indexOf('/') + 1)], x = D.book?.[t]?.find(y => y.k === id); return x ? bookItem(t, x) : null }
  const o = st.S_().own[k]; if (o) return { key: k, fen: o.fen, side: o.fen.split(' ')[1], his: o.best, list: o.list, tags: [], from: o.from, him: false }
  const i = k.lastIndexOf(':'), g = D.by[k.slice(0, i)], p = +k.slice(i + 1); return g?.a[p] ? item(g, p) : null
}
const bare = s => s.replace(/[+#]/g, '')
const grade = loss => (loss <= 3 ? 2 : loss <= 8 ? 1 : 0)
export function known(q, san) { if (bare(san) === bare(q.his)) return { v: 3, reply: [] }; const r = q.map?.get(san); return r ? { v: grade(r.loss), reply: r.reply } : null }
async function judge(q, san) {
  const k = known(q, san); if (k) return k
  const his = q.list.find(x => x[0] === q.his)?.[1] ?? q.list[0][1], top = Math.max(q.list[0][1], his), hit = q.list.find(x => x[0] === san)
  const pre = q.warm ? await q.warm.take().catch(() => null) : null, mine = pre?.get(san), reply = mine ? toSan(new Chess(q.fen).fen(), mine.pv, 2).slice(1) : null
  if (hit) { const v = grade(winp(top) - winp(hit[1])); return { v, reply: v ? [] : reply || (await scoreMove(q.fen, san, 9).catch(() => ({ reply: [] }))).reply } }
  // not among the best few: it can be no better than the last of those, and the look-ahead says how much worse
  const floor = winp(top) - winp(q.list.at(-1)[1])
  if (floor > 8 && reply) return { v: 0, reply }
  if (mine && mine.d >= 8) { const ref = Math.max(...[...pre.values()].map(x => x.cp)); return { v: grade(Math.max(floor, winp(ref) - winp(mine.cp))), reply } }
  try { const a = await scoreMove(q.fen, q.his), b = await scoreMove(q.fen, san); return { v: grade(winp(a.cp) - winp(b.cp)), reply: b.reply } }
  catch { return { v: grade(winp(top) - winp(q.list.at(-1)[1]) + 1), reply: [] } }
}

// The heart of the trainer. Predict -> compare -> explain.
export class Ask {
  constructor(boardEl, panel, { next, head = () => '', foe, state }) {
    this.panel = panel; this.next = next; this.head = head; this.conf = 2
    this.board = new Board(boardEl, { onMove: m => this.answer(m.san) }); this.board.onTap = () => { if (this.phase === 'done' && Date.now() - this.at > 250) this.on() } // tap the board to go on
    controls(this.board, true); if (state) this.fight = new Fight(this.board, foe, state)
    panel.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && this[b.dataset.a]) this[b.dataset.a](b) })
    panel.addEventListener('submit', e => { e.preventDefault(); const t = $('#san', panel), m = this.q && this.phase === 'ask' && typed(this.q.fen, t.value); if (m) this.answer(m.san); else $('#sanmsg', panel).textContent = t.value ? 'That is not a legal move here.' : '' })
  }
  show(q) {
    this.q?.warm?.stop(); this.q = q; if (!q.map) q.warm = warm(q.fen); this.phase = 'ask'; this.board.onPick = null; this.idea = null; this.conf = 2; this.tries = 0; this.first = null
    this.board.set(q.fen, { live: true, flip: q.side === 'b', last: q.last, slide: true, fresh: true })
    const end = isEnding(q.fen), who = q.him ? 'Find his strike.' : 'Find the best move.'
    this.panel.innerHTML = `${this.head(q)}
      <h2 class="ask"><b class="turn ${q.side}"></b>${colour(q.side)} to move. ${who}</h2>
      ${q.him ? '' : `<p class="soft">From ${esc(q.from)}.</p>`}
      <p id="say" class="say" role="status"></p>
      <fieldset class="stake"><legend>How sure are you? More risk hits harder, both ways.</legend>${STAKE.map(([t, s, x], i) => `<button type="button" data-a="sure" data-n="${i + 1}" aria-pressed="${i === 1}"><b>${t}</b>${s}<i>x${x}</i></button>`).join('')}</fieldset>
      <form class="type"><label for="san">Move on the board, or type it</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nf3"><button>Play</button></div><p id="sanmsg" class="warn" role="status"></p></form>
      <div class="hints"><p>Scout first. His four questions:</p><ol>${['What does my opponent want?', 'Which of my pieces is worst?', end ? 'Where does my king belong?' : 'Can I trade into something better?', 'What is the simplest good move?'].map((t, i) => `<li><button type="button" data-a="help" data-n="${i}">${t}</button><span role="status"></span></li>`).join('')}</ol></div>
      <button type="button" class="quiet" data-a="give">Show me the move</button>`
    setTimeout(() => { if (this.q === q) this.prep(q) }, 60) // work out the explanation now, not after the move
  }
  sure(b) { this.conf = +b.dataset.n; for (const x of b.parentNode.querySelectorAll('button')) x.setAttribute('aria-pressed', x === b) }
  help(b) {
    const q = this.q, n = +b.dataset.n, out = b.nextElementSibling; let t = ''
    if (n === 0) { const f = q.thr && flipped(q.fen); if (f) try { const m = f.move(q.thr); this.board.arrows([{ from: m.from, to: m.to, kind: 'threat' }]) } catch { /* only legal after a move */ } }
    if (n === 0) t = q.thr ? `If you did nothing, ${esc(q.thr)} would hurt.` : 'Nothing serious right now. You have a free hand.'
    if (n === 1) { const w = worstPiece(q.fen, q.side); if (w && w.moves <= 7) this.board.look(w.square); t = w && w.moves > 7 ? 'None stands out. All your pieces are working.' : w ? `The ${NAME[w.type]} on ${w.square}, with ${w.moves ? plural(w.moves, 'move') : 'no moves'}.` : 'You have too few pieces for this to matter.' }
    if (n === 2) {
      if (isEnding(q.fen)) t = 'Toward the centre, or toward the pawns that will decide the game.'
      else { const c = new Chess(q.fen), v = { n: 3, b: 3, r: 5, q: 9 }, tr = []; const s = [...new Set(c.moves({ verbose: true }).filter(m => m.captured && v[m.captured] && v[m.captured] === v[m.piece]).map(m => (tr.push({ from: m.from, to: m.to, kind: 'mine' }), m.san)))]; this.board.arrows(tr); t = s.length ? `Possible trades: ${s.map(esc).join(', ')}. Who likes the position afterwards?` : 'No even trade is available right now.' }
    }
    if (n === 3) { const m = new Chess(q.fen).moves({ verbose: true }).find(x => x.san === q.his); if (m) this.board.look(m.from); t = m ? `Look at your ${NAME[m.piece]}${m.piece === 'k' || m.piece === 'q' ? '' : ` on ${m.from}`}.` : '' }
    out.innerHTML = t; b.setAttribute('aria-expanded', 'true')
  }
  prep(q) { return q.read ||= (() => { const cp = q.list.find(x => x[0] === q.his)?.[1] ?? 0; return { idea: ideaOf(q), read: readMove(q.fen, q.his, { cp, thr: q.stops }) } })() }
  give() { if (this.phase === 'ask') { if (!this.first) this.log({ v: 0, reply: [] }, 1); this.reveal(null, { v: 0, reply: [] }) } }
  // only the first answer counts for your numbers and for what comes back later
  log(res, conf) { this.first = res; st.logAnswer({ v: res.v, conf, tags: this.q.tags }); this.combo = chain(res.v >= 2); this.delta = rate(levelOf(this.q, winp), res.v, conf, this.q.seen) }
  async answer(san) {
    if (this.phase !== 'ask') return
    this.phase = 'wait'; const q = this.q, c = new Chess(q.fen), m = c.move(san), here = () => this.q === q && this.phase === 'wait' && document.contains(this.board.host)
    this.board.set(c.fen(), { last: m }); const landed = this.board.strike(m)
    const slow = setTimeout(() => this.say('Checking...', ''), 350), [res] = await Promise.all([judge(q, san), landed]); clearTimeout(slow)
    if (!here()) return
    const first = !this.first; if (first) this.log(res, this.conf)
    if (res.v >= 2) { this.fight?.hit(m.to, { conf: this.conf, first, best: res.v === 3, shot: q.tags.includes('shot'), combo: this.combo }); if (!first && this.delta < 0) { const back = -this.delta / 2; bump(back, true); this.delta += back } return this.reveal(san, res) }
    this.tries++; this.fight?.take(m.to, { conf: this.conf, again: !first })
    const path = [m], fens = [q.fen, c.fen()]
    if (res.reply[0]) { path.push(c.move(res.reply[0])); fens.push(c.fen()) }
    const why = res.v === 1 ? `<b>${esc(san)}</b> is playable, but there is something stronger.` : `<b>${esc(san)}</b> ${res.reply[0] ? `runs into <b>${esc(res.reply[0])}</b>.` : 'loses ground.'}`
    this.say(why, 'no')
    if (!await sendBack(this.board, fens, path, here)) return
    if (this.tries >= 3) return this.reveal(null, res)
    // each miss brings a stronger hint
    const his = new Chess(q.fen).move(q.his), two = this.tries === 2
    this.board.set(q.fen, { live: true, last: null, marks: two ? { [his.from]: 'look' } : {} })
    const b = this.panel.querySelector(`[data-a=help][data-n="${two ? 3 : 0}"]`); if (b) this.help(b)
    this.say(`${why} ${two ? 'Last try. The piece to move is glowing.' : 'Try again.'}`, 'no'); this.phase = 'ask'
    const box = $('#san', this.panel); if (box) box.value = ''
  }
  say(t, kind) { const e = $('#say', this.panel); if (e) { e.className = 'say ' + kind; e.innerHTML = t } }
  reveal(san, res) {
    const q = this.q; this.res = this.first
    const him = q.him ? 'He' : 'The engine', after = new Chess(q.fen), hm = after.move(q.his), gm = san && new Chess(q.fen).move(san), hit = san && res.v === 3, { idea, read } = this.prep(q); this.at = Date.now()
    if (hit) { this.board.set(after.fen(), { last: hm }); this.board.flash('ok'); this.board.ring(hm.to, 'ok'); mark(this.board, idea, hm.to); snd('ok', st.S_().chain?.now || 1) }
    else {
      this.board.set(q.fen, { arrows: [...(gm ? [{ from: gm.from, to: gm.to, kind: 'mine' }] : []), { from: hm.from, to: hm.to, kind: 'his' }] })
      if (san) { this.board.flash('ok'); this.board.ring(gm.to, 'ok'); snd('ok', st.S_().chain?.now || 1) }
      setTimeout(() => { if (this.q === q && this.phase !== 'ask' && this.phase !== 'next' && document.contains(this.board.host)) { this.board.set(after.fen(), { last: hm }); this.board.strike(hm).then(() => { if (this.q === q && this.phase !== 'ask') mark(this.board, idea, hm.to) }) } }, san ? 800 : 450)
    }
    const nth = this.tries ? ` on try ${this.tries + 1}` : ''
    const title = !san ? (q.him ? 'This was his move' : 'This was the move') : res.v === 3 ? (nth ? 'Found it' + nth : 'Direct hit') : 'Just as strong' + nth
    const say = !san ? `${him} played <b>${esc(q.his)}</b>.`.replace('The engine played', 'The best move is') : res.v === 3 ? `<b>${esc(q.his)}</b>.` : `You chose <b>${esc(san)}</b>. ${q.him ? 'He played' : 'Best is'} <b>${esc(q.his)}</b>.`
    const tap = hit && idea?.tap?.ok.length ? idea.tap : null, why = q.tags.length && (this.first.v < 3 || q.quiz || q.note || tap && Math.random() < .45)
    this.facts = () => `${q.note ? `<p class="note">${esc(q.note)}</p>` : ''}${read.notes.length ? `<ul class="facts">${read.notes.map(n => `<li>${esc(q.him ? n : n.replace(/^He /, 'It '))}</li>`).join('')}</ul>` : ''}`
    const opts = why ? shuffle([q.tags[0], ...shuffle(HABITS.map(h => h.id).filter(id => !q.tags.includes(id))).slice(0, 2)]) : []
    this.panel.innerHTML = `${this.head(q)}
      <div class="verdict v${san ? res.v : 0}" role="status"><h2>${title}</h2><p>${say} <span class="rt ${this.delta > 0 ? 'up' : 'dn'}">${fmt(this.delta)} rating</span></p></div>
      ${why && tap ? `<div class="why tapit"><h3>Follow up: ${tap.ask}</h3><p class="soft">On the board. Land it for a bonus hit.</p><button type="button" data-a="shown">Show me</button></div>` : why ? `<div class="why"><h3>Follow up: why does ${esc(q.his)} work?</h3><p class="soft">Say it to yourself first. The right idea lands a bonus hit.</p>${opts.map(id => `<button type="button" data-a="because" data-n="${id}">${habit(id).name}</button>`).join('')}</div>` : this.facts()}
      <button type="button" class="go" data-a="on" ${why ? 'hidden' : ''}>Continue</button>`
    if (why && tap) { this.board.set(after.fen(), { last: hm }); this.idea = idea; this.board.onPick = s => this.tapped(s) }
    this.phase = why ? 'why' : 'done'; if (!why) $('.go', this.panel).focus({ preventScroll: true })
    if (hit && !nth && !why && !read.notes.length) { $('.go', this.panel).classList.add('auto'); wait(1200).then(() => { if (this.q === q && document.contains(this.board.host)) this.on() }) } // clean hits keep the pace
  }
  shown() { this.tapped(null) }
  tapped(sq) {
    if (this.phase !== 'why' || !this.idea) return
    const q = this.q, t = this.idea.tap, ok = t.ok.includes(sq), to = new Chess(q.fen).move(q.his).to; this.board.onPick = null; st.logWhy(ok); mark(this.board, this.idea, to)
    if (ok) { this.board.ring(sq, 'ok'); this.fight?.bonus(sq); bump(2); snd('ok', 6) } else if (sq) { this.board.ring(sq, 'no'); snd('no') }
    const id = q.tags[0], w = $('.why', this.panel); w.innerHTML = `<h3>${ok ? 'Right on target' : sq ? 'Not quite' : 'Here it is'}</h3><p>${ok ? t.yes : 'The lit squares show it.'}</p>`
    w.insertAdjacentHTML('afterend', `<div class="because"><p><b>${habit(id).name}.</b> ${habit(id).rule}</p>${this.facts()}</div>`)
    this.idea = null; this.phase = 'done'; const g = $('.go', this.panel); g.hidden = false; g.focus({ preventScroll: true })
  }
  because(b) {
    const q = this.q, id = q.tags[0], ok = q.tags.includes(b.dataset.n); st.logWhy(ok); if (ok) { this.fight?.bonus(new Chess(q.fen).move(q.his).to); bump(2); snd('ok', 5) }
    for (const x of b.parentNode.querySelectorAll('button')) { x.disabled = true; if (q.tags.includes(x.dataset.n)) x.classList.add('yes'); else if (x === b) x.classList.add('no') }
    b.parentNode.insertAdjacentHTML('afterend', `<div class="because"><p><b>${habit(id).name}.</b> ${habit(id).rule}</p>${this.facts()}</div>`)
    this.phase = 'done'; const g = $('.go', this.panel); g.hidden = false; g.focus({ preventScroll: true })
  }
  on() { if (this.phase !== 'done') return; this.phase = 'next'; this.next(this.q, this.res) }
}
export { HABITS, st, Board, typed }
