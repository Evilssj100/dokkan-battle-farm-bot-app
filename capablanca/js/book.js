// The Book: 24 chapters, six short pages each. Every chapter ends in a test you must pass,
// and every passed chapter comes back on later days until it is locked in.
import { Chess } from '../vendor/chess.js'
import { $, esc, D, st, plural, colour, Board, typed, loadBook, bookItem, known, shuffle, fromKey } from './core.js'
import { controls, snd, chain, sendBack, wait, hurry, quietFx } from './fx.js'
import { tellMove, ideaOf, mark } from './teach.js'
import { NAME, VAL } from './lens.js'
import { rate, bump, rating, titleOf } from './elo.js'
import { go, setArea, nextStep, recallQueue } from './app.js'

export const PARTS = [['See everything', 'The tactics that decide most games.'], ['Think like him', 'The quiet habits behind his easy wins.'], ['Win the ending', 'The part of the game he was most feared for.'], ['Finish them', 'Attack, defend, and close it out.'], ['The title run', 'Real chances from his hardest matches.']]
const any = 'Tap the square you would move to.'
// id, part, name, the rule, what to look for, the first question, short name for "which idea was that?"
export const CH = [
  ['hang', 0, 'Free pieces', 'Before every move, look for a piece nobody is guarding.', 'Something is hanging. Take it.', 'Tap the piece they left hanging.', 'A free piece'],
  ['mate', 0, 'Checkmate', 'Count the squares their king can still reach. When there are none left, check ends the game.', 'Mate is close. Find the fastest way.', 'Tap the square where the first blow lands.', 'Checkmate'],
  ['fork', 0, 'Forks', 'One move, two targets. They can only save one.', 'One move hits two things.', 'Tap the square that hits two things at once.', 'A fork'],
  ['pin', 0, 'Pins and skewers', 'When two of their pieces stand on one line, put a bishop, rook or queen on it.', 'Two of their pieces share a line.', 'Tap one of the two pieces caught on a line.', 'A pin or skewer'],
  ['discover', 0, 'Hidden attacks', 'Move the piece in front, and the one behind it strikes.', 'One of your pieces hides behind another.', 'Tap your piece that is waiting behind another one.', 'A hidden attack'],
  ['develop', 1, 'Wake everyone up', 'Get every piece out and the king safe before you attack.', 'Bring someone into the game.', 'Tap a piece that is still asleep.', 'Development'],
  ['calm', 1, 'What do they want?', 'Ask it before every move. Then stop it with the smallest move that works.', 'They threaten something. Stop it.', 'Tap the square they want to hit.', 'Stopping a threat'],
  ['worst', 1, 'Fix your worst piece', 'When nothing is forced, find the piece doing least and give it a job.', 'One piece is doing nothing.', 'Tap your laziest piece.', 'The worst piece'],
  ['file', 1, 'Own the open file', 'Rooks go where the pawns are not, then on to the seventh rank.', 'Put a rook where it rules.', 'Tap the line the rook wants.', 'An open file'],
  ['squeeze', 1, 'Take their squares', 'Before you attack a piece, take away the places it can go.', 'Leave them with fewer moves.', 'Tap their worst piece.', 'Taking squares away'],
  ['trade', 2, 'Trade into a win', 'Swap pieces when what is left over favours you.', 'Find the trade that suits you.', 'Tap the square where you would trade.', 'A good trade'],
  ['pawns', 2, 'Pawn endings', 'Every move counts. Count to the end before you touch anything.', 'One wrong step throws it away.', any],
  ['king', 2, 'Walk the king', 'Once the queens are off, the king is a fighting piece. Bring it forward.', 'Your king wants to fight.', 'Tap the square your king belongs on.', 'A king walk'],
  ['passer', 2, 'Run the pawn', 'Make a passed pawn, then push it. Everything they have must watch it.', 'A pawn is ready to run.', 'Tap the pawn that is going to run.', 'A passed pawn'],
  ['rooks', 2, 'Rook endings', 'Keep the rook active and cut their king off. A passive rook suffers.', 'Rooks and pawns. Stay active.', any],
  ['attack', 3, 'Hunt the king', 'Bring in one more attacker before you strike.', 'Bring another piece to the attack.', any, 'A king hunt'],
  ['sac', 3, 'Give to get', 'Give something up only when you can see what comes back.', 'Something can be given up here.', any, 'A sacrifice'],
  ['quiet', 3, 'The quiet killer', 'When no check or capture works, look for the calm move that leaves them helpless.', 'No check, no capture. One calm move.', any],
  ['only', 3, 'The only move', 'Some positions allow a single good move. Feel when you are in one, and slow down.', 'Only one move is good here.', any],
  ['convert', 3, 'Close the game', 'Winning already? Take away their chances first, then collect.', 'You are winning. Keep it that way.', any],
  ['best', 4, 'Against the masters', 'Strong opponents give you one chance. Be ready for it.', 'This is your chance.', any],
  ['lasker', 4, 'Emanuel Lasker', 'He beat Lasker for the world title in Havana in 1921. These are positions from their games.', 'Lasker is waiting.', any],
  ['alekhine', 4, 'Alexander Alekhine', 'Alekhine took the title from him in 1927. These are the moments he got right.', 'Alekhine is waiting.', any],
  ['title', 4, 'The title exam', 'Quiet, hard positions. Nobody tells you what to look for.', 'Find his move.', any],
].map(([id, part, name, rule, look, spot, tag], i) => ({ id, part, name, rule, look, spot, tag, i, n: i + 1 }))
D.parts = Object.fromEntries(CH.map(c => [c.id, c.part]))
export const PAGES = [['see', 'See it', 'He shows you four. You repeat each one.'], ['pick', 'Pick it', 'Two moves, one good. Eight quick choices.'], ['find', 'Find it', 'Eight positions. The move is yours to find.'], ['fast', 'Faster', 'The same eight again, against the clock.'], ['mix', 'Mix it', 'Old and new ideas together, with no warning.'], ['test', 'The test', 'Ten new positions. Eight right to pass.']]
const EXTRA = { keep: 'Keep it', weak: 'Weak spot', fix: 'Fix your misses' }, TOTAL = CH.length * PAGES.length, NEED = 8, LIVES = 3, GAP = [1, 3, 10, 30, 90]
const ch = id => CH.find(c => c.id === id)
const B = id => st.S_().book[id] || {}
const edit = (id, o) => { st.S_().book[id] = { ...B(id), ...o, t: Date.now() }; st.save() }
export const passed = c => !!B(c.id).pass
const open = c => !c.i || passed(CH[c.i - 1]) || passed(c)
const done = () => CH.reduce((n, c) => n + (B(c.id).p || 0), 0)
export const bookDue = () => CH.filter(c => passed(c) && B(c.id).due <= Date.now())
const now = () => CH.find(c => !passed(c))
const share = c => { const b = B(c.id); return b.n >= 10 ? b.ok / b.n : null }
export const weakest = () => CH.filter(c => share(c) !== null && share(c) < .8).sort((a, b) => share(a) - share(b))[0]

// ----- which positions go on which page. Easy ones first; the test only uses positions you have not trained
export function sets(id) {
  const L = D.book[id], o = { p: [], f: [], t: [], m: [], k: [] }; L.slice(4).forEach((x, i) => { let r = 'pftpfmtk'[i % 8]; if (r === 'p' && !x.x) r = 'k'; o[r].push(x) })
  return { see: L.slice(0, 4), pick: o.p.slice(0, 8), find: o.f.slice(0, 8), mix: o.m, test: [...o.t, ...o.f.slice(8), ...o.p.slice(8)], keep: [...o.k, ...o.t, ...o.m] }
}
const fresh = (id, l, n) => { const s = new Set(B(id).seen || []); return shuffle(l).sort((a, b) => s.has(a.i) - s.has(b.i)).slice(0, n) }
const hard = (a, b) => a.i / a.n - b.i / b.n
function choose(kind, c) {
  const s = sets(c.id), I = l => l.map(x => bookItem(c.id, x)); if (kind === 'fix') return (B(c.id).fix || []).map(fromKey).filter(Boolean)
  if (kind === 'fast') return shuffle(I(s.find)); if (kind === 'test') return I(fresh(c.id, s.test, 10).sort(hard)); if (kind === 'keep') return I(fresh(c.id, s.keep, 5))
  if (kind === 'weak') return I(fresh(c.id, [...s.keep, ...s.test], 8).sort(hard)); if (kind !== 'mix') return I(s[kind])
  // half this chapter, half earlier ones, and the ones you find hardest come up most
  const old = CH.slice(0, c.i).map(x => [x, Math.random() * (1.35 - (share(x) ?? .7))]).sort((a, b) => b[1] - a[1]).map(([x]) => x).slice(0, 4)
  const mine = fresh(c.id, [...s.mix, ...s.keep], old.length ? 8 - Math.max(old.length, 4) : 8), back = Array.from({ length: old.length ? 4 : 0 }, (_, i) => old[i % old.length]).map((x, i) => bookItem(x.id, fresh(x.id, sets(x.id).keep, 6)[i % 6]))
  return shuffle([...I(mine), ...back])
}

// one plain sentence on why the move works
export function why(q) {
  const m = new Chess(q.fen).move(q.his), c = new Chess(q.fen); c.move(q.his); const at = s => c.get(s), [a, b] = q.x.s || [], other = q.x.m.split('|').filter(y => +y.split(' ')[1] <= 3).length
  if (q.theme === 'mate') { const k = 10000 - q.x.c; return c.isCheckmate() ? 'Checkmate.' : `It is mate in ${k}, whatever they do.` }
  if (q.theme === 'hang') { const free = !new Chess(q.fen).attackers(m.to, m.color === 'w' ? 'b' : 'w').length; return free ? `Nobody was guarding the ${NAME[m.captured]} on ${m.to}.` : `A ${NAME[m.captured]} for a ${NAME[m.piece]}. That is a good deal even if they take back.` }
  if (q.theme === 'pin' && at(a) && at(b)) return VAL[at(a).type] > VAL[at(b).type] && at(a).type !== 'k' || at(a).type === 'k' ? `The ${NAME[at(a).type]} has to move, and the ${NAME[at(b).type]} behind it is exposed.` : `The ${NAME[at(a).type]} on ${a} is stuck in front of the ${NAME[at(b).type]}.`
  if (q.theme === 'discover' && at(a)) return `Stepping aside opens the line for the ${NAME[at(a).type]} on ${a}.${c.isCheck() ? ' And it is check.' : ''}`
  if (q.theme === 'fork') { const t = c.board().flat().filter(p => p && p.color !== m.color && p.type !== 'p' && c.attackers(p.square, m.color).includes(m.to)); if (t.length > 1) return `It hits the ${t.slice(0, 2).map(p => `${NAME[p.type]} on ${p.square}`).join(' and the ')}.` }
  if (q.x.o === 2) return q.x.c > 300 ? (other === 1 ? 'The only move that wins.' : 'It keeps the win.') : other === 1 ? 'The only move that holds the draw.' : 'It holds the draw.'
  const t = tellMove(q).text; return q.him ? t : t.replace(/\bHe\b/g, 'It').replace(/, so he takes (it|back)/, ', so it falls').replace(/\bhe\b/g, 'it')
}
export function spots(q) { // where a tap counts on the first question
  const m = new Chess(q.fen).move(q.his); if (q.theme === 'file') { const seven = m.to[1] === (q.side === 'w' ? '7' : '2'); return (q.x.s || []).filter(s => s[0] === m.to[0] || seven && s[1] === m.to[1]) }
  return q.x.s?.length ? q.x.s : [m.to]
}

// ----- the book, open at your page
export function book(m, sub) {
  const [id, kind] = sub.split('-'), c = ch(id); if (c && (PAGES.some(p => p[0] === kind) || EXTRA[kind])) return page(m, c, kind); if (c) return chapter(m, c)
  const S = st.S_(), at = now(), pct = Math.round(done() / TOTAL * 100), due = bookDue(), rec = recallQueue().due.length, weak = weakest(), p = at ? B(at.id).p || 0 : 0, real = Object.values(S.ratings).filter(r => !r.gone).sort((a, b) => a.t - b.t).at(-1)?.r
  const week = Array.from({ length: 7 }, (_, i) => S.pages[st.today(Date.now() - i * st.DAY)] || 0), sum = week.reduce((a, b) => a + b, 0), active = Object.keys(S.pages).length, left = TOTAL - done(), wk = active > 2 && sum ? Math.ceil(left / sum) : 0
  m.innerHTML = `<section class="cover"><div class="now">${at ? `<p>Chapter ${at.n} of ${CH.length}</p><h1>${at.name}</h1><p class="lead">${at.rule}</p>${cells(at)}<div class="row"><a class="btn go" href="#book-${at.id}-${PAGES[p][0]}">${p || done() ? `Page ${p + 1}: ${PAGES[p][1]}` : 'Open the book'}</a>${p < 5 ? `<a class="quiet" href="#book-${at.id}-test">Know it already? Take the test</a>` : ''}</div>` : `<p>All ${CH.length} chapters</p><h1>You finished the book</h1><p class="lead">Now keep it. Chapters come back to be refreshed, and real games do the rest.</p>`}</div>
    <div class="shelf"><p><b>${done()}</b> of ${TOTAL} pages</p>${shelf()}<p class="soft">${wk ? `${plural(sum, 'page')} this week. At that pace, ${wk > 1 ? `${wk} weeks` : 'one week'} to the end.` : `${pct}% of the book. Each bar is a chapter.`}</p></div></section>
    ${due.length || rec || weak ? `<section class="first"><h2>${due.length || rec ? 'Before you turn the page' : 'Your weak spot'}</h2><ul>${due.slice(0, 2).map(x => `<li><a class="btn" href="#book-${x.id}-keep">Refresh: ${x.name}</a><p>${B(x.id).lock ? `${B(x.id).lock} of 3 refreshes done.` : 'You passed it. Do you still have it?'} Five positions.</p></li>`).join('')}${rec ? `<li><a class="btn" href="#today">Recall: ${plural(rec, 'position')}</a><p>The ones you missed, back for another go.</p></li>` : ''}${weak ? `<li><a class="quiet" href="#book-${weak.id}-weak">Train ${weak.name}</a><p>${Math.round(share(weak) * 100)}% right on the first try. It is costing you most.</p></li>` : ''}</ul></section>` : ''}
    <div class="page toc">${PARTS.map(([t, d], k) => { const L = CH.filter(c => c.part === k), ok = L.filter(passed).length; return `<section><header><p>Part ${k + 1}</p><h2>${t}</h2><p>${d} <b>${ok} of ${L.length}</b></p></header><ol>${L.map(c => { const b = B(c.id), o = open(c), s = b.lock >= 3 ? 'Locked in' : b.pass ? `Passed. ${3 - (b.lock || 0)} to lock in` : c === at ? 'You are here' : o ? '' : 'Closed'; return `<li class="${c === at ? 'at' : passed(c) ? 'ok' : 'shut'}"><b>${c.n}</b><div><a href="#book-${c.id}">${c.name}</a><p>${c.rule}</p>${cells(c)}</div><span>${s}</span></li>` }).join('')}</ol></section>` }).join('')}
      <section class="road2"><header><p>Outside the book</p><h2>The real road</h2><p>The book trains the skill. Titles come from rated tournament games.</p></header>
        <ol class="ladder">${[[2200, 'Candidate Master'], [2300, 'FIDE Master'], [2400, 'International Master'], [2500, 'Grandmaster']].map(([r, t]) => `<li class="${real >= r ? 'on' : ''}"><b>${r.toLocaleString()}</b>${t}${real && real < r ? `<span>${(r - real).toLocaleString()} to go</span>` : ''}</li>`).join('')}</ol>
        <p>Grandmaster also takes norms: results against other titled players over at least 27 games (<a href="https://handbook.fide.com/chapter/B012022">FIDE rules</a>). ${real ? `Your last real rating was <b>${real}</b>.` : 'Add your real rating to see where you stand.'} <a href="#progress">${real ? 'Update it' : 'Add it'}</a></p></section></div>`
}
const cells = c => { const p = B(c.id).p || 0; return `<div class="cells6" role="img" aria-label="${p} of 6 pages done">${PAGES.map((_, i) => `<i class="${i < p ? 'on' : i === p && open(c) && !passed(c) ? 'next' : ''}"></i>`).join('')}</div>` }
const shelf = () => `<div class="spines" role="img" aria-label="${CH.filter(passed).length} of ${CH.length} chapters passed">${CH.map(c => { const b = B(c.id), p = b.p || 0; return `<i class="${b.lock >= 3 ? 'lock' : ''}${c === now() ? ' at' : ''}${c.i && CH[c.i - 1].part !== c.part ? ' gap' : ''}"><u style="height:${p / 6 * 100}%"></u></i>` }).join('')}</div>`

function chapter(m, c) {
  const b = B(c.id), o = open(c), p = b.p || 0, s = share(c), prev = CH[c.i - 1]
  m.innerHTML = `<div class="page chap"><p class="crumb"><a href="#book">The book</a> <span>Part ${c.part + 1}: ${PARTS[c.part][0]}</span></p><h1 class="big">${c.n}. ${c.name}</h1><p class="lead">${c.rule}</p>
    ${o ? '' : `<p class="note">This chapter opens when you pass chapter ${prev.n}, ${prev.name}. You can go straight to <a href="#book-${now().id}-test">the test for chapter ${now().n}</a> if you already know it.</p>`}
    <ol class="pages">${PAGES.map(([k, t, d], i) => `<li class="${i < p ? 'ok' : i === p && o ? 'at' : ''}"><b>${i + 1}</b><div>${o ? `<a href="#book-${c.id}-${k}">${t}</a>` : `<strong>${t}</strong>`}<p>${d}</p></div><span>${i < p ? 'Done' : i === p && o ? 'Next' : ''}</span></li>`).join('')}</ol>
    ${b.pass ? `<p>${b.lock >= 3 ? 'Locked in. It still comes back now and then.' : `Passed. ${plural(3 - (b.lock || 0), 'more refresh').replace('refreshs', 'refreshes')} on later days and it is locked in.`}${s !== null ? ` You find ${Math.round(s * 100)}% on the first try.` : ''}</p><div class="row"><a class="btn" href="#book-${c.id}-keep">Refresh it now</a><a class="quiet" href="#book-${c.id}-weak">Eight more positions</a></div>` : ''}</div>`
}

// ----- a page: a short run of positions, each answered at once
function page(m, c, kind) {
  if (!open(c)) return chapter(m, c)
  setArea(kind === 'keep' ? 'recall' : 'book'); let off = null, gone = false
  if (D.book) off = run(m, c, kind); else { m.innerHTML = '<div class="page"><p class="lead">Opening the page...</p></div>'; loadBook().then(() => { if (!gone) { m.innerHTML = ''; off = run(m, c, kind) } }, () => { m.innerHTML = '<div class="page"><h1>The page did not load</h1><p>Check your connection, then reload.</p></div>' }) }
  return () => { gone = true; off?.() }
}
function run(m, c, kind) {
  let R = st.cur.run; const test = kind === 'test', no = PAGES.findIndex(p => p[0] === kind), title = no >= 0 ? `Page ${no + 1}: ${PAGES[no][1]}` : EXTRA[kind]
  if (!(R?.id === c.id && R.kind === kind && R.i < R.keys.length && R.keys.every(fromKey))) R = st.cur.run = { id: c.id, kind, keys: choose(kind, c).map(q => q.key), i: 0, marks: [], ms: [], miss: [], hp: LIVES, foe: NEED, r0: rating() }
  if (!R.keys.length) { st.cur.run = null; return void go(`book-${c.id}`) }
  m.innerHTML = `<div class="play run"><div class="stage"><div id="bd"></div></div><section class="panel"><p id="stepdone" class="stepdone" hidden></p><div id="ask"></div></section></div>`
  const panel = $('#ask', m), board = new Board($('#bd', m), { onMove: x => answer(x) }), Q = R.keys.map(fromKey); controls(board, false, ['snd', 'fx'])
  const hud = document.createElement('div'); hud.className = test ? 'hud' : 'runbar'; board.host.before(hud)
  let q, tries, first, t0, phase = '', dead = false, turn = 0; const here = n => !dead && n === turn
  const secs = x => (x / 1000).toFixed(1), say = (t, k = '') => { const e = $('#say', panel); if (e) { e.className = 'say ' + k; e.innerHTML = t } }
  function draw() {
    const good = R.marks.filter(x => x === 1).length; board.host.parentNode.style.setProperty('--split', `${test ? 20 + R.foe / NEED * 46 : 66 - good / Q.length * 46}%`)
    const pips = (n, of) => `<span class="pips" aria-label="${n} left">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`
    hud.innerHTML = test ? `<div class="me"><b>You</b>${pips(R.hp, LIVES)}</div><p class="pts" role="status"><b>${R.foe}</b>to go</p><div class="foe"><b>${esc(c.name)}</b>${pips(R.foe, NEED)}</div>`
      : `<p class="combo"><b>${st.S_().chain?.now || 0}</b>in a row</p><div class="marks" role="img" aria-label="${good} right so far">${Q.map((_, i) => `<i class="${R.marks[i] === 1 ? 'on' : R.marks[i] === 0 ? 'no' : i === R.i ? 'at' : ''}"></i>`).join('')}</div><p class="secs"><b>${R.ms.length ? secs(R.ms.at(-1)) : '0.0'}</b>seconds</p>`
  }
  const goal = () => (q.x.o === 2 ? (q.x.c > 300 ? ' and win' : ' and draw') : '')
  function prompt(text, body = '') {
    panel.innerHTML = `<p class="crumb"><a href="#book-${c.id}">${c.n}. ${c.name}</a> <span>${title}, ${R.i + 1} of ${Q.length}</span></p><h2 class="ask"><b class="turn ${q.side}"></b>${text}</h2><p id="say" class="say" role="status"></p>${body}`
  }
  const TYPE = `<div class="row acts">${test ? '' : '<button type="button" class="quiet" data-b="show">Show me</button>'}<details class="typebox"><summary>Type the move</summary><form class="type"><label for="san">For example Nf3 or e2e4</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Play</button></div><p id="sanmsg" class="warn" role="status"></p></form></details></div>`
  function show() {
    turn++; if (R.i >= Q.length) return finish()
    q = Q[R.i]; tries = 0; first = null; phase = 'ask'; board.onPick = null; board.tgt = false; st.saveCur(); draw(); board.host.querySelector('.bann')?.remove()
    board.set(q.fen, { live: kind !== 'see' && kind !== 'pick', flip: q.side === 'b', last: q.last, slide: true, fresh: true }); t0 = performance.now()
    if (kind === 'see') return see(); if (kind === 'pick') return pick()
    const own = kind === 'find' || kind === 'fast' || kind === 'weak' || kind === 'fix', who = `${colour(q.side)} to move${goal()}.`; prompt(own ? `${who} ${ch(q.theme).look}` : `${who}${goal() ? '' : ' Best move?'}`, TYPE)
  }
  // the first answer on a position is the one that counts
  function log(ok, v) {
    if (first !== null) return; first = ok; const ms = performance.now() - t0; if (ok) R.ms.push(Math.min(ms, 60000)); R.marks[R.i] = ok ? 1 : 0; chain(ok); if (kind === 'see') return
    st.logAnswer({ v, conf: 0, tags: q.tags }); rate(q.level, v, 2, kind === 'fast' || kind === 'pick'); const b = B(q.theme), seen = [...new Set([...(b.seen || []), q.i])]
    edit(q.theme, kind === 'fast' || kind === 'pick' ? { seen } : { seen, n: (b.n || 0) + 1, ok: (b.ok || 0) + (ok ? 1 : 0) }); if (!ok) { R.miss.push(q.key); st.schedule(st.S_().rev, q.key, false) }
  }
  const land = (x, power) => { const a = new Chess(q.fen); a.move(x.san); board.set(a.fen(), { last: x }); return board.strike(x, power) }
  async function next(ms) { const n = turn; phase = 'done'; const g = $('.go', panel); if (g) { g.style.animationDuration = ms + 'ms'; g.focus({ preventScroll: true }) } await wait(ms); if (here(n)) { R.i++; st.saveCur(); show() } }
  const GO = '<button type="button" class="btn go auto" data-b="go">Next</button>', acts = t => { $('.acts', panel)?.remove(); $('.duel', panel)?.remove(); $('.go', panel)?.remove(); panel.insertAdjacentHTML('beforeend', t) }

  async function answer(x) {
    if (phase !== 'ask') return; phase = 'wait'; const n = turn, r = known(q, x.san) || { v: 0, reply: [] }, right = r.v >= 2, soft = r.v === 1 && first === null && !q.soft // a playable move gets one free second look
    if (!soft) log(right, r.v); await land(x, right ? 1.25 : 1); if (!here(n)) return
    if (right) return hit(x, r)
    draw(); if (soft) { q.soft = true; board.flash('no'); snd('back'); say(`<b>${esc(x.san)}</b> is playable. There is something stronger.`, 'no'); await wait(260); if (!here(n)) return; board.set(q.fen, { live: true }); board.slide(x.to, x.from, 130); phase = 'ask'; return }
    if (test || kind === 'keep') return strikeout(n, x)
    tries++; say(`<b>${esc(x.san)}</b> ${r.reply[0] ? `runs into <b>${esc(r.reply[0])}</b>.` : r.v ? 'is not strong enough.' : 'loses ground.'}`, 'no')
    const a = new Chess(q.fen), path = [a.move(x.san)], fens = [q.fen, a.fen()]; if (r.reply[0]) try { path.push(a.move(r.reply[0])); fens.push(a.fen()) } catch { /* no reply to show */ }
    if (!await sendBack(board, fens, path, () => here(n))) return
    const h = new Chess(q.fen).move(q.his); board.set(q.fen, { live: true, marks: tries === 2 ? { [h.from]: 'look' } : {}, arrows: tries > 2 ? [{ from: h.from, to: h.to, kind: 'his' }] : [] }); phase = 'ask'
    say($('#say', panel).innerHTML + (tries === 1 ? ` ${ch(q.theme).rule}` : tries === 2 ? ' The piece to move is glowing.' : ' Play the arrow.'), 'no'); const box = $('#san', panel); if (box) box.value = ''
  }
  function hit(x, r) {
    board.flash('ok'); board.ring(x.to, 'ok'); const run = st.S_().chain?.now || 1; snd(run % 5 === 0 && first ? 'crit' : 'ok', run); if (test) R.foe--
    if (first) board.fx.pop(x.to, test ? 'Hit' : kind === 'fast' ? secs(R.ms.at(-1)) + 's' : run > 1 ? 'x' + run : 'Yes', run % 5 === 0 ? 'crit' : ''); draw()
    if (test) { say(`<b>${esc(x.san)}</b>. ${esc(why(q))}`, 'ok'); acts(GO); return R.foe <= 0 ? void wait(500).then(() => { if (!dead) finish() }) : next(520) }
    if (kind === 'fast' && first) { acts(''); return next(330) }
    const same = r.v === 3, text = `${same ? `<b>${esc(q.his)}</b>.` : `<b>${esc(x.san)}</b> is just as good. ${q.him ? 'He played' : 'The other way is'} <b>${esc(q.his)}</b>.`} ${same ? esc(why(q)) : ''}`; say(text, 'ok'); if (same) mark(board, ideaOf(q), x.to)
    const names = kind === 'mix' && same && first && ch(q.theme).tag ? shuffle(CH.slice(0, c.i + 1).filter(y => y.tag && y.id !== q.theme && !q.x.a.includes(y.id))).slice(0, 2) : []
    if (names.length === 2) { phase = 'name'; say(`<b>${esc(q.his)}</b>. Which idea was that?`, 'ok'); acts(`<div class="duel three">${shuffle([ch(q.theme), ...names]).map(y => `<button type="button" data-n="${y.id}">${y.tag}</button>`).join('')}</div>`); return }
    acts(GO); next(first ? 1300 + Math.min(1500, text.length * 9) : 2600)
  }
  async function strikeout(n, x) { // no second try in a test: see the right move, then on
    if (test) { R.hp--; board.fx.pop(x.to, 'Miss', 'hurt') } board.flash('no'); board.ring(x.to, 'no'); snd('no'); draw(); say(`<b>${esc(x.san)}</b> is not it. The move was <b>${esc(q.his)}</b>.`, 'no'); acts(GO); phase = 'done'
    await wait(330); if (!here(n)) return; const h = new Chess(q.fen).move(q.his); board.set(q.fen, { arrows: [{ from: h.from, to: h.to, kind: 'his' }] }); await wait(350); if (!here(n)) return; if (test && R.hp <= 0) { await wait(600); if (!dead) finish(); return } next(1100)
  }
  function named(b) { if (phase !== 'name') return; const ok = b.dataset.n === q.theme; st.logWhy(ok); for (const y of panel.querySelectorAll('.duel button')) { y.disabled = true; y.classList.add(y.dataset.n === q.theme ? 'yes' : y === b ? 'no' : 'off') } if (ok) { snd('ok', 6); bump(2) } else snd('no'); say(`<b>${ch(q.theme).tag}.</b> ${esc(why(q))}`, ok ? 'ok' : 'no'); next(ok ? 800 : 2200) }

  // page 1: spot it, watch him play it, play it yourself
  async function see() {
    const n = turn, ok = spots(q), h = new Chess(q.fen).move(q.his); let miss = 0; prompt(ch(q.theme).spot, `<div class="row acts"><button type="button" class="quiet" data-b="spot">Show me</button></div>`)
    const sq = await new Promise(r => { board.onPick = s => { if (ok.includes(s)) return r(s); miss++; board.ring(s, 'no'); snd('no'); if (miss > 1) r(null); else say('Not that one. Look again.', 'no') }; spotted = r }); if (!here(n)) return
    board.onPick = null; if (sq) { board.ring(sq, 'ok'); snd('ok', 1 + R.i) } board.beam(ok.slice(0, 16), '', h.to); await wait(sq ? 260 : 900); if (!here(n)) return
    prompt(q.him ? 'Watch him' : 'Watch', GO); say(`<b>${esc(q.his)}</b>. ${esc(why(q))}`, 'ok'); board.set(q.fen, { arrows: [{ from: h.from, to: h.to, kind: 'his' }] }); await wait(340); if (!here(n)) return; await land(h, 1.15); if (!here(n)) return; mark(board, ideaOf(q), h.to)
    const ms = 1700 + why(q).length * 30, g = $('.go', panel); if (g) { g.textContent = 'My turn'; g.style.animationDuration = ms + 'ms' } await wait(ms); if (!here(n)) return
    board.set(q.fen, { live: true }); board.slide(h.to, h.from, 130); snd('back'); phase = 'ask'; t0 = performance.now(); prompt('Now you play it.')
  }
  let spotted = null
  // page 2: two moves, one good
  function pick() {
    const a = new Chess(q.fen).move(q.his), b = new Chess(q.fen).move(q.x.x), two = shuffle([a, b]); q.two = two; phase = 'pick'
    board.arrows(two.map((x, i) => ({ from: x.from, to: x.to, kind: 'ab'[i] }))); prompt(`${colour(q.side)}${goal() ? ` to move${goal()}` : ''}. Which one?`, `<div class="duel">${two.map((x, i) => `<button type="button" class="${'ab'[i]}" data-i="${i}">${esc(x.san)}</button>`).join('')}</div>`)
    board.onPick = s => { const h = two.map(x => x.to === s ? 2 : x.from === s ? 1 : 0); if (h[0] !== h[1]) chose(h[0] > h[1] ? 0 : 1) }
  }
  async function chose(i) {
    if (phase !== 'pick') return; phase = 'wait'; board.onPick = null; const n = turn, x = q.two[i], good = q.two.find(y => y.san === q.his), ok = x === good; log(ok, ok ? 3 : 0); panel.querySelectorAll('.duel button').forEach((y, k) => { y.disabled = true; y.classList.add(q.two[k] === good ? 'yes' : k === i ? 'no' : 'off') })
    await land(x, ok ? 1.25 : 1); if (!here(n)) return; draw()
    if (ok) { board.flash('ok'); board.ring(x.to, 'ok'); const run = st.S_().chain?.now || 1; snd(run % 5 === 0 ? 'crit' : 'ok', run); board.fx.pop(x.to, run > 1 ? 'x' + run : 'Yes', run % 5 === 0 ? 'crit' : ''); say(esc(why(q)), 'ok'); return next(750) }
    const r = known(q, x.san), c2 = new Chess(q.fen), path = [c2.move(x.san)], fens = [q.fen, c2.fen()]; if (r?.reply[0]) try { path.push(c2.move(r.reply[0])); fens.push(c2.fen()) } catch { /* no reply to show */ }
    say(`<b>${esc(x.san)}</b> ${r?.reply[0] ? `runs into <b>${esc(r.reply[0])}</b>.` : 'loses ground.'}`, 'no'); if (!await sendBack(board, fens, path, () => here(n))) return
    await land(good, 1.15); if (!here(n)) return; say(`${$('#say', panel).innerHTML} <b>${esc(q.his)}</b> was right. ${esc(why(q))}`, 'no'); panel.insertAdjacentHTML('beforeend', GO); next(2600)
  }

  const click = e => {
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.b === 'go') hurry(); if (b.dataset.b === 'spot') spotted?.(null); if (b.dataset.i) chose(+b.dataset.i); if (b.dataset.n) named(b)
    if (b.dataset.b === 'show' && phase === 'ask') { log(false, 0); draw(); tries = 3; const h = new Chess(q.fen).move(q.his); board.set(q.fen, { live: true, arrows: [{ from: h.from, to: h.to, kind: 'his' }] }); say(`<b>${esc(q.his)}</b>. ${esc(why(q))} Play it.`, 'no') }
  }
  panel.addEventListener('click', click); panel.addEventListener('submit', e => { e.preventDefault(); const v = $('#san', panel), x = phase === 'ask' && typed(q.fen, v.value); if (x) answer(x); else $('#sanmsg', panel).textContent = v.value ? 'That is not a legal move here.' : '' })
  const key = e => { if (e.target.matches?.('input,textarea')) return; const i = '123'.indexOf(e.key); if (i >= 0) $(`.duel button:nth-child(${i + 1})`, panel)?.click() }; addEventListener('keydown', key)

  function finish() {
    turn++; dead = true; const S = st.S_(), ok = R.marks.filter(x => x === 1).length, n = R.marks.length, avg = R.ms.length ? R.ms.reduce((a, b) => a + b, 0) / R.ms.length : 0, b = B(c.id), win = test ? R.foe <= 0 : kind === 'keep' ? ok >= 4 : true; let t = '', main = '', extra = '', big = `${ok} of ${n}`
    st.cur.run = null; st.saveCur(); const was = b.p || 0
    if (win) { S.pages[st.today()] = (S.pages[st.today()] || 0) + (no >= 0 && no >= was ? 1 : 0) }
    if (no >= 0 && !test && no >= was) edit(c.id, { p: Math.min(5, no + 1) }) // pages can be taken out of order; the furthest one counts
    if (kind === 'find') edit(c.id, { avg })
    if (test && win) { const firstTime = !b.pass; if (firstTime) S.pages[st.today()] += Math.max(0, 5 - was); edit(c.id, { p: 6, pass: b.pass || Date.now(), due: firstTime ? st.midnight(GAP[0]) : b.due, lock: b.lock || 0, fix: [] }); bump(firstTime ? 15 : 3, true) }
    if (test && !win) edit(c.id, { fix: R.miss }); if (kind === 'fix') edit(c.id, { fix: [] })
    if (kind === 'keep') { const l = (b.lock || 0) + (win ? 1 : 0); edit(c.id, { lock: l, due: st.midnight(win ? GAP[Math.min(l, GAP.length - 1)] : 1) }); if (win) bump(5) }
    const nx = CH[c.i + 1], step = nextStep(), P = PAGES[no + 1], over = step && !['book', 'recall'].includes(step.id), link = (h, x, cls = 'btn go') => `<a class="${cls}" href="#${h}">${x}</a>`
    if (test) { t = win ? `Chapter ${c.n} is yours` : `${ok} of ${NEED}. Not yet`; big = win ? 'Passed' : 'Down'; extra = win ? 'It comes back tomorrow for a refresh. Three good refreshes on later days lock it in.' : 'Go over the ones you missed, then take it again. The next test uses other positions.'; main = win ? (nx ? link(`book-${nx.id}-see`, `Chapter ${nx.n}: ${nx.name}`) : link('book', 'Close the book')) : link(R.miss.length ? `book-${c.id}-fix` : `book-${c.id}-test`, R.miss.length ? 'Fix your misses' : 'Try again') }
    else if (kind === 'keep') { t = win ? (B(c.id).lock >= 3 ? `${c.name} is locked in` : `${c.name} is still there`) : `${c.name} is fading`; extra = win ? `Back in ${plural(GAP[Math.min(B(c.id).lock, GAP.length - 1)], 'day')}.` : 'That is what the refresh is for. It comes back tomorrow.'; main = bookDue()[0] ? link(`book-${bookDue()[0].id}-keep`, `Refresh: ${bookDue()[0].name}`) : link('book', 'Back to the book') }
    else if (kind === 'fix') { t = 'Misses fixed'; extra = 'You played every one of them right in the end. Now show it.'; main = link(`book-${c.id}-test`, 'Take the test again') }
    else if (kind === 'weak') { t = c.name; extra = share(c) !== null ? `You now find ${Math.round(share(c) * 100)}% on the first try.` : ''; main = link('book', 'Back to the book') }
    else { t = `Page ${no + 1} done`; const f = b.avg; extra = kind === 'fast' && f && avg ? (avg < f ? `${secs(avg)} seconds a move, down from ${secs(f)}. That is what knowing it feels like.` : `${secs(avg)} seconds a move. Last time it was ${secs(f)}.`) : kind === 'see' ? `Remember one line: ${c.rule}` : ok < n * .6 ? 'That was hard. Doing the page again will pay off more than moving on.' : avg ? `${secs(avg)} seconds a move.` : ''; if (kind === 'see') big = 'Seen'; main = ok < n * .6 && kind !== 'see' && kind !== 'fast' ? link(`book-${c.id}-${kind}`, 'Do it again') + link(`book-${c.id}-${P[0]}`, `Page ${no + 2}: ${P[1]}`, 'quiet') : link(`book-${c.id}-${P[0]}`, `Page ${no + 2}: ${P[1]}`) }
    const gain = rating() - R.r0; m.innerHTML = `<div class="turned ${win ? 'won' : 'lost'}"><p>${c.n}. ${c.name}</p><h1>${big}</h1><p class="lead"><b>${t}.</b> ${extra}</p>${cells(c)}<p class="nums">${gain ? `<span class="rt ${gain > 0 ? 'up' : 'dn'}">${gain > 0 ? '+' : ''}${gain} rating</span>` : ''} ${R.miss.length && !test ? `${plural(R.miss.length, 'miss').replace('misss', 'misses')} will come back tomorrow in Recall.` : ''}</p><div class="row">${main}${over ? link(step.go, `Your chapter time is up. Next: ${step.name}`, 'quiet') : ''}<a class="quiet" href="#book">See the whole book</a></div></div>`
    if (win) snd(test ? 'ko' : 'ok', 8); else snd('no'); $('.turned .go', m)?.focus({ preventScroll: true }); scrollTo(0, 0); removeEventListener('keydown', key)
  }
  board.onTap = () => hurry(); show(); return () => { dead = true; turn++; removeEventListener('keydown', key) }
}
