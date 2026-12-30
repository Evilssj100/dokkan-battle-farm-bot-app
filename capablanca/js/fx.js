// Impact: particles, trails, shakes, sounds, and the switches under the board.
import * as st from './store.js'
// every pause in the app goes through wait(), so one tap on the board can end them all
const pend = new Set(); let fast = 0
export const wait = ms => new Promise(r => { const end = () => { clearTimeout(t); pend.delete(end); r() }, t = setTimeout(end, ms < 600 && Date.now() < fast ? 0 : ms); pend.add(end) })
export const hurry = () => { const n = pend.size; if (n) fast = Date.now() + 90; for (const f of [...pend]) f(); return n > 0 } // the short steps that follow are skipped too, explanations are not
const still = matchMedia('(prefers-reduced-motion: reduce)')
export const quietFx = () => still.matches || !!st.cur.calm
const BLUE = '#2f6bff', RED = '#ff2440', WHITE = '#ffffff', INK = '#12080b', M = 70 // canvas margin around the board

let ac, hiss
function tone(f, at, len, type = 'triangle', vol = .09, to = f) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + len)
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02)
}
function noise(at, len, vol, cut) {
  if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at
  s.buffer = hiss; f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(120, t + len)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + len); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random() * .5, len + .02)
}
export function snd(kind, n = 0) {
  if (st.cur.mute) return
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume()
    const up = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.max(0, Math.min(n, 10) - 1)] / 12)
    if (kind === 'move') { noise(0, .06, .16, 1800); tone(150, 0, .09, 'triangle', .14, 80) }
    if (kind === 'cap') { noise(0, .2, .34, 4200); tone(120, 0, .24, 'sine', .3, 42) }
    if (kind === 'pick') tone(420, 0, .035, 'triangle', .05, 520)
    if (kind === 'back') tone(120, 0, .09, 'triangle', .1, 170)
    if (kind === 'no') { noise(0, .16, .2, 900); tone(150, 0, .3, 'sawtooth', .06, 60) }
    if (kind === 'ok') { tone(392 * up, .02, .14, 'square', .035); tone(588 * up, .09, .26, 'triangle', .1) } // climbs with your run
    if (kind === 'crit') { noise(0, .3, .36, 6000); tone(98, 0, .4, 'sine', .32, 38); tone(784, .05, .32, 'square', .04, 1175) }
    if (kind === 'ko') { noise(0, .7, .4, 3000); tone(80, 0, .9, 'sine', .36, 30); for (const [i, f] of [392, 523, 659, 784].entries()) tone(f, .25 + i * .1, .5, 'square', .035) }
    if (kind === 'tick') tone(900, 0, .04, 'square', .03)
  } catch { /* no sound here */ }
}
const buzz = ms => { if (!quietFx() && !st.cur.mute) try { navigator.vibrate?.(ms) } catch { /* not allowed */ } }

// one canvas over the board; it only runs while something is flying
export class Fx {
  constructor(board) { this.b = board; this.P = []; this.cv = document.createElement('canvas'); this.cv.className = 'fxc'; this.cv.setAttribute('aria-hidden', 'true'); board.host.append(this.cv) }
  at(sq) { const [x, y] = this.b.xy(sq), u = this.b.host.clientWidth / 8; return [x * u + M, y * u + M, u] }
  add(p) { this.P.push({ t: 0, ...p }); if (!this.on) { this.on = true; this.size(); this.last = performance.now(); requestAnimationFrame(t => this.frame(t)) } }
  size() { const w = this.b.host.clientWidth + M * 2, d = Math.min(2, devicePixelRatio || 1); if (this.w !== w || this.d !== d) { this.w = w; this.d = d; this.cv.width = this.cv.height = w * d; this.cv.style.width = this.cv.style.height = w + 'px' } }
  frame(now) {
    const dt = Math.min(.04, (now - this.last) / 1000), c = this.cv.getContext('2d'); this.last = now; c.setTransform(this.d, 0, 0, this.d, 0, 0); c.clearRect(0, 0, this.w, this.w)
    this.P = this.P.filter(p => (p.t += dt) < p.life)
    for (const p of this.P) {
      const k = p.t / p.life; c.globalAlpha = Math.max(0, 1 - k * k)
      if (p.kind === 'shard') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.c; c.beginPath(); c.moveTo(-p.s, p.s * .6); c.lineTo(p.s, p.s * .3); c.lineTo(-p.s * .1, -p.s); c.fill(); c.restore() }
      else if (p.kind === 'spark') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .92; p.vy *= .92; c.strokeStyle = p.c; c.lineWidth = p.s; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .05, p.y - p.vy * .05); c.stroke() }
      else if (p.kind === 'ring') { c.strokeStyle = p.c; c.lineWidth = Math.max(1, p.s * (1 - k)); c.beginPath(); c.arc(p.x, p.y, p.r * (1 - (1 - k) ** 3), 0, 7); c.stroke() }
      else if (p.kind === 'trail') { const e = 1 - k, [x1, y1] = [p.x + (p.x2 - p.x) * k * .8, p.y + (p.y2 - p.y) * k * .8], n = Math.hypot(p.x2 - p.x, p.y2 - p.y) || 1, w = p.s * e; c.fillStyle = p.c; c.beginPath(); c.moveTo(x1, y1); c.lineTo(p.x2 - (p.y2 - p.y) / n * w, p.y2 + (p.x2 - p.x) / n * w); c.lineTo(p.x2 + (p.y2 - p.y) / n * w, p.y2 - (p.x2 - p.x) / n * w); c.fill() }
    }
    c.globalAlpha = 1; if (this.P.length) requestAnimationFrame(t => this.frame(t)); else { this.on = false; c.clearRect(0, 0, this.w, this.w) }
  }
  trail(from, to, mine) { if (quietFx()) return; const [x, y, u] = this.at(from), [x2, y2] = this.at(to); this.add({ kind: 'trail', x, y, x2, y2, s: u * .34, c: mine ? BLUE : RED, life: .38 }) }
  // something lands on a square; broken = colour of the piece it smashed
  impact(sq, broken, power = 1, mine = true) {
    snd(broken ? (power > 1.4 ? 'crit' : 'cap') : 'move'); if (quietFx()) return
    const [x, y, u] = this.at(sq), c = mine ? BLUE : RED; this.add({ kind: 'ring', x, y, r: u * (broken ? 1.5 : .8) * power, s: broken ? 9 : 4, c: WHITE, life: .4 })
    if (broken) {
      const col = broken === 'w' ? [WHITE, WHITE, '#c9d2ea', INK] : [INK, INK, '#3b2a30', WHITE]
      for (let i = 0; i < 26 * power; i++) { const a = Math.random() * 6.3, v = (120 + Math.random() * 420) * power; this.add({ kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, a: a, va: (Math.random() - .5) * 22, s: u * (.05 + Math.random() * .11), c: col[i % 4], life: .5 + Math.random() * .5 }) }
      buzz(25 * power)
    }
    if (broken || power > 1.2) for (let i = 0; i < 16 * power; i++) { const a = Math.random() * 6.3, v = 300 + Math.random() * 700; this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 2 + Math.random() * 3, c: i % 3 ? c : WHITE, life: .25 + Math.random() * .25 }) }
    if (broken || power > 1.2) this.shake(power)
  }
  shake(power = 1) { if (quietFx()) return; const a = 5 * power; this.b.host.animate([0, 1, -.8, .6, -.3, 0].map((k, i) => ({ transform: `translate(${k * a}px,${(i % 2 ? -k : k) * a * .6}px) rotate(${k * .5 * power}deg)` })), { duration: 280 }) }
  pop(sq, text, cls = '') { const [x, y] = this.b.xy(sq), e = document.createElement('span'); e.className = 'pop ' + cls; e.textContent = text; e.style.left = Math.min(7.2, Math.max(.8, x)) / 8 * 100 + '%'; e.style.top = Math.max(.9, y) / 8 * 100 + '%'; e.setAttribute('aria-hidden', 'true'); this.b.host.append(e); setTimeout(() => e.remove(), 1100) }
  banner(text, cls = '') { this.b.host.querySelector('.bann')?.remove(); const e = document.createElement('div'); e.className = 'bann ' + cls; e.textContent = text; e.style.fontSize = Math.min(21, 190 / text.length) + 'cqi'; e.setAttribute('aria-hidden', 'true'); this.b.host.append(e); setTimeout(() => e.remove(), cls.includes('ko') ? 1900 : 1000) }
}

// the run of right first answers; the stage heats up with it
export function chain(ok) {
  const S = st.S_(), c = S.chain ||= { now: 0, best: 0 }
  if (ok !== undefined) { c.now = ok ? c.now + 1 : 0; c.best = Math.max(c.best, c.now); st.save(true) }
  document.querySelector('.stage')?.style.setProperty('--heat', Math.min(1, c.now / 8))
  const el = document.querySelector('.chain'); if (!el) return c.now
  const lit = c.now ? (c.now - 1) % 10 + 1 : 0
  el.classList.toggle('hot', c.now >= 10)
  el.innerHTML = `<p><b${ok ? ' class="new"' : ''}>${c.now}</b> hit combo <span>best ${c.best}</span></p><div class="cells" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < lit ? 'on' : ''}${ok && i === lit - 1 ? ' new' : ''}"></i>`).join('')}</div>`
  return c.now
}
const SW = { tgt: ['Targets', () => st.cur.tgt !== false], ctl: ['Control', () => !!st.cur.ctl], snd: ['Sound', () => !st.cur.mute], fx: ['Effects', () => !st.cur.calm] }
export function controls(board, withChain, only) { // only: which switches to offer; without 'tgt' and 'ctl' the board gives nothing away
  const box = document.createElement('div'); box.className = 'under-board'; board.fx = new Fx(board)
  box.innerHTML = withChain ? '<div class="chain"></div>' : ''
  const tools = board.host.closest('.play')?.querySelector('.tools') || (() => { const t = document.createElement('div'); t.className = 'tools'; (board.host.closest('.play') || board.host.parentNode).append(t); return t })()
  tools.insertAdjacentHTML('afterbegin', `<div class="switches" role="group" aria-label="Board view">${Object.entries(SW).filter(([k]) => !only || only.includes(k)).map(([k, [t, on]]) => `<button type="button" data-w="${k}" aria-pressed="${on()}">${t}</button>`).join('')}</div><p class="key"></p>`)
  const sync = () => {
    document.documentElement.classList.toggle('calm', !!st.cur.calm)
    board.ctl = !only && SW.ctl[1](); board.tgt = !only && SW.tgt[1](); for (const b of tools.querySelectorAll('[data-w]')) b.setAttribute('aria-pressed', SW[b.dataset.w][1]())
    tools.querySelector('.key').innerHTML = [board.tgt && 'Lines show what you attack. A crosshair marks a piece you can win or hit hard.', board.ctl && '<i class="k1"></i>your squares <i class="k2"></i>theirs'].filter(Boolean).join(' ')
  }
  if (withChain) board.host.after(box); sync(); if (withChain) chain()
  tools.querySelector('.switches').onclick = e => {
    const k = e.target.closest('[data-w]')?.dataset.w; if (!k) return
    if (k === 'ctl') st.cur.ctl = !st.cur.ctl; if (k === 'tgt') st.cur.tgt = st.cur.tgt === false; if (k === 'snd') { st.cur.mute = !st.cur.mute; snd('move') } if (k === 'fx') st.cur.calm = !st.cur.calm
    sync(); board.paintControl(); board.paintTargets(); st.saveCur()
  }
}
// play a move out, let the counterattack land, then send everything back. fens[i] is the position before moves[i]
export async function sendBack(board, fens, moves, alive = () => true) {
  const last = moves.at(-1); board.flash('no'); board.ring(moves[0].to, 'no'); snd('no')
  await wait(moves.length > 1 ? 110 : 260); if (!alive()) return false
  if (moves.length > 1) { board.set(fens[2], { last }); await board.strike(last, 1.5); if (!alive()) return false; board.fx?.banner('Countered', 'bad'); board.ring(last.to, 'no'); await wait(430); if (!alive()) return false }
  for (let i = moves.length - 1; i >= 0; i--) { board.set(fens[i], {}); board.slide(moves[i].to, moves[i].from, 130); snd('back'); if (i) await wait(110); if (!alive()) return false }
  return true
}
