// Everything the app remembers. Saved in this browser at once, and in the artifact's private
// per-person storage (when the page runs on claude.ai) so it follows you to other devices.
const KEY = 'capablanca.v1', DAY = 864e5
export const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const midnight = days => { const d = new Date(); d.setHours(4, 0, 0, 0); d.setDate(d.getDate() + days); return +d } // "due" flips at 4 am
export const GAPS = [1, 3, 7, 21, 60, 150]
const blank = () => ({
  v: 1, plan: 'hour', prior: 0,
  days: {},      // day -> {n, his, good, conf:{1:[n,ok],..}, ex:[n,ok], time:{area:sec}, skip:[stepIds]}
  habits: {},    // habit -> [asked, found]
  rev: {},       // position key -> {b:box, d:due, t:when}
  own: {},       // positions from your own games: key -> {fen, best, line, from}
  ends: {},      // ending id -> {n:wins, t}
  gym: { snap: 1, blind: 2, words: 8 },
  heart: {},     // game id -> {ply, d, b, t}
  palace: { route: ['Front door', 'Hallway', 'Sofa', 'Kitchen table', 'Sink', 'Stairs', 'Bed', 'Wardrobe', 'Bathroom mirror', 'Window'], list: null, t: 0 },
  cards: {},     // your own flash cards: id -> {q,a,b,d,t,gone}
  journal: {},   // day -> {recall, first, t}
  ratings: {},   // id -> {day, site, r, t, gone}
  chain: { now: 0, best: 0 }, // right first answers in a row
  rush: { best: 0, n: 0, t: 0 },
  elo: { r: 800, n: 0, peak: 800, hist: {}, t: 0 }, // training rating
  spar: { level: 2, w: 0, l: 0, d: 0, t: 0 },
  book: {},      // chapter -> {p: pages done, pass, lock, due, n, ok, seen, fix, t}
  pages: {},     // day -> pages finished
  games: {},     // finished guess-the-move games: id -> {best, n, t}
})
let S = blank(), ref = null, timer = 0, busy = false, dirty = false
export const cur = {}                          // half-finished activities (this browser only)
const listeners = new Set()
export const S_ = () => S
export const onChange = f => listeners.add(f)
export let where = 'this browser'

try { const raw = localStorage.getItem(KEY); if (raw) S = { ...blank(), ...JSON.parse(raw) }; Object.assign(cur, JSON.parse(localStorage.getItem(KEY + '.cur') || '{}')) } catch { /* private mode: keep going in memory */ }

const newest = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (!o[k] || (b[k].t || 0) > (o[k].t || 0)) o[k] = b[k]; return o }
function merge(a, b) {
  const o = { ...blank(), ...a }
  o.days = { ...a.days }
  for (const d in b.days || {}) { const x = a.days?.[d], y = b.days[d]; o.days[d] = !x ? y : (y.n || 0) + sum(y.time) > (x.n || 0) + sum(x.time) ? y : x }
  for (const h of new Set([...Object.keys(a.habits || {}), ...Object.keys(b.habits || {})])) { const x = a.habits?.[h] || [0, 0], y = b.habits?.[h] || [0, 0]; o.habits = { ...o.habits, [h]: y[0] > x[0] ? y : x } }
  for (const k of ['rev', 'own', 'ends', 'heart', 'cards', 'journal', 'ratings', 'games']) o[k] = newest(a[k], b[k])
  for (const k of ['snap', 'blind', 'words']) o.gym = { ...o.gym, [k]: Math.max(a.gym?.[k] || 0, b.gym?.[k] || 0) || blank().gym[k] }
  o.palace = (b.palace?.t || 0) > (a.palace?.t || 0) ? b.palace : a.palace
  o.spar = (b.spar?.t || 0) > (a.spar?.t || 0) ? b.spar : a.spar
  o.chain = { now: a.chain?.now || 0, best: Math.max(a.chain?.best || 0, b.chain?.best || 0) }
  { const x = a.elo || {}, y = b.elo || {}, e = (y.t || 0) > (x.t || 0) ? y : x; o.elo = { ...blank().elo, ...e, peak: Math.max(x.peak || 0, y.peak || 0, 800), hist: { ...x.hist, ...y.hist, ...e.hist } } }
  o.rush = { best: Math.max(a.rush?.best || 0, b.rush?.best || 0), n: Math.max(a.rush?.n || 0, b.rush?.n || 0), t: Math.max(a.rush?.t || 0, b.rush?.t || 0) }
  o.book = {}; for (const k of new Set([...Object.keys(a.book || {}), ...Object.keys(b.book || {})])) { const x = a.book?.[k] || {}, y = b.book?.[k] || {}, e = (y.t || 0) > (x.t || 0) ? y : x; o.book[k] = { ...x, ...y, ...e, p: Math.max(x.p || 0, y.p || 0), lock: Math.max(x.lock || 0, y.lock || 0), pass: Math.min(x.pass || 9e15, y.pass || 9e15) % 9e15, n: Math.max(x.n || 0, y.n || 0), ok: Math.max(x.ok || 0, y.ok || 0) } }
  o.pages = { ...a.pages }; for (const d in b.pages || {}) o.pages[d] = Math.max(o.pages[d] || 0, b.pages[d])
  o.prior = Math.max(a.prior || 0, b.prior || 0)
  return o
}
const sum = o => Object.values(o || {}).reduce((x, y) => x + y, 0)

export function save(quiet) {
  try { localStorage.setItem(KEY, JSON.stringify(S)) } catch { /* full or blocked */ }
  dirty = true; clearTimeout(timer); timer = setTimeout(push, 4000)
  if (!quiet) listeners.forEach(f => f())
}
export function saveCur() { try { localStorage.setItem(KEY + '.cur', JSON.stringify(cur)) } catch { /* ignore */ } }
async function push() {
  if (!ref || busy || !dirty) return
  busy = true; dirty = false
  try {
    const snap = await ref.get()                // never overwrite what another device saved
    if (snap.metadata?.fromCache && !snap.exists) { dirty = true; return }
    if (snap.exists) S = merge(S, JSON.parse(JSON.stringify(snap.data())))
    await ref.set(JSON.parse(JSON.stringify(trim(S))))
    where = self.claude.place || 'your Claude account'
  } catch (e) { if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') { dirty = true; timer = setTimeout(push, 20000 + Math.random() * 9000) } else { ref = null; where = 'this browser' } }
  finally { busy = false }
}
// a stored document may hold 256 KB: drop the oldest mastered reviews and old day detail first
function trim(s) {
  if (JSON.stringify(s).length < 230000) return s
  const c = { ...s, rev: Object.fromEntries(Object.entries(s.rev).sort((a, b) => a[1].b - b[1].b || b[1].t - a[1].t).slice(0, 2500)), own: Object.fromEntries(Object.entries(s.own).sort((a, b) => b[1].t - a[1].t).slice(0, 200)) }
  return c
}
export async function connect() {
  try {
    if (!self.claude?.use) return
    const [db, user] = await Promise.all([self.claude.use('db'), self.claude.use('user')]), id = await user?.id()
    if (!db || !id) return
    const r = db.doc(`data/users/${id}/progress`), snap = await r.get()
    if (snap.exists) S = merge(S, JSON.parse(JSON.stringify(snap.data())))
    ref = r; where = self.claude.place || 'your Claude account'
    if (Object.keys(S.days).length) save(); else listeners.forEach(f => f())
  } catch { /* stay local */ }
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(timer); push() } })

const day = () => S.days[today()] ||= { n: 0, his: 0, good: 0, conf: {}, ex: [0, 0], time: {} }
export const dayOf = d => S.days[d] || { n: 0, his: 0, good: 0, conf: {}, ex: [0, 0], time: {} }
// one answered position. v: 3 his move, 2 as good, 1 playable, 0 loses ground
export function logAnswer({ v, conf, tags }) {
  const d = day(); d.n++; if (v === 3) d.his++; if (v >= 2) d.good++
  if (conf) { const c = d.conf[conf] ||= [0, 0]; c[0]++; if (v >= 2) c[1]++ }
  for (const t of tags || []) { const h = S.habits[t] ||= [0, 0]; h[0]++; if (v >= 2) h[1]++ }
  save()
}
export function logWhy(ok) { const d = day(); d.ex[0]++; if (ok) d.ex[1]++; save() }
export function addTime(area, sec) { const t = day().time; t[area] = (t[area] || 0) + sec; save(true) }
export function schedule(o, k, ok) { const r = o[k] || { b: -1 }; const b = ok ? Math.min((r.b ?? -1) + 1, GAPS.length - 1) : 0; o[k] = { ...r, b, d: midnight(GAPS[b]), t: Date.now() }; save(); return GAPS[b] }
export const due = (o, now = Date.now()) => Object.keys(o).filter(k => !o[k].gone && o[k].d <= now).sort((a, b) => o[a].d - o[b].d)
export const hours = () => S.prior + Object.values(S.days).reduce((x, d) => x + sum(d.time), 0) / 3600
export const minutes = (d, area) => ((S.days[d]?.time?.[area]) || 0) / 60
export function exportText() { return JSON.stringify(S) }
export function importText(t) { const o = JSON.parse(t); if (o?.v !== 1) throw new Error('That is not a backup from this app.'); S = merge(S, o); save() }
export { DAY }
