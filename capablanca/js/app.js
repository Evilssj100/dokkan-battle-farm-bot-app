// Router, the one-hour session, and the training clock.
import { $, esc, D, loadData, loadRest, loadBook, fromKey, Ask, st, plural, habit, shuffle, versus, moveNo } from './core.js'
import { loadPieces } from './board.js'
import { cancel, engine } from './engine.js'
import { games, endings, spar } from './play.js'
import { book, bookDue } from './book.js'
import { chip } from './elo.js'
import { rush, freshFight } from './fight.js'
import { memory } from './memory.js'
import { habits, progress, method } from './pages.js'

const PLANS = {
  hour: [
    { id: 'recall', min: 7, name: 'Recall', go: 'today', what: 'Positions you have seen before, from memory.' },
    { id: 'book', min: 20, name: 'Your chapter', go: 'book', what: 'The next pages of the book. Every position answered at once.' },
    { id: 'rest', min: 10, name: 'Corner break', go: 'rest', what: 'Ten quiet minutes away from the screen. This is when it sinks in.' },
    { id: 'play', min: 13, name: 'Play', go: 'games', what: '' },
    { id: 'memory', min: 5, name: 'Memory', go: 'memory', what: 'A different memory exercise each day.' },
    { id: 'reflect', min: 5, name: 'Look back', go: 'reflect', what: 'Write down what you remember, then stop.' }],
  short: [
    { id: 'recall', min: 5, name: 'Recall', go: 'today', what: 'Positions you have seen before.' },
    { id: 'book', min: 11, name: 'Your chapter', go: 'book', what: 'Two or three pages.' },
    { id: 'reflect', min: 4, name: 'Look back', go: 'reflect', what: 'Write down what you remember, then stop.' }],
}
export const plan = () => {
  const p = PLANS[st.S_().plan] || PLANS.hour, turn = [['The fight', 'games', 'Take his side in a real game, round by round.'], ['Sparring', 'spar', 'A game against the engine. Use what the book taught you.'], ['An ending', 'endings', 'Play it out against the engine.']][Math.floor(new Date().setHours(12) / st.DAY) % 3]
  // on your first day there is nothing to recall yet, so the book gets that time
  const old = Object.entries(st.S_().days).some(([d, x]) => d < st.today() && x.n)
  return p.filter(s => old || s.id !== 'recall').map(s => (!old && s.id === 'book' ? { ...s, min: s.min + p[0].min } : s)).map(s => s.id === 'play' ? { ...s, name: turn[0], go: turn[1], what: turn[2], areas: ['games', 'endings', 'spar'] } : s.id === 'recall' && bookDue()[0] ? { ...s, go: `book-${bookDue()[0].id}-keep`, areas: ['recall'] } : { ...s, areas: [s.id] })
}
const spent = s => s.areas.reduce((x, a) => x + st.minutes(st.today(), a), 0)
const skipped = s => st.dayOf(st.today()).skip?.includes(s.id)
const done = s => spent(s) >= s.min - .05 || skipped(s)
export const nextStep = () => plan().find(s => !done(s))

const VIEWS = { book, today, rush, games, endings, spar, memory, habits, progress, method, rest, reflect }
const NAV = [['book', 'Book'], ['today', 'Today'], ['games', 'Fights'], ['rush', 'Rush'], ['endings', 'Endings'], ['spar', 'Spar'], ['memory', 'Memory'], ['progress', 'Progress']]
const AREA = { rush: 'recall', games: 'games', endings: 'endings', spar: 'spar', memory: 'memory', reflect: 'reflect' }
let area = null, leave = null, route = ''
export const setArea = a => { area = a }

function open() {
  const h = location.hash.slice(1); const [name, ...rest] = h.split('-'), r = VIEWS[name] ? name : 'book'
  leave?.(); leave = null; cancel(); area = AREA[r] || null; route = r
  for (const a of document.querySelectorAll('nav a')) a.hash === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')
  $('nav a[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  const m = $('main'); m.innerHTML = ''; m.className = r; document.body.className = 'on-' + r; leave = VIEWS[r](m, rest.join('-')) || null; hour(); scrollTo(0, 0)
}
export const go = h => { if (location.hash === '#' + h) open(); else location.hash = h }

// the hour, drawn to scale
function hour() {
  const p = plan(), n = nextStep(), el = $('#hour'); if (!el) return
  el.innerHTML = `<div class="bar">${p.map(s => { const f = done(s) ? 100 : Math.min(100, spent(s) / s.min * 100); return `<a href="#${s.go}" data-step="${s.id}" style="flex:${s.min}" class="${done(s) ? 'done' : ''} ${n?.id === s.id ? 'now' : ''}" title="${esc(s.what)}"><i style="width:${f}%"></i><span>${s.name}</span><small>${s.min} min</small></a>` }).join('')}</div>
    <p>${n ? `Now: <b>${n.name}</b>, ${Math.max(1, Math.ceil(n.min - spent(n)))} min left` : 'Your hour is done. Stop here and let sleep do the rest.'}</p>`
  const note = $('#stepdone'); if (!note) return
  const here = p.find(s => s.areas.includes(area)); const over = here && done(here) && n && !skipped(here)
  note.hidden = !over; if (over) note.innerHTML = `That is your ${here.min} minutes. Finish this one, then <a class="btn" href="#${n.go}">${n.name}</a>`
}

// ----- Today: the plan, and today's recall positions live on the board
export function recallQueue() {
  const S = st.S_(), dueKeys = st.due(S.rev).filter(fromKey)
  const fresh = shuffle(D.games.filter(g => S.games[g.id]?.n).flatMap(g => g.quiz.map(p => `${g.id}:${p}`)).filter(k => !S.rev[k])) // only from games you have been shown
  return { due: dueKeys, queue: shuffle(dueKeys.slice(0, 12)).concat(fresh.slice(0, Math.max(3, 8 - dueKeys.length))) }
}
function drill(m, keys, { title, sub, finish, schedule = true }) {
  const again = new Set(); let i = 0, ok = 0
  m.insertAdjacentHTML('beforeend', `<div class="play"><div class="stage"><div id="bd"></div></div><section class="panel"><p id="stepdone" class="stepdone" hidden></p><div id="ask"></div></section></div>`)
  const ask = new Ask($('#bd', m), $('#ask', m), {
    foe: title.startsWith('Recall') ? (title.endsWith('due') ? 'Old mistakes' : 'Your memory') : title, state: freshFight(keys.length),
    head: q => `<p class="crumb">${esc(title)} <span>${Math.min(i + 1, keys.length)} of ${keys.length}</span></p>`,
    next: (q, res) => {
      const good = res.v >= 2; if (good && !again.has(q.key)) ok++
      if (schedule && !again.has(q.key)) st.schedule(st.S_().rev, q.key, good)
      if (!good && !again.has(q.key)) { again.add(q.key); keys.push(q.key) } // a second try at the end of the session
      i++; step()
    },
  })
  function step() { const q = fromKey(keys[i]); if (q) return ask.show(q); ask.board.set(ask.board.fen, {}); $('#ask', m).innerHTML = finish(ok, i, again.size); $('.go', m)?.focus({ preventScroll: true }) }
  step(); return ask
}
function today(m) {
  const S = st.S_(), n = nextStep(), first = !Object.keys(S.days).length, { due, queue } = recallQueue(), y = Object.keys(S.journal).filter(d => d < st.today()).sort().at(-1)
  area = n || first ? 'recall' : null
  if (!n && Object.keys(st.dayOf(st.today()).time).length) {
    const d = st.dayOf(st.today())
    m.innerHTML = `<div class="page finish"><h1>Done for today</h1><p class="lead">You worked through ${plural(d.n, 'position')} and matched his move ${plural(d.his, 'time')}. More now would mostly add tiredness. Come back tomorrow.</p>
      <ul class="plain"><li>Take ten quiet minutes before you pick up your phone.</li><li>Sleep on it. That is when today's work settles.</li></ul><p><a class="btn" href="#progress">See your progress</a> <a href="#today" data-more>Train a little more anyway</a></p></div>`
    $('[data-more]', m).onclick = e => { e.preventDefault(); m.innerHTML = ''; area = 'recall'; run() }
    return
  }
  run()
  function run() {
    if (!queue.length) { area = null; m.innerHTML = `<div class="page" style="padding-bottom:0"><h1>Nothing to recall yet</h1><p class="lead">Positions you miss come back here on later days. Today the book gets that time.</p><a class="btn go" href="#book">Open the book</a></div>` } else drill(m, queue, {
      title: due.length ? `Recall: ${plural(due.length, 'position')} due` : 'Recall: positions you have met',
      finish: ok => `<h2>Recall is done</h2><p>You found ${ok} on the first try. The ones you missed come back tomorrow.</p>${nextStep() ? `<a class="btn go" href="#${(nextStep().id === 'recall' ? plan()[1] : nextStep()).go}">Next: ${(nextStep().id === 'recall' ? plan()[1] : nextStep()).name}</a>` : ''}`,
    })
    m.insertAdjacentHTML('beforeend', `<section class="page plan"><h1>${st.S_().plan === 'short' ? 'A short day' : 'One hour, then stop'}</h1>
      ${y && S.journal[y].first ? `<p class="lead">Last time you wrote: <q>${esc(S.journal[y].first)}</q></p>` : ''}
      <ol>${plan().map(s => `<li class="${done(s) ? 'done' : ''}"><b>${s.min}<small> min</small></b><div><a href="#${s.go}">${s.name}</a><p>${s.what}</p></div>${done(s) ? '<span>Done</span>' : `<button type="button" class="quiet" data-skip="${s.id}">Skip</button>`}</li>`).join('')}</ol>
      <p><button type="button" id="planswap" class="quiet">${st.S_().plan === 'short' ? 'Back to the full hour' : 'Tired today? Make it 20 minutes'}</button> <a href="#method">Why it is built this way</a></p></section>`)
    $('#planswap', m).onclick = () => { S.plan = S.plan === 'short' ? 'hour' : 'short'; st.S_().plan = S.plan; st.save(); open() }
    for (const b of m.querySelectorAll('[data-skip]')) b.onclick = () => { const d = st.S_().days[st.today()] ||= { n: 0, his: 0, good: 0, conf: {}, ex: [0, 0], time: {} }; (d.skip ||= []).push(b.dataset.skip); st.save(); open() }
  }
}
export { drill }

function rest(m) {
  const MIN = 10, c = st.cur; let t
  if (c.rest && Date.now() - c.rest > 36e5) c.rest = 0 // a rest left running on another day does not count
  m.innerHTML = `<div class="page rest"><h1>Corner break</h1><p class="lead">Leave the screen. Sit, walk slowly or look out of a window. No phone, no news, no chess videos.</p><p id="clock" role="timer">10:00</p><p><button type="button" class="btn" id="rs">Start the rest</button> <button type="button" class="quiet" id="rx">Skip it</button></p><p class="soft">People who rest quietly after learning tend to forget less than people who go straight to another demanding task.</p></div>`
  const paint = () => {
    const left = c.rest ? Math.max(0, c.rest - Date.now()) : MIN * 6e4; $('#clock', m).textContent = `${left / 6e4 | 0}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`; $('#rs', m).hidden = !!c.rest
    if (c.rest && !left) { c.rest = 0; st.saveCur(); st.addTime('rest', Math.max(0, MIN * 60 - st.minutes(st.today(), 'rest') * 60)); clearInterval(t); const n = nextStep(); m.innerHTML = `<div class="page rest"><h1>Rest is over</h1><p class="lead">Notice what you still remember from your chapter.</p>${n ? `<a class="btn" href="#${n.go}">Next: ${n.name}</a>` : ''}</div>`; hour() }
  }
  $('#rs', m).onclick = () => { c.rest = Date.now() + MIN * 6e4; st.saveCur(); paint() }
  $('#rx', m).onclick = () => { c.rest = 0; const d = st.S_().days[st.today()] ||= { n: 0, his: 0, good: 0, conf: {}, ex: [0, 0], time: {} }; (d.skip ||= []).push('rest'); st.save(); go(nextStep()?.go || 'today') }
  paint(); t = setInterval(paint, 500); return () => clearInterval(t)
}

function reflect(m) {
  const d = st.today(), S = st.S_(), j = S.journal[d] || {}, day = st.dayOf(d)
  m.innerHTML = `<div class="page reflect"><h1>Look back</h1><p id="stepdone" class="stepdone" hidden></p>
    <label for="jr">Without looking, write down what you remember: a position, a move, a reason.</label><textarea id="jr" rows="6">${esc(j.recall)}</textarea>
    <label for="jf">One thing to watch for tomorrow</label><textarea id="jf" rows="2">${esc(j.first)}</textarea>
    <p><button type="button" class="btn" id="js">Finish the hour</button> <span id="jm" class="soft" role="status"></span></p>
    <section id="jc" hidden></section></div>`
  let t; const keep = () => { S.journal[d] = st.S_().journal[d] = { recall: $('#jr', m).value, first: $('#jf', m).value, t: Date.now() }; st.save() }
  $('.reflect', m).addEventListener('input', () => { clearTimeout(t); t = setTimeout(keep, 700) })
  $('#js', m).onclick = () => {
    clearTimeout(t); keep(); const dd = st.S_().days[d] ||= { n: 0, his: 0, good: 0, conf: {}, ex: [0, 0], time: {} }; if (!dd.skip?.includes('reflect')) (dd.skip ||= []).push('reflect'); st.save(); hour()
    const seen = Object.entries(st.S_().rev).filter(([, r]) => st.today(r.t) === d && r.b === 0).map(([k]) => fromKey(k)).filter(q => q?.him).slice(0, 6)
    $('#jm', m).textContent = 'Saved.'; $('#jc', m).hidden = false
    $('#jc', m).innerHTML = `<h2>Now compare</h2>${seen.length ? `<p>These will come back tomorrow:</p><ul class="plain">${seen.map(q => `<li><b>${moveNo(q.ply)} ${esc(q.his)}</b> in ${esc(versus(q.g))}${q.tags[0] ? `, <i>${habit(q.tags[0]).name.toLowerCase()}</i>` : ''}</li>`).join('')}</ul>` : `<p>${day.n ? 'You missed nothing worth repeating today.' : 'You have not trained yet today.'}</p>`}<p><a class="btn" href="#today">Close the day</a></p>`
  }
  return () => { clearTimeout(t); if ($('#jr') && ($('#jr').value || $('#jf').value)) keep() }
}

// ----- clock: counts only while the page is in front and you are using it
let lastTouch = Date.now()
for (const e of ['pointerdown', 'keydown', 'pointermove']) addEventListener(e, () => { lastTouch = Date.now() }, { passive: true })
setInterval(() => { if (area && document.visibilityState === 'visible' && Date.now() - lastTouch < 9e4) { st.addTime(area, 5); hour() } }, 5000)

async function start(prev) {
  document.documentElement.classList.toggle('calm', !!st.cur.calm); chip()
  if (prev?.cur) Object.assign(st.cur, prev.cur)
  $('nav').innerHTML = NAV.map(([h, t]) => `<a href="#${h}">${t}</a>`).join('')
  try { await Promise.all([loadPieces(), loadData()]) } catch (e) { $('main').innerHTML = '<div class="page"><h1>The games did not load</h1><p>Check your connection and reload the page.</p></div>'; console.error(e); return }
  // wait for the full collection only when something on screen needs it
  const S = st.S_(), bk = loadBook(); if (st.due(S.rev).some(k => k[0] === '@') || st.cur.run) await bk.catch(() => {})
  const need = [...st.due(S.rev).filter(k => !S.own[k] && k[0] !== '@').map(k => k.slice(0, k.lastIndexOf(':'))), st.cur.guess?.id, location.hash.split('-')[2]].some(id => id && !D.by[id])
  const rest = loadRest(); if (need) await rest; else rest.then(() => { if (location.hash === '#games') open() })
  addEventListener('hashchange', open); open()
  st.connect().then(() => { hour(); chip(); if (['progress', 'habits'].includes(route) || location.hash.length < 2 || location.hash === '#book') open() })
}
self.claude?.hot?.snapshot?.(() => ({ cur: st.cur }))
self.claude?.hot?.ready ? self.claude.hot.ready(start) : start(self.claude?.hot?.data)
