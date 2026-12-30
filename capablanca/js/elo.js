// Your training rating. It works like a chess rating: every position has a level, and beating a hard one pays more.
// Losses count for less than wins on purpose, so staying with it moves you up.
import * as st from './store.js'
export const TITLES = [[0, 'Rookie'], [900, 'Street player'], [1050, 'Contender'], [1200, 'Club fighter'], [1400, 'Club champion'], [1600, 'Expert'], [1800, 'Candidate'], [2000, 'Master'], [2250, 'Champion'], [2500, 'Mini Capablanca']]
export const HIM = 2725
export const titleOf = r => TITLES.filter(([x]) => x <= r).at(-1)[1]
export const nextTitle = r => TITLES.find(([x]) => x > r)
const E = () => st.S_().elo ||= { r: 800, n: 0, peak: 800, hist: {}, t: 0 }
export const rating = () => Math.round(E().r)
// how hard is a position? quiet moves are harder than captures; several good moves make it easier
export function levelOf({ his, list, quiz, ply = 20, seen, level }, winp) {
  if (level) return level
  const top = winp(list[0][1]), good = list.filter(x => top - winp(x[1]) <= 3).length, quiet = !/[x+#]/.test(his)
  return Math.max(500, Math.min(2500, 1180 + (quiet ? 170 : -130) + (quiz ? 170 : 0) + Math.min(200, ply * 3) - (good - 1) * 95 - (seen ? 330 : 0)))
}
// past the early titles, copying and turning up are worth little: only solving hard positions moves you
const ease = r => (r < 1500 ? 1 : r < 2000 ? .4 : .2)
export const fmt = d => (d > 0 ? '+' : '') + (Math.abs(d) < 1 ? d.toFixed(1) : Math.round(d))
function move(d) {
  const e = E(), before = titleOf(e.r); e.r = Math.max(400, Math.min(3000, e.r + d)); e.t = Date.now(); e.hist[st.today()] = Math.round(e.r); const keys = Object.keys(e.hist).sort(); while (keys.length > 400) delete e.hist[keys.shift()]
  const up = e.r > e.peak && titleOf(e.r) !== titleOf(e.peak); e.peak = Math.max(e.peak, e.r); st.save(true); chip(d)
  if (up && before !== titleOf(e.r)) promoted(titleOf(e.r)); return d
}
// v: 3 his move, 2 as good, 1 playable, 0 loses ground. conf is the stake
export function rate(level, v, conf = 2, seen = false) {
  const e = E(), k = (e.n < 40 ? 38 : e.n < 200 ? 26 : 18) * [.7, 1, 1.4][conf - 1] * (seen ? .6 : 1), want = 1 / (1 + 10 ** ((level - e.r) / 400)), got = [0, .35, .92, 1][v]; e.n++
  const d = k * (got - want) + (e.n > 1 && !e.hist[st.today()] ? 5 * ease(e.r) : 0); return move(v >= 2 ? Math.max(ease(e.r), d) : Math.min(-ease(e.r), d * .6))
}
export const bump = (n, full) => move(full ? n : n * ease(E().r))
export function rateGame(level, score) { const e = E(), d = 40 * (score - 1 / (1 + 10 ** ((level - e.r) / 400))); return move(score === 1 ? Math.max(6, d) : score ? Math.max(1, d) : Math.min(-2, d * .6)) }
export function chip(d = 0) {
  const el = document.querySelector('#elo'); if (!el) return; const r = rating(), nx = nextTitle(r), lo = TITLES.filter(([x]) => x <= r).at(-1)[0] || 800
  el.innerHTML = `<b>${r.toLocaleString()}</b><span>${titleOf(r)}<i><u style="width:${nx ? Math.max(4, (r - lo) / (nx[0] - lo) * 100) : 100}%"></u></i></span>`
  el.setAttribute('aria-label', `Training rating ${r}, ${titleOf(r)}`)
  if (d) { const p = document.createElement('em'); p.className = d > 0 ? 'up' : 'dn'; p.textContent = fmt(d); el.append(p); el.classList.remove('jump'); void el.offsetWidth; if (d > 0) el.classList.add('jump'); setTimeout(() => p.remove(), 1500) }
}
function promoted(t) {
  document.querySelector('.promoted')?.remove(); const e = document.createElement('div'); e.className = 'promoted'; e.setAttribute('role', 'status'); e.innerHTML = `<p>Promoted</p><strong>${t}</strong>`
  document.body.append(e); import('./fx.js').then(f => f.snd('ko')); setTimeout(() => e.remove(), 1900)
}
