// Shared pieces: game data, small HTML helpers, and the "what would he play?" question.
import { Chess } from '../vendor/chess.js'
import { Board, typed } from './board.js'
import { scoreMove } from './engine.js'
import { HABITS, readMove, winp, worstPiece, isEnding, NAME } from './lens.js'
import * as st from './store.js'

export const $ = (s, r = document) => r.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const habit = id => HABITS.find(h => h.id === id)
export const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0;[a[i], a[j]] = [a[j], a[i]] } return a }
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
export const colour = c => (c === 'w' ? 'White' : 'Black')
export const D = { games: [], by: {}, endings: [] }
const get = async p => (await fetch(new URL(p, import.meta.url))).json()
export async function loadData() {
  [D.games, D.endings] = await Promise.all([get('../data/games.json'), get('../data/endings.json')])
  for (const g of D.games) { g.san = g.moves.split(' '); D.by[g.id] = g }
}
export function line(g) { // positions and moves of a game, worked out once
  if (!g.fens) { const c = new Chess(); g.fens = [c.fen()]; g.mv = g.san.map(s => { const m = c.move(s); g.fens.push(c.fen()); return { from: m.from, to: m.to, san: m.san, captured: m.captured } }) }
  return g
}
export const moveNo = ply => `${(ply >> 1) + 1}${ply % 2 ? '...' : '.'}`
export const versus = g => `${g.white} – ${g.black}`
export function item(g, ply) {
  line(g); const thr = g.thr[ply] || ''
  return { key: `${g.id}:${ply}`, g, ply, fen: g.fens[ply], side: ply % 2 ? 'b' : 'w', his: g.san[ply], list: g.a[ply], thr: thr.replace('!', ''), stops: thr[0] === '!' ? thr.slice(1) : null, tags: g.t[ply] || [], note: g.notes[ply], last: g.mv[ply - 1], quiz: g.quiz.includes(ply), him: true }
}
export function fromKey(k) {
  if (!k) return null
  const o = st.S_().own[k]; if (o) return { key: k, fen: o.fen, side: o.fen.split(' ')[1], his: o.best, list: o.list, tags: [], from: o.from, him: false }
  const i = k.lastIndexOf(':'), g = D.by[k.slice(0, i)], p = +k.slice(i + 1); return g?.a[p] ? item(g, p) : null
}
const bare = s => s.replace(/[+#]/g, '')
async function judge(q, san) {
  if (bare(san) === bare(q.his)) return { v: 3, reply: [] }
  const his = q.list.find(x => x[0] === q.his)?.[1] ?? q.list[0][1], top = Math.max(q.list[0][1], his), hit = q.list.find(x => x[0] === san)
  const grade = loss => (loss <= 3 ? 2 : loss <= 8 ? 1 : 0)
  if (hit) { const v = grade(winp(top) - winp(hit[1])); return { v, reply: v ? [] : (await scoreMove(q.fen, san, 9).catch(() => ({ reply: [] }))).reply } }
  try { const a = await scoreMove(q.fen, q.his), b = await scoreMove(q.fen, san); return { v: grade(winp(a.cp) - winp(b.cp)), reply: b.reply } }
  catch { return { v: grade(winp(top) - winp(q.list.at(-1)[1]) + 1), reply: [] } }
}

// The heart of the trainer. Predict -> compare -> explain.
export class Ask {
  constructor(boardEl, panel, { next, head = () => '' }) {
    this.panel = panel; this.next = next; this.head = head; this.conf = 2
    this.board = new Board(boardEl, { onMove: m => this.answer(m.san) })
    panel.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && this[b.dataset.a]) this[b.dataset.a](b) })
    panel.addEventListener('submit', e => { e.preventDefault(); const t = $('#san', panel), m = this.q && this.phase === 'ask' && typed(this.q.fen, t.value); if (m) this.answer(m.san); else $('#sanmsg', panel).textContent = t.value ? 'That is not a legal move here.' : '' })
  }
  show(q) {
    this.q = q; this.phase = 'ask'; this.hint = 0; this.conf = 2; this.helped = false
    this.board.set(q.fen, { live: true, flip: q.side === 'b', last: q.last, slide: true })
    const end = isEnding(q.fen), who = q.him ? 'What did he play?' : 'What is the best move?'
    this.panel.innerHTML = `${this.head(q)}
      <h2 class="ask"><b class="turn ${q.side}"></b>${colour(q.side)} to move. ${who}</h2>
      ${q.him ? '' : `<p class="soft">From ${esc(q.from)}.</p>`}
      <fieldset class="seg"><legend>How sure are you?</legend>${['Guessing', 'Fairly sure', 'Certain'].map((t, i) => `<button type="button" data-a="sure" data-n="${i + 1}" aria-pressed="${i === 1}">${t}</button>`).join('')}</fieldset>
      <form class="type"><label for="san">Move on the board, or type it</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nf3"><button>Play</button></div><p id="sanmsg" class="warn" role="status"></p></form>
      <div class="hints"><p>Stuck? Ask his four questions.</p><ol>${['What does my opponent want?', 'Which of my pieces is worst?', end ? 'Where does my king belong?' : 'Can I trade into something better?', 'What is the simplest good move?'].map((t, i) => `<li><button type="button" data-a="help" data-n="${i}">${t}</button><span role="status"></span></li>`).join('')}</ol></div>
      <button type="button" class="quiet" data-a="give">Show me the move</button>`
  }
  sure(b) { this.conf = +b.dataset.n; for (const x of b.parentNode.querySelectorAll('button')) x.setAttribute('aria-pressed', x === b) }
  help(b) {
    const q = this.q, n = +b.dataset.n, out = b.nextElementSibling; let t = ''; this.helped = this.helped || n === 3
    if (n === 0) t = q.thr ? `If you did nothing, ${esc(q.thr)} would hurt.` : 'Nothing serious right now. You have a free hand.'
    if (n === 1) { const w = worstPiece(q.fen, q.side); t = w && w.moves > 7 ? 'None stands out. All your pieces are working.' : w ? `The ${NAME[w.type]} on ${w.square}, with ${w.moves ? plural(w.moves, 'move') : 'no moves'}.` : 'You have too few pieces for this to matter.' }
    if (n === 2) {
      if (isEnding(q.fen)) t = 'Toward the centre, or toward the pawns that will decide the game.'
      else { const c = new Chess(q.fen), v = { n: 3, b: 3, r: 5, q: 9 }; const s = [...new Set(c.moves({ verbose: true }).filter(m => m.captured && v[m.captured] && v[m.captured] === v[m.piece]).map(m => m.san))]; t = s.length ? `Possible trades: ${s.map(esc).join(', ')}. Who likes the position afterwards?` : 'No even trade is available right now.' }
    }
    if (n === 3) { const m = new Chess(q.fen).moves({ verbose: true }).find(x => x.san === q.his); t = m ? `Look at your ${NAME[m.piece]}${m.piece === 'k' || m.piece === 'q' ? '' : ` on ${m.from}`}.` : '' }
    out.innerHTML = t; b.setAttribute('aria-expanded', 'true')
  }
  give() { this.answer(null) }
  async answer(san) {
    if (this.phase !== 'ask') return
    this.phase = 'wait'; const q = this.q, c = new Chess(q.fen)
    if (san) { const m = c.move(san); this.board.set(c.fen(), { flip: q.side === 'b', last: m, slide: true }) }
    const res = san ? (this.panel.insertAdjacentHTML('beforeend', '<p class="soft" id="wait" role="status">Checking...</p>'), await judge(q, san)) : { v: 0, reply: [] }
    if (this.q !== q || this.phase !== 'wait') return
    if (this.helped && res.v === 3) res.v = 3
    this.res = res; this.san = san
    st.logAnswer({ v: res.v, conf: san ? this.conf : 1, tags: q.tags })
    const him = q.him ? 'He' : 'The engine', hm = new Chess(q.fen).move(q.his), gm = san && new Chess(q.fen).move(san)
    this.board.set(q.fen, { flip: q.side === 'b', arrows: [...(gm && res.v < 3 ? [{ from: gm.from, to: gm.to, kind: 'mine' }] : []), { from: hm.from, to: hm.to, kind: 'his' }], last: null })
    const title = !san ? (q.him ? 'This was his move' : 'This was the move') : ['There is better', 'Playable', 'Just as good', q.him ? 'That is his move' : 'That is the move'][res.v]
    const say = !san ? `${him} played <b>${esc(q.his)}</b>.`.replace('The engine played', 'The best move is')
      : res.v === 3 ? `<b>${esc(q.his)}</b>.`
        : `You chose <b>${esc(san)}</b>. ${q.him ? 'He played' : 'Best is'} <b>${esc(q.his)}</b>.` + (res.v === 0 && res.reply.length ? ` Your move allows ${res.reply.slice(0, 2).map(esc).join(' ')}.` : '')
    const cp = q.list.find(x => x[0] === q.his)?.[1] ?? 0, read = readMove(q.fen, q.his, { cp, thr: q.stops })
    const why = q.tags.length && (res.v < 3 || q.quiz || q.note)
    this.ideas = read.notes
    const facts = () => `${q.note ? `<p class="note">${esc(q.note)}</p>` : ''}${read.notes.length ? `<ul class="facts">${read.notes.map(n => `<li>${esc(q.him ? n : n.replace(/^He /, 'It '))}</li>`).join('')}</ul>` : ''}`
    this.facts = facts
    const opts = why ? shuffle([q.tags[0], ...shuffle(HABITS.map(h => h.id).filter(id => !q.tags.includes(id))).slice(0, 2)]) : []
    this.panel.innerHTML = `${this.head(q)}
      <div class="verdict v${res.v}" role="status"><h2>${title}</h2><p>${say}</p></div>
      ${why ? `<div class="why"><h3>Why does ${esc(q.his)} work?</h3><p class="soft">Say it to yourself first, then pick the main idea.</p>${opts.map(id => `<button type="button" data-a="because" data-n="${id}">${habit(id).name}</button>`).join('')}</div>` : facts()}
      <button type="button" class="go" data-a="on" ${why ? 'hidden' : ''}>Continue</button>`
    this.phase = why ? 'why' : 'done'; if (!why) $('.go', this.panel).focus({ preventScroll: true })
  }
  because(b) {
    const q = this.q, id = q.tags[0], ok = q.tags.includes(b.dataset.n); st.logWhy(ok)
    for (const x of b.parentNode.querySelectorAll('button')) { x.disabled = true; if (q.tags.includes(x.dataset.n)) x.classList.add('yes'); else if (x === b) x.classList.add('no') }
    b.parentNode.insertAdjacentHTML('afterend', `<div class="because"><p><b>${habit(id).name}.</b> ${habit(id).rule}</p>${this.facts()}</div>`)
    this.phase = 'done'; const g = $('.go', this.panel); g.hidden = false; g.focus({ preventScroll: true })
  }
  on() { if (this.phase !== 'done') return; this.phase = 'next'; this.next(this.q, this.res) }
}
export { HABITS, st, Board, typed }
