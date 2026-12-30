// Feedback you can see and hear: sounds, the run counter, and the switches under the board.
import * as st from './store.js'
export const wait = ms => new Promise(r => setTimeout(r, ms))
let ac
function tone(f, at, len, type = 'triangle', vol = .09, to = f) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0004, t + len)
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02)
}
export function snd(kind, n = 0) {
  if (st.cur.mute) return
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume()
    if (kind === 'move') tone(190, 0, .07, 'triangle', .13, 120)
    if (kind === 'back') tone(120, 0, .09, 'triangle', .11, 170)
    if (kind === 'no') tone(165, 0, .22, 'sine', .14, 82)
    if (kind === 'ok') { const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(n, 10) - 1] / 12 || 0); tone(f, 0, .16); tone(f * 1.5, .08, .3) } // climbs as your run grows
  } catch { /* no sound here */ }
}
// the run of right first answers, drawn as ten cells under the board
export function chain(ok) {
  const S = st.S_(), c = S.chain ||= { now: 0, best: 0 }
  if (ok !== undefined) { c.now = ok ? c.now + 1 : 0; c.best = Math.max(c.best, c.now); st.save(true) }
  const el = document.querySelector('.chain'); if (!el) return c.now
  const lit = c.now ? (c.now - 1) % 10 + 1 : 0
  el.classList.toggle('hot', c.now >= 10)
  el.innerHTML = `<div class="cells" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < lit ? 'on' : ''}${ok && i === lit - 1 ? ' new' : ''}"></i>`).join('')}</div><p><b>${c.now}</b> in a row <span>best ${c.best}</span></p>`
  return c.now
}
export function controls(board, withChain) {
  const stage = board.host.parentNode, box = document.createElement('div'); box.className = 'under-board'
  box.innerHTML = `${withChain ? '<div class="chain"></div>' : ''}<div class="switches"><button type="button" data-w="ctl" aria-pressed="${!!st.cur.ctl}">Show control</button><button type="button" data-w="snd" aria-pressed="${!st.cur.mute}">Sound</button></div><p class="key" ${st.cur.ctl ? '' : 'hidden'}><i class="k1"></i>your squares <i class="k2"></i>theirs</p>`
  board.host.after(box); board.ctl = !!st.cur.ctl; if (withChain) chain()
  box.onclick = e => {
    const b = e.target.closest('[data-w]'); if (!b) return
    if (b.dataset.w === 'ctl') { st.cur.ctl = board.ctl = !st.cur.ctl; box.querySelector('.key').hidden = !st.cur.ctl; board.paintControl() } else { st.cur.mute = !st.cur.mute; snd('move') }
    b.setAttribute('aria-pressed', b.dataset.w === 'ctl' ? !!st.cur.ctl : !st.cur.mute); st.saveCur()
  }
  return stage
}
// play a move out, let the punishment land, then send everything back
export async function sendBack(board, fens, moves, alive = () => true) {
  // fens[i] is the position before moves[i]
  const last = moves.at(-1); board.flash('no'); board.ring(moves[0].to, 'no'); snd('no')
  await wait(moves.length > 1 ? 380 : 520); if (!alive()) return false
  if (moves.length > 1) { board.set(fens[2], { last, slide: true }); board.ring(last.to, 'no'); snd('move'); await wait(950); if (!alive()) return false }
  for (let i = moves.length - 1; i >= 0; i--) { board.set(fens[i], {}); board.slide(moves[i].to, moves[i].from, 260); snd('back'); await wait(290); if (!alive()) return false }
  return true
}
