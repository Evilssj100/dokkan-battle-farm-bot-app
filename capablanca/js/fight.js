// The fight: health bars, damage, knockouts, ranks. And Rush, the fast mode.
import { Chess } from '../vendor/chess.js'
import { $, esc, D, fromKey, st, plural, Board, versus, moveNo, line } from './core.js'
import { controls, snd, wait, quietFx } from './fx.js'
import { winp } from './lens.js'
import { nextStep } from './app.js'
import { rate, levelOf } from './elo.js'

export const rank = pct => (pct >= 75 ? 'S' : pct >= 60 ? 'A' : pct >= 45 ? 'B' : pct >= 30 ? 'C' : 'D')
// moves you were shown first are worth less: the best such a fight can earn is an A
export const shownRank = pct => (pct >= 80 ? 'A' : pct >= 60 ? 'B' : pct >= 40 ? 'C' : 'D')
export const rankOf = r => { const a = r.blind === undefined ? 'D' : rank(r.blind), b = r.blind === undefined || r.best > r.blind ? shownRank(r.best) : 'D', o = 'SABCD'; return o.indexOf(a) < o.indexOf(b) ? a : b }
export const freshFight = n => ({ me: 100, foe: 100, pts: 0, downs: 0, ko: false, n })
export const STAKE = [['Probe', 'guessing', .6], ['Strike', 'fairly sure', 1], ['All in', 'certain', 1.6]]

export class Fight {
  // state is a plain object, so a half-finished fight survives a reload
  constructor(board, foe, state) {
    this.b = board; this.s = state; this.base = 100 / (Math.max(6, state.n) * .6)
    this.el = document.createElement('div'); this.el.className = 'hud'
    this.el.innerHTML = `<div class="me"><b>You</b><span class="hp"><em></em><i></i></span></div><p class="pts" role="status"></p><div class="foe"><b>${esc(foe)}</b><span class="hp"><em></em><i></i></span></div>`
    board.host.before(this.el); this.draw()
  }
  draw() {
    const { me, foe, pts, ko } = this.s
    for (const [k, v] of [['me', me], ['foe', foe]]) { const x = this.el.querySelector('.' + k); for (const i of x.querySelectorAll('i,em')) i.style.width = v + '%'; x.classList.toggle('low', v <= 25); x.querySelector('.hp').setAttribute('aria-label', `${Math.round(v)} percent`) }
    this.el.querySelector('.pts').innerHTML = `<b>${pts.toLocaleString()}</b>${ko ? 'overkill' : 'points'}`
    this.b.host.parentNode.style.setProperty('--split', `${Math.max(12, Math.min(82, 44 + (foe - me) * .42))}%`) // the corner that is winning takes the ground
  }
  jolt(k) { if (!quietFx()) this.el.querySelector('.' + k).animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 220 }) }
  // you land one. first: found at the first try
  hit(sq, { conf = 2, first = true, best = true, shot = false, combo = 0 }) {
    const crit = first && best && (conf === 3 || shot), d = this.base * (first ? STAKE[conf - 1][2] * (best ? 1 : .85) * (1 + Math.min(combo, 10) * .05) : .3)
    this.s.pts += Math.round(d * 25); this.b.fx?.pop(sq, Math.max(1, Math.round(d)), crit ? 'crit' : ''); if (crit) { this.b.fx?.banner('Critical hit', 'quick'); snd('crit') }
    this.damage(d); return crit
  }
  bonus(sq) { const d = this.base * .3; this.s.pts += Math.round(d * 25); this.b.fx?.pop(sq, '+' + Math.max(1, Math.round(d)), 'crit'); this.damage(d) }
  damage(d) {
    this.s.foe = Math.max(0, this.s.foe - d); this.jolt('foe')
    if (!this.s.foe && !this.s.ko) { this.s.ko = true; setTimeout(() => { this.b.fx?.banner('Knockout', 'ko'); snd('ko') }, 650) }
    this.draw(); st.saveCur()
  }
  // you get hit. later misses on the same move cost less
  take(sq, { conf = 2, again = false }) {
    const d = this.base * .8 * (again ? .35 : STAKE[conf - 1][2]); this.s.me = Math.max(0, this.s.me - d); this.b.fx?.pop(sq, Math.max(1, Math.round(d)), 'hurt'); this.jolt('me')
    if (!this.s.me) { this.s.downs++; this.s.me = 60; setTimeout(() => this.b.fx?.banner('Down. Get up', 'bad'), 500) } // learning never stops on a knockdown
    this.draw(); st.saveCur()
  }
  get verdict() { return this.s.ko ? 'Knockout' : this.s.me - this.s.downs * 40 > this.s.foe ? 'Win on points' : 'Not this time' }
}

// ----- Rush: three minutes, three lives, one killer move per position
const TIME = 180, LIVES = 3
export function rush(m) {
  m.innerHTML = '<div class="play rushing"><div class="stage"><div id="bd"></div></div><section class="panel"><p id="stepdone" class="stepdone" hidden></p><div id="ask"></div></section></div>'
  const S = st.S_(), R = S.rush ||= { best: 0, n: 0, t: 0 }, panel = $('#ask', m), b = new Board($('#bd', m), { onMove: x => play(x) }); controls(b, false)
  const hud = document.createElement('div'); hud.className = 'hud clockbar'; b.host.before(hud)
  let left = TIME, lives = LIVES, pts = 0, combo = 0, top = 0, hits = 0, q = null, live = false, on = false, last = Date.now(), pool = [], used = new Set(), miss = [], dead = false
  const mult = () => Math.min(5, 1 + (combo / 3 | 0)), clock = () => `${left / 60 | 0}:${String(Math.floor(left) % 60).padStart(2, '0')}`
  const draw = () => { hud.innerHTML = `<p class="time${left < 20 ? ' low' : ''}" role="timer">${clock()}</p><p class="pts"><b>${pts.toLocaleString()}</b>points</p><p class="lives" aria-label="${plural(lives, 'life').replace('lifes', 'lives')} left">${Array.from({ length: LIVES }, (_, i) => `<i class="${i < lives ? 'on' : ''}"></i>`).join('')}</p>` }
  const side = () => { panel.innerHTML = `<h1><b class="turn ${q.side}"></b>${q.side === 'w' ? 'White' : 'Black'} strikes</h1><p class="mult">x${mult()}</p><p class="soft">${combo ? plural(combo, 'hit') + ' in a row. ' : ''}${combo < 12 ? `${3 - combo % 3} more for x${mult() + 1}.` : 'Maximum power.'}</p>` }
  function build() {
    for (const g of D.games) for (const p of g.quiz) {
      const L = g.a[p], his = g.san[p], hv = winp(L.find(x => x[0] === his)[1]), gap = hv - Math.max(...L.filter(x => x[0] !== his).map(x => winp(x[1])))
      if (/[x+#]/.test(his) || gap > 14) pool.push({ k: `${g.id}:${p}`, gap: gap + (/[x+#]/.test(his) ? 12 : 0) })
    }
    pool.sort((x, y) => y.gap - x.gap)
  }
  function next() {
    if (dead) return; if (lives <= 0 || left <= 0) return over()
    const n = pool.length, lo = Math.min(.75, hits * .035) * n | 0, hi = Math.min(n, lo + Math.max(30, n * .22 | 0)); let k, i = 0
    do { k = pool[lo + (Math.random() * (hi - lo) | 0)].k } while (used.has(k) && ++i < 40); used.add(k); q = fromKey(k); b.host.querySelector('.bann')?.remove()
    b.set(q.fen, { live: true, flip: q.side === 'b', last: q.last, slide: true }); live = true; side()
  }
  async function play(x) {
    if (!live) return; live = false; const best = q.list.find(l => l[0] === q.his)[1], mine = q.list.find(l => l[0] === x.san), ok = x.san === q.his || mine && winp(best) - winp(mine[1]) <= 3, now = q
    const c = new Chess(q.fen); c.move(x.san); b.set(c.fen(), { last: x }); await b.strike(x, ok ? 1.35 : 1); if (dead) return
    st.logAnswer({ v: ok ? (x.san === q.his ? 3 : 2) : 0, conf: 2, tags: q.tags }); rate(levelOf(q, winp), ok ? (x.san === q.his ? 3 : 2) : 0, 1)
    if (ok) { hits++; combo++; top = Math.max(top, combo); const p = 100 * mult(); pts += p; left = Math.min(TIME, left + 2); b.flash('ok'); b.fx.pop(x.to, '+' + p, combo % 3 === 0 ? 'crit' : ''); snd('ok', combo); if (combo % 3 === 0 && combo <= 12) b.fx.banner(`Power x${mult()}`, 'quick'); draw(); side(); await wait(230) }
    else {
      lives--; combo = 0; miss.push(now); st.schedule(st.S_().rev, now.key, false); b.flash('no'); b.ring(x.to, 'no'); snd('no'); b.fx.pop(x.to, 'Miss', 'hurt'); draw(); await wait(200); if (dead) return
      const h = new Chess(now.fen).move(now.his); b.set(now.fen, { arrows: [{ from: h.from, to: h.to, kind: 'his' }] }); panel.innerHTML = `<h1 class="big mv">${esc(now.his)}</h1><p class="lead">That was the strike. Tap the board to go on.</p>`; await wait(1250)
    }
    next()
  }
  function over() {
    if (!on) return; on = false; live = false; q = null; const rec = pts > R.best, r = st.S_().rush ||= {}; r.best = Math.max(R.best || 0, pts); r.n = (r.n || 0) + 1; r.t = Date.now(); st.save()
    b.set(b.fen, {}); b.fx.banner(left <= 0 ? 'Time' : 'Out of lives', 'ko'); snd('ko')
    panel.innerHTML = `<h1 class="big">${pts.toLocaleString()}</h1><p class="lead">${rec ? 'A new record.' : `Your best is ${r.best.toLocaleString()}.`} ${plural(hits, 'hit')}, longest combo ${top}.</p>${miss.length ? `<p>These come back tomorrow in Recall:</p><ul class="gamelist">${miss.map((x, i) => `<li><b>${esc(x.his)}</b><div><button type="button" class="link" data-m="${i}">${esc(versus(x.g))}, ${x.g.year}</button><p>Move ${moveNo(x.ply)} Tap to see it.</p></div></li>`).join('')}</ul>` : ''}<div class="row"><button type="button" class="btn go" id="rgo">Again</button>${nextStep() ? `<a class="quiet" href="#${nextStep().go}">Next: ${nextStep().name}</a>` : ''}</div>`
    $('#rgo', panel).onclick = begin
    panel.onclick = e => { const x = miss[e.target.closest('[data-m]')?.dataset.m]; if (!x) return; const h = new Chess(x.fen).move(x.his); b.set(x.fen, { flip: x.side === 'b', arrows: [{ from: h.from, to: h.to, kind: 'his' }] }) }
  }
  function begin() { panel.onclick = null; left = TIME; lives = LIVES; pts = combo = top = hits = 0; miss = []; on = true; last = Date.now(); if (!pool.length || pool.length < 200) { pool = []; build() } draw(); next() }
  const demo = line(D.by.capablanca || D.games.find(g => g.quiz.length)), p = demo.quiz[0]; b.set(demo.fens[p], { flip: p % 2 === 1 }); draw()
  panel.innerHTML = `<h1 class="big">Rush</h1><p class="lead">Three minutes. Three lives. Every position has one killer move, and he found it.</p><ul class="plain"><li>Each hit adds two seconds.</li><li>Three in a row raises your power, up to x5.</li><li>A miss costs a life and comes back in Recall.</li></ul><p>${R.best ? `Your best: <b>${R.best.toLocaleString()}</b>` : 'No record yet. Set one.'}</p><button type="button" class="btn go" id="rgo">Start the rush</button>`
  $('#rgo', panel).onclick = begin
  const t = setInterval(() => { const n = Date.now(), dt = (n - last) / 1000; last = n; if (!on || document.visibilityState !== 'visible') return; const was = Math.ceil(left); left = Math.max(0, left - Math.min(dt, 1)); if (Math.ceil(left) !== was) { const e = hud.querySelector('.time'); e.textContent = clock(); e.classList.toggle('low', left < 20); if (left < 10) snd('tick') } if (!left && live) over() }, 100)
  return () => { dead = true; on = false; clearInterval(t) }
}
