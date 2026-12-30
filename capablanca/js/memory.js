// Memory: rebuild a position, follow moves with the board hidden, learn a game by heart, a word route, your own cards.
import { Chess } from '../vendor/chess.js'
import { $, esc, D, line, st, plural, shuffle, versus, moveNo, Board, typed } from './core.js'
import { piece } from './board.js'
import { sendBack, snd } from './fx.js'

const KINDS = [
  { id: 'snapshot', name: 'Snapshot', what: 'See a position for a few seconds, then rebuild it. Strong players do this by seeing groups, not single pieces.' },
  { id: 'blindfold', name: 'Blindfold', what: 'Read the moves, picture the board, then point to where a piece stands.' },
  { id: 'heart', name: 'By heart', what: 'Learn one of his games until you can play it from memory.' },
  { id: 'route', name: 'Word route', what: 'Place words along a walk through your home. It is the method memory champions use.' },
  { id: 'cards', name: 'Your cards', what: 'Anything else you want to learn, on the same schedule as the chess.' }]
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const pick = a => a[Math.random() * a.length | 0]

export function memory(m, sub) {
  const k = KINDS.find(x => x.id === sub); if (k) return ({ snapshot, blindfold, heart, route, cards })[k.id](m)
  const S = st.S_(), due = { heart: st.due(S.heart).length, cards: st.due(S.cards).length, route: S.palace.list && S.palace.list.d <= Date.now() ? 1 : 0 }
  const day = Math.floor(Date.now() / st.DAY), pickd = due.route ? 'route' : due.heart ? 'heart' : ['snapshot', 'blindfold', 'heart', 'route'][day % 4], p = KINDS.find(x => x.id === pickd)
  m.innerHTML = `<div class="page"><h1>Memory</h1><p class="lead">One exercise a day is enough. The first three build chess memory. The last two teach skills you can use for anything.</p><p><a class="btn" href="#memory-${p.id}">Today: ${p.name}</a></p>
    <ul class="gamelist">${KINDS.map(x => `<li><div><a href="#memory-${x.id}">${x.name}</a><p>${x.what}</p></div>${due[x.id] ? `<span>${due[x.id]} due</span>` : x.id === 'snapshot' ? `<span>Level ${S.gym.snap}</span>` : x.id === 'blindfold' ? `<span>${S.gym.blind} moves ahead</span>` : x.id === 'route' ? `<span>${S.gym.words} words</span>` : ''}</li>`).join('')}</ul></div>`
}
const shell = m => { m.innerHTML = `<div class="play"><div class="stage"><div id="bd"></div><div id="tray"></div></div><section class="panel"><p id="stepdone" class="stepdone" hidden></p><div id="ask"></div></section></div>`; return [$('#bd', m), $('#ask', m)] }
const back = '<a class="quiet" href="#memory">All exercises</a>'

const SNAP = [[5, 15], [8, 15], [11, 15], [14, 15], [18, 15], [22, 14], [26, 12], [32, 10], [32, 7], [32, 5]]
function snapshot(m) {
  const [bd, panel] = shell(m), b = new Board(bd, { onPick: sq => place(sq) }); let t, truth, mine = {}, tool = 'wp', on = false
  const S = () => st.S_().gym, map = fen => Object.fromEntries(new Chess(fen, { skipValidation: true }).board().flat().filter(Boolean).map(p => [p.square, p.color + p.type]))
  function round() {
    clearInterval(t); on = false; $('#tray', m).innerHTML = ''
    const [max, sec] = SNAP[S().snap - 1], pool = []
    for (let k = 0; k < 40 && pool.length < 60; k++) for (const f of line(pick(D.games)).fens.slice(10)) { const n = f.split(' ')[0].replace(/[^a-z]/gi, '').length; if (n <= max && n > max - 7) pool.push(f) }
    const fen = pool.length ? pick(pool) : '8/5pk1/6p1/8/P7/6P1/5PK1/8 w - - 0 1'; truth = map(fen); mine = {}; b.set(fen, {})
    let left = sec; panel.innerHTML = `<p class="crumb">Snapshot <span>Level ${S().snap} of ${SNAP.length}</span></p><h1>Look for groups</h1><p>The castled king with its pawns. The pawn chain. The pieces that work together. Name each group to yourself.</p><p class="count" role="timer">${left}</p><button type="button" class="btn go" id="hide">I have it</button> ${back}`
    $('#hide', m).onclick = build; t = setInterval(() => { left--; const c = $('.count', panel); if (c) c.textContent = left; if (left <= 0) build() }, 1000)
  }
  function build() {
    clearInterval(t); on = true; paint()
    $('#tray', m).innerHTML = `<div class="tray" role="group" aria-label="Pieces">${['w', 'b'].map(c => 'kqrbnp'.split('').map(p => `<button type="button" data-t="${c + p}" aria-pressed="${tool === c + p}" aria-label="${c === 'w' ? 'White' : 'Black'} ${PN[p]}">${piece(c, p)}</button>`).join('')).join('')}</div>`
    $('#tray', m).onclick = e => { const x = e.target.closest('[data-t]'); if (!x) return; tool = x.dataset.t; for (const y of $('#tray', m).querySelectorAll('button')) y.setAttribute('aria-pressed', y === x) }
    panel.innerHTML = `<p class="crumb">Snapshot <span>Level ${S().snap}</span></p><h1>Now rebuild it</h1><p>Choose a piece under the board, then tap its squares. Tap again to remove it.</p><p>There were ${Object.keys(truth).length} pieces.</p><button type="button" class="btn go" id="chk">Check</button>`
    $('#chk', m).onclick = check
  }
  const toFen = x => { let o = ''; for (let r = 8; r; r--) { let e = 0; for (const f of 'abcdefgh') { const p = x[f + r]; if (!p) e++; else { o += (e || '') + (p[0] === 'w' ? p[1].toUpperCase() : p[1]); e = 0 } } o += (e || '') + (r > 1 ? '/' : '') } return o + ' w - - 0 1' }
  const paint = marks => b.set(toFen(mine), { marks })
  function place(sq) { if (!on) return; if (mine[sq] === tool) delete mine[sq]; else mine[sq] = tool; paint() }
  function check() {
    on = false; $('#tray', m).innerHTML = ''; const marks = {}; let ok = 0, extra = 0
    for (const s in truth) if (mine[s] === truth[s]) { ok++; marks[s] = 'good' } else marks[s] = 'miss'
    for (const s in mine) if (!truth[s]) extra++
    const n = Object.keys(truth).length, pct = Math.max(0, Math.round((ok - extra / 2) / n * 100)), up = pct >= 80, down = pct < 45
    const g = S(); if (up && g.snap < SNAP.length) g.snap++; if (down && g.snap > 1) g.snap--; st.save()
    b.set(toFen(truth), { marks }); panel.innerHTML = `<p class="crumb">Snapshot</p><h1>${pct}%</h1><p>${ok} of ${n} pieces in the right place${extra ? `, and ${extra} that ${extra === 1 ? 'was' : 'were'} not there` : ''}. The board shows the real position. The marked squares are the ones you missed.</p><p>${up ? 'Next one is harder.' : down ? 'Next one is a little easier.' : 'Same level again.'}</p><button type="button" class="btn go" id="nx">Another</button> ${back}`
    $('#nx', m).onclick = round
  }
  round(); return () => clearInterval(t)
}

function blindfold(m) {
  const [bd, panel] = shell(m), b = new Board(bd, { onPick: sq => answer(sq) }); let q = null, left = 0, right = 0, c, qs
  function round() {
    const n = st.S_().gym.blind, g = line(pick(D.games)), s = 6 + (Math.random() * Math.max(1, g.san.length - n - 8) | 0), at = Math.min(s, g.san.length - n - 1)
    b.set(g.fens[at], { flip: false, last: g.mv[at - 1] }); q = null; c = new Chess(g.fens[at + n])
    panel.innerHTML = `<p class="crumb">Blindfold <span>${n} moves ahead</span></p><h1>Start here</h1><p>Study the position. Then the board goes empty and you follow the moves in your head.</p><button type="button" class="btn go" id="ready">Hide the board</button> ${back}`
    $('#ready', m).onclick = () => {
      b.set(g.fens[at], { hide: true }); const one = {}; for (const p of c.board().flat()) if (p) (one[p.color + p.type] ||= []).push(p.square)
      const moved = new Set(g.mv.slice(at, at + n).map(x => x.to)), single = Object.entries(one).filter(([, v]) => v.length === 1).map(([k, v]) => ({ k, sq: v[0], hot: moved.has(v[0]) }))
      qs = shuffle(single).sort((x, y) => y.hot - x.hot).slice(0, 3); left = qs.length; right = 0
      ask(g.san.slice(at, at + n).map((x, i) => ((at + i) % 2 === 0 || i === 0 ? moveNo(at + i) + ' ' : '') + x).join(' '), g)
    }
  }
  let moves = '', game
  function ask(t, g) {
    if (t) { moves = t; game = g } q = qs[qs.length - left]
    if (!left) return done()
    panel.innerHTML = `<p class="crumb">Blindfold <span>${right} right</span></p><p class="readout">${esc(moves)}</p><h2 role="status">Tap the square of the ${q.k[0] === 'w' ? 'white' : 'black'} ${PN[q.k[1]]}</h2>`
  }
  function answer(sq) {
    if (!q) return; const ok = sq === q.sq, now = q; q = null; if (ok) right++; left--
    b.el[now.sq].insertAdjacentHTML('beforeend', piece(now.k[0], now.k[1])); b.el[now.sq].classList.add('good'); if (!ok) b.el[sq].classList.add('miss')
    $('h2', panel).textContent = ok ? `Yes, ${now.sq}` : `It stands on ${now.sq}`; setTimeout(() => document.contains(bd) && ask(), 1100)
  }
  function done() {
    const g = st.S_().gym, all = right === qs.length; if (all) g.blind = Math.min(16, g.blind + 1); else if (right === 0 && g.blind > 1) g.blind--; st.save(); b.set(c.fen(), {})
    panel.innerHTML = `<p class="crumb">Blindfold</p><h1>${right} of ${qs.length}</h1><p class="readout">${esc(moves)}</p><p>From ${esc(versus(game))}, ${game.year}. ${all ? 'One more move next time.' : 'Play the moves through once more in your head and check them against the board.'}</p><button type="button" class="btn go" id="nx">Another</button> ${back}`
    $('#nx', m).onclick = round
  }
  round()
}

function heart(m) {
  const S = st.S_(), [bd, panel] = shell(m), CH = 6; let g, p, upto, slips, mode = 'pick', timer, again = false
  const b = new Board(bd, { onMove: x => play(x.san) })
  const dueId = st.due(S.heart).find(id => D.by[id]), going = Object.keys(S.heart).filter(id => D.by[id]), short = [...D.games].filter(x => x.title).sort((a, z) => a.san.length - z.san.length)
  panel.innerHTML = `<h1>Learn a game by heart</h1><p>${CH / 2} full moves at a time. Watch them, then play both sides from memory. Say why each move is played. Reasons are what make it stick.</p><label for="hg">Game</label><select id="hg">${[...going.map(i => D.by[i]), ...short.filter(x => !going.includes(x.id))].slice(0, 60).map(x => `<option value="${x.id}" ${x.id === dueId ? 'selected' : ''}>${esc(x.title || versus(x))} (${Math.ceil(x.san.length / 2)} moves${S.heart[x.id] ? `, ${Math.floor(S.heart[x.id].ply / 2)} known` : ''})</option>`).join('')}</select><p><button type="button" class="btn go" id="hs">Start</button> ${back}</p>`
  b.set(new Chess().fen(), {}); $('#hs', m).onclick = () => { g = line(D.by[$('#hg', m).value]); const h = S.heart[g.id]; h?.ply ? recall(h.ply) : learn(0) }
  function learn(from) { // show the next few moves
    mode = 'watch'; let i = from; upto = Math.min(g.san.length, from + CH); b.set(g.fens[from], { flip: g.side === 'b' })
    const head = () => `<p class="crumb">${esc(g.title || versus(g))} <span>${Math.floor(from / 2)} of ${Math.ceil(g.san.length / 2)} known</span></p>`
    const tick = () => { i++; b.set(g.fens[i], { flip: g.side === 'b', last: g.mv[i - 1], slide: true }); $('#hl', panel).textContent = g.san.slice(from, i).map((s, k) => ((from + k) % 2 === 0 ? moveNo(from + k) + ' ' : '') + s).join(' '); $('#hn', panel).textContent = g.notes[i - 1] || ''; if (i >= upto) { $('#hb', panel).textContent = 'Now play it from memory'; $('#hb', panel).onclick = () => recall(upto) } }
    panel.innerHTML = `${head()}<h1>Watch and explain</h1><p id="hl" class="readout"></p><p id="hn" class="note"></p><button type="button" class="btn go" id="hb">Next move</button>`; $('#hb', panel).onclick = tick
  }
  function recall(n) { mode = 'recall'; p = 0; slips = 0; upto = n; if (n > CH * 2 && n % (CH * 3) !== 0) p = 0; ask() }
  function ask(msg = '') {
    if (p >= upto) return done()
    b.set(g.fens[p], { flip: g.side === 'b', live: true, last: g.mv[p - 1], slide: true })
    panel.innerHTML = `<p class="crumb">${esc(g.title || versus(g))} <span>${p} of ${upto} half-moves</span></p><h1>${p % 2 ? 'Black' : 'White'} plays?</h1><p role="status">${msg}</p><form class="type"><label for="san">Move on the board, or type it</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Play</button></div></form><button type="button" class="quiet" id="hx">I forgot</button>`
    $('#hx', panel).onclick = () => play(null); $('form', panel).onsubmit = e => { e.preventDefault(); const t = typed(g.fens[p], $('#san', panel).value); if (t) play(t.san) }
  }
  async function play(san) {
    if (mode !== 'recall') return
    if (san === g.san[p]) { p++; again = false; snd('ok', Math.min(9, p)); return ask('Right.') }
    if (san && !again) { // one more try before the answer
      again = true; slips++; mode = 'back'; const c = new Chess(g.fens[p]), m = c.move(san), at = p
      b.set(c.fen(), { last: m, slide: true }); if (!await sendBack(b, [g.fens[p], c.fen()], [m], () => document.contains(bd) && p === at)) return
      mode = 'recall'; return ask(`Not ${esc(san)}. Try once more.`)
    }
    if (!again) slips++; again = false; const x = g.mv[p]; b.set(g.fens[p], { flip: g.side === 'b', arrows: [{ ...x, kind: 'his' }] }); panel.querySelector('[role=status]').innerHTML = `It was <b>${esc(g.san[p])}</b>. ${esc(g.notes[p] || '')}`
    clearTimeout(timer); timer = setTimeout(() => { if (document.contains(bd)) { p++; ask() } }, 1900)
  }
  function done() {
    const ok = slips <= Math.floor(upto / 12), H = st.S_().heart; H[g.id] = { ...(H[g.id] || {}), ply: ok ? upto : Math.max(0, H[g.id]?.ply && H[g.id].ply < upto ? H[g.id].ply : upto - CH) }; const gap = st.schedule(H, g.id, ok), all = upto >= g.san.length
    panel.innerHTML = `<h1>${ok ? (all ? 'You know the whole game' : 'It is in') : 'Nearly'}</h1><p>${slips ? `${plural(slips, 'slip')} in ${upto} half-moves.` : `${upto} half-moves without a slip.`} You will be asked again in ${plural(gap, 'day')}.</p>${ok && !all ? '<button type="button" class="btn go" id="hm">Learn the next moves</button>' : !ok ? '<button type="button" class="btn go" id="hr">Try again</button>' : ''} ${back}`
    if ($('#hm', panel)) $('#hm', panel).onclick = () => learn(upto); if ($('#hr', panel)) $('#hr', panel).onclick = () => recall(upto)
  }
  return () => clearTimeout(timer)
}

const WORDS = 'anchor apple arrow balloon basket bell bicycle blanket bottle bridge broom bucket butterfly cactus camera candle carpet castle chain cherry clock cloud coconut compass crown curtain dolphin donkey drum eagle elephant envelope feather fence flute fountain giraffe glove goat guitar hammer harp helmet honey horse iceberg jacket jar kettle kite ladder lamp lemon lighthouse lion lobster magnet mango map mask mirror moon motorbike mountain mushroom necklace needle octopus onion orange owl paintbrush parrot peach peacock pencil piano pillow pineapple pirate pumpkin rabbit rainbow ribbon ring robot rocket rope saddle sandwich scarf scissors shark ship snail snowman spider spoon stamp statue suitcase sunflower sword teapot telescope tent tiger tomato torch tractor train trumpet turtle umbrella vase violin volcano wagon walnut watch whale wheel whistle window windmill zebra'.split(' ')
function route(m) {
  const S = st.S_(), P = S.palace; const save = () => { P.t = Date.now(); st.S_().palace = P; st.save() }; let t
  m.innerHTML = '<div class="page route"><p id="stepdone" class="stepdone" hidden></p><div id="rt"></div></div>'; const el = $('#rt', m)
  if (P.list) return recall(); setup()
  function setup() {
    const n = S.gym.words
    el.innerHTML = `<h1>Word route</h1><p class="lead">You will place ${n} words along a walk through your home, one or two at each stop. Make every picture odd, large and moving.</p><label for="rr">Your route, one stop per line</label><textarea id="rr" rows="10">${esc(P.route.join('\n'))}</textarea><p><button type="button" class="btn go" id="rg">Walk the route with ${n} words</button> ${back}</p>`
    $('#rg', el).onclick = () => { P.route = $('#rr', el).value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40); if (P.route.length < 3) P.route = ['Front door', 'Hallway', 'Sofa', 'Kitchen table', 'Sink']; save(); walk(shuffle(WORDS).slice(0, n)) }
  }
  function walk(w) {
    let i = 0; const stop = k => P.route[Math.floor(k * P.route.length / w.length) % P.route.length]
    const show = () => { if (i >= w.length) { P.list = { w, d: Date.now() + 3 * 6e4, n: 0 }; save(); el.innerHTML = `<h1>Do something else for a moment</h1><p class="lead">Play a few chess positions, then come back. Recalling after a gap is what builds the memory.</p><p><a class="btn" href="#today">Do some positions</a> <button type="button" class="quiet" id="rn">Recall now</button></p>`; $('#rn', el).onclick = recall; return }
      el.innerHTML = `<p class="crumb">Word route <span>${i + 1} of ${w.length}</span></p><p class="soft">${esc(stop(i))}</p><p class="word">${w[i]}</p><p>See it there. Make it do something you could not forget.</p><button type="button" class="btn go" id="rw">Next stop</button>`; $('#rw', el).onclick = () => { i++; show() }; $('#rw', el).focus({ preventScroll: true }) }
    show()
  }
  function recall() {
    const L = P.list, wait = L.d - Date.now()
    el.innerHTML = `<h1>Walk it again</h1><p class="lead">${wait > 0 ? 'It is a little early, which makes it easier. You can still try now.' : 'Go stop by stop and write the words in order.'}</p><label for="ra">Words, separated by spaces or lines</label><textarea id="ra" rows="7" autocapitalize="off"></textarea><p><button type="button" class="btn go" id="rc">Check</button> <button type="button" class="quiet" id="rz">New words</button> ${back}</p>`
    $('#rz', el).onclick = () => { P.list = null; save(); setup() }
    $('#rc', el).onclick = () => {
      const said = $('#ra', el).value.toLowerCase().split(/[^a-z]+/).filter(Boolean), ok = L.w.filter(x => said.includes(x)), order = L.w.filter((x, i) => said[i] === x).length, pct = ok.length / L.w.length
      const G = st.S_().gym; let msg
      if (L.n === 0) { if (pct >= .85) G.words = Math.min(60, L.w.length + 2); else if (pct < .5) G.words = Math.max(5, L.w.length - 2); L.n = 1; const d = new Date(); d.setHours(4, 0, 0, 0); d.setDate(d.getDate() + 1); L.d = +d; msg = 'You will be asked for the same words tomorrow, without another look.' } else { P.list = null; msg = 'That was the next-day test. Time for a new list.' } save()
      el.innerHTML = `<h1>${ok.length} of ${L.w.length}</h1><p class="lead">${order} in the exact place. ${msg}</p><ul class="wl">${L.w.map(x => `<li class="${ok.includes(x) ? 'yes' : 'no'}">${x}</li>`).join('')}</ul><p>${back}</p>`
    }
  }
}

function cards(m) {
  const S = st.S_(); m.innerHTML = '<div class="page"><p id="stepdone" class="stepdone" hidden></p><div id="cd"></div></div>'; const el = $('#cd', m)
  const list = () => Object.entries(S.cards).filter(([, c]) => !c.gone)
  function home() {
    const d = st.due(S.cards)
    el.innerHTML = `<h1>Your cards</h1><p class="lead">A language, names, work, exams. Ask yourself first, then look. The gaps grow as you get them right.</p>${d.length ? `<p><button type="button" class="btn go" id="cg">Review ${plural(d.length, 'card')}</button></p>` : list().length ? '<p class="soft">Nothing is due right now.</p>' : ''}
      <form id="cf"><label for="cq">Question</label><input id="cq" required maxlength="300"><label for="ca">Answer</label><input id="ca" required maxlength="600"><button class="btn">Add card</button></form>
      <ul class="gamelist">${list().sort((a, b) => b[1].t - a[1].t).slice(0, 100).map(([id, c]) => `<li><div><b>${esc(c.q)}</b><p>${esc(c.a)}</p></div><button type="button" class="quiet" data-del="${id}">Remove</button></li>`).join('')}</ul><p>${back}</p>`
    $('#cf', el).onsubmit = e => { e.preventDefault(); const id = Date.now().toString(36); S.cards[id] = { q: $('#cq', el).value.trim(), a: $('#ca', el).value.trim(), b: -1, d: Date.now(), t: Date.now() }; st.save(); home(); $('#cq', el).focus() }
    if ($('#cg', el)) $('#cg', el).onclick = () => run(shuffle(st.due(S.cards)))
    el.onclick = e => { const k = e.target.closest('[data-del]')?.dataset.del; if (k) { S.cards[k] = { gone: 1, t: Date.now() }; st.save(); home() } }
  }
  function run(k) {
    if (!k.length) return home(); const c = S.cards[k[0]]
    el.innerHTML = `<p class="crumb">Your cards <span>${k.length} left</span></p><h1>${esc(c.q)}</h1><p class="soft">Answer out loud or in your head first.</p><button type="button" class="btn go" id="cs">Show the answer</button>`
    $('#cs', el).onclick = () => { el.innerHTML = `<h1>${esc(c.q)}</h1><p class="lead">${esc(c.a)}</p><div class="row"><button type="button" class="btn" data-k="1">I knew it</button><button type="button" class="quiet" data-k="">Not yet</button></div>`; el.querySelector('.row').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; st.schedule(S.cards, k[0], !!b.dataset.k); run(k.slice(1)) } }
  }
  home()
}
