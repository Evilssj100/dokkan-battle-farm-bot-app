// His games (guess and replay), endings, and practice games against the engine.
import { Chess } from '../vendor/chess.js'
import { $, esc, D, line, item, Ask, st, plural, colour, versus, moveNo, Board, typed } from './core.js'
import { think, scoreMove, uci, toSan, cancel } from './engine.js'
import { winp } from './lens.js'
import { controls, sendBack, snd, wait, quietFx } from './fx.js'
import { freshFight, rank, shownRank, rankOf } from './fight.js'
import { rating, bump, rateGame, fmt } from './elo.js'
import { demo } from './teach.js'
import { go, nextStep } from './app.js'

const foeOf = g => (g.side === 'w' ? g.black : g.white)
const shell = (m, extra = '', foot = '') => { m.insertAdjacentHTML('beforeend', `<div class="play"><div class="stage"><div id="bd"></div>${extra}</div><section class="panel"><p id="stepdone" class="stepdone" hidden></p><div id="ask"></div></section><div class="tools">${foot}</div></div>`); return [$('#bd', m), $('#ask', m)] }
const won = g => (g.result === '1-0' && g.side === 'w') || (g.result === '0-1' && g.side === 'b')
const lost = g => (g.result === '0-1' && g.side === 'w') || (g.result === '1-0' && g.side === 'b')
const score = g => ({ '1/2-1/2': 'a draw', '*': 'not recorded' }[g.result] || g.result)

export function games(m, sub) {
  const [mode, id] = sub.split('-'); const g = D.by[id]
  if (g && mode === 'guess') return guess(m, g)
  if (g && mode === 'replay') return replay(m, g)
  if (st.cur.guess && D.by[st.cur.guess.id] && !sub) return guess(m, D.by[st.cur.guess.id])
  const S = st.S_(), f = st.cur.filter ||= { q: '', k: 'best' }
  const { g: next, again } = nextFight()
  m.innerHTML = `<a class="bill" href="#games-guess-${next.id}"><small>${again ? 'Rematch: you saw it, now do it from memory' : 'Next fight'}</small><strong>${short(next)}</strong><span>${next.title ? esc(next.title) + '. ' : ''}${esc(next.event)}, ${next.year}</span><b>Fight</b></a><div class="page">
    <h1>Fight card</h1><p class="lead">You take his side. He shows you a round, then you play it.</p>
    <div class="filters"><label for="gq">Find a game</label><input id="gq" type="search" placeholder="Opponent, opening, year" value="${esc(f.q)}"><div class="seg" role="group" aria-label="Filter">${[['best', 'With notes'], ['all', 'All'], ['w', 'As White'], ['b', 'As Black'], ['loss', 'Losses'], ['new', 'Not played']].map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${f.k === k}">${t}</button>`).join('')}</div></div>
    <p id="gn" class="soft" role="status"></p><ul class="gamelist"></ul></div>`
  const list = () => {
    const q = f.q.toLowerCase(), r = D.games.filter(x => (f.k === 'all' || f.k === 'best' && x.title || f.k === x.side || f.k === 'loss' && lost(x) || f.k === 'new' && !S.games[x.id]) && `${x.white} ${x.black} ${x.opening} ${x.year} ${x.event} ${x.title}`.toLowerCase().includes(q))
    $('#gn', m).textContent = r.length > 100 ? `${r.length} games. Showing the first 100; search to narrow it down.` : plural(r.length, 'game')
    $('.gamelist', m).innerHTML = r.slice(0, 100).map(x => `<li><b>${x.year || ''}</b><div><a class="name" href="#games-guess-${x.id}">${esc(foeOf(x))}</a>${x.title ? `<em>${esc(x.title)}</em>` : ''}<p>${esc(x.event)}. He was ${colour(x.side)}. ${esc(x.opening)}. ${x.result === '1/2-1/2' ? 'Draw' : x.result === '*' ? 'Unfinished' : esc(x.result)}</p></div>${S.games[x.id] ? `<span class="rank r${rankOf(S.games[x.id])}" title="${S.games[x.id].best}% matched">${rankOf(S.games[x.id])}</span>` : ''}<a class="quiet" href="#games-replay-${x.id}">Replay</a></li>`).join('') || '<li><p>No game matches that. Try an opponent\'s name or a year.</p></li>'
  }
  list(); $('#gq', m).oninput = e => { f.q = e.target.value; if (f.q && f.k === 'best') m.querySelector('[data-k=all]').click(); st.saveCur(); list() }
  m.querySelector('.seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; f.k = b.dataset.k; st.saveCur(); for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b); list() }
}

// The fight. By default he shows you a short round, then you play that round yourself.
const about = g => `<p class="under"><b>${esc(versus(g))}</b> <span>${esc(g.event)}, ${g.year}</span></p>`
const short = g => esc(foeOf(g).replace(/^.*\. /, ''))
const roundSize = () => (r => (r < 900 ? 3 : r < 1150 ? 4 : r < 1450 ? 5 : 6))(rating()) // rounds grow with you
export const nextFight = () => { // a game you were shown on an earlier day comes back first, without help
  const S = st.S_(), again = D.games.find(x => S.games[x.id]?.n && S.games[x.id].blind === undefined && st.today(S.games[x.id].t) < st.today())
  return again ? { g: again, again: true } : { g: [...D.games].filter(x => won(x) && x.san.length > 40 && !S.games[x.id]).sort((a, b) => !!b.title - !!a.title || /unconfirmed/.test(a.intro) - /unconfirmed/.test(b.intro) || a.san.length - b.san.length)[0] || D.games[0], again: false } // short games first
}
// before the bell: the whole game runs past once, then you choose
export function weighIn(m, g, again) {
  line(g); const [bd, panel] = shell(m, '', about(g)), S = st.S_(), rec = S.games[g.id], C = st.cur, mid = C.guess?.id === g.id && !C.guess.over
  const b = new Board(bd, {}); let i = 0, t; b.set(g.fens[0], { flip: g.side === 'b' })
  if (quietFx()) b.set(g.fens.at(-1), { last: g.mv.at(-1) }); else t = setInterval(() => { if (i >= g.mv.length || !document.contains(bd)) return clearInterval(t); i++; b.set(g.fens[i], { last: g.mv[i - 1], slide: true }) }, 260)
  const no = again ?? (rec?.n > 0), way = (mode, h, p, main) => `<button type="button" class="way${main ? ' main' : ''}" data-mode="${mode}"><b>${h}</b><span>${p}</span></button>`
  panel.innerHTML = `<p class="crumb">${esc(g.title || g.event)}${rec?.n ? `<span class="rank r${rankOf(rec)}">${rankOf(rec)}</span>` : ''}</p><h1 class="big">You against ${short(g)}</h1>
    <p>${g.intro ? esc(g.intro) : `${esc(g.event)}, ${g.year}. ${esc(g.opening)}.`} You play <b>${colour(g.side)}</b>, his side.</p>${lost(g) ? '<p class="soft">He lost this one. You are looking for where it went wrong.</p>' : g.result === '1/2-1/2' ? '<p class="soft">This one was drawn. Look for the moments he kept the balance.</p>' : ''}
    <div class="ways">${mid ? way('go', 'Back into the fight', 'Pick up where you left off.', true) : ''}${no ? way('blind', 'Rematch, no help', 'You have seen it. Now do it from memory, for up to an S rank.', !mid) + way('show', 'Show me again', `He plays ${roundSize()} moves, then you play them.`) : way('show', 'Show me first', `He plays ${roundSize()} moves and shows what each one is for. Then you play them. Round by round, to the end.`, !mid) + way('blind', 'Fight blind', 'No showing. Every move is yours to find, for up to an S rank.')}</div>
    <label class="tick"><input type="checkbox" id="op"> Include the first seven moves</label><p><a href="#games-replay-${g.id}">Flick through the game</a> or <a href="#games" data-list>pick another fight</a></p>`
  panel.onclick = e => {
    const k = e.target.closest('[data-mode]')?.dataset.mode; if (!k) return
    if (k !== 'go') { const all = Object.keys(g.a).map(Number).sort((x, y) => x - y), i = $('#op', panel).checked ? 0 : Math.max(0, all.findIndex(p => p >= 14)); C.guess = { id: g.id, i, s: i, size: roundSize(), mode: k, n: 0, pts: 0, his: 0, miss: [], f: freshFight(all.length - i) }; st.saveCur() }
    go('games-guess-' + g.id)
  }
  return () => clearInterval(t)
}
function guess(m, g) {
  line(g); const C = st.cur; if (C.guess?.id !== g.id) return weighIn(m, g)
  const [bd, panel] = shell(m, '', about(g))
  const all = Object.keys(g.a).map(Number).sort((a, b) => a - b), R = C.guess; let stop = null
  R.f ||= freshFight(all.length - R.i); R.s ??= R.i; R.mode ||= 'blind'; R.size ||= roundSize()
  // split what is left into even rounds
  const total = all.length - R.s, rounds = Math.max(1, Math.round(total / R.size)), starts = Array.from({ length: rounds + 1 }, (_, k) => R.s + Math.round(k * total / rounds)), show = R.mode === 'show', roundAt = i => starts.findLastIndex(x => x <= i)
  const here = () => st.cur.guess === R && document.contains(bd)
  const ask = new Ask(bd, panel, {
    foe: foeOf(g), state: R.f,
    head: () => { const k = roundAt(R.i); return `<p class="crumb">${show ? `Round ${k + 1} of ${rounds}` : esc(g.title || versus(g))} <span>${show ? `Move ${R.i - starts[k] + 1} of ${starts[k + 1] - starts[k]}` : R.n ? `${R.his} of ${R.n} matched` : `${plural(all.length - R.i, 'move')} to find`}</span></p>` },
    next: (q, res) => {
      R.n++; R.pts += res.v; if (res.v === 3) R.his++
      if (res.v < 2) { R.miss.push(q.ply); st.schedule(st.S_().rev, q.key, false) }
      R.i++; st.saveCur(); step(q.ply)
    },
  })
  const pose = p => { const q = item(g, p); q.seen = show; ask.show(q) }
  const watch = prev => { // he plays the round, then the board winds back for you
    const k = starts.indexOf(R.i), his = all.slice(starts[k], starts[k + 1]), from = prev === undefined ? his[0] : prev + 1
    if (k) { bump(3); ask.board.fx.banner(`Round ${k + 1}`) }
    stop = demo(ask.board, panel, g, from, his.at(-1), {
      round: k + 1, rounds, his, opening: prev === undefined && k === 0 ? his[0] : 0, done: async () => {
        stop = null; R.seen = R.i; st.saveCur(); panel.innerHTML = `<p class="crumb">Round ${k + 1} of ${rounds} <span>Your turn</span></p><h1 class="big">Your turn</h1><p class="lead">Same position. Play his ${plural(his.length, 'move')}.</p>`
        for (let p = Math.min(his.at(-1), his[0] + 14); p > his[0]; p--) { if (!here()) return; ask.board.set(g.fens[p], { flip: g.side === 'b' }); await wait(quietFx() ? 0 : 30) }
        if (here()) { ask.board.fx.banner('Your turn'); pose(his[0]) }
      },
    })
  }
  const step = prev => {
    if (R.i >= all.length) return finish()
    const p = all[R.i]
    if (show && starts.includes(R.i) && R.seen !== R.i) return watch(prev)
    if (prev === undefined) return pose(p)
    ask.board.set(g.fens[prev + 1], { flip: g.side === 'b', last: g.mv[prev], slide: true }) // his move, then the reply
    ask.panel.innerHTML = `<p class="crumb">${esc(g.title || versus(g))}</p><h2>${esc(foeOf(g))} hits back</h2>`
    const r = g.mv[p - 1]
    setTimeout(async () => { if (!here()) return; if (p - 1 > prev) { ask.board.set(g.fens[p], { last: r }); await ask.board.strike(r) } if (here()) pose(p) }, 200)
  }
  const finish = () => {
    const pct = R.n ? Math.round(R.his / R.n * 100) : 0, old = st.S_().games[g.id], rec = { best: Math.max(pct, old?.best || 0), n: (old?.n || 0) + 1, t: Date.now() }
    if (!show) rec.blind = Math.max(pct, old?.blind || 0); else if (old?.blind !== undefined) rec.blind = old.blind
    st.S_().games[g.id] = rec; st.save(); C.guess = null; st.saveCur(); const v = ask.fight.verdict, won = v !== 'Not this time', gain = bump((show ? 8 : 15) + (R.f.ko ? 5 : 0)), r = show ? shownRank(pct) : rank(pct)
    ask.board.set(g.fens.at(-1), { flip: g.side === 'b', last: g.mv.at(-1) }); ask.board.fx.banner(v, 'ko' + (won ? '' : ' bad')); if (won) snd('ko')
    panel.innerHTML = `<div class="result"><strong class="rank r${r}">${r}</strong><div><h1>${v}</h1><p>${R.f.pts.toLocaleString()} points${R.f.downs ? `, knocked down ${plural(R.f.downs, 'time')}` : ''}. <span class="rt up">${fmt(gain)} rating</span></p></div></div><p>${pct}% his moves: you matched ${R.his} of ${R.n}. The real game ended ${esc(score(g))}.</p>${g.lesson ? `<p class="note"><b>What to keep:</b> ${esc(g.lesson)}</p>` : ''}
      <p>${R.miss.length ? `${plural(R.miss.length, 'position')} will come back tomorrow in Recall.` : 'Nothing to repeat. That is rare.'}${show ? ' The rematch comes tomorrow, without help. That one can earn an S.' : ''}</p><div class="row"><a class="btn go" href="#${nextStep()?.go || 'book'}">${nextStep() ? `Next: ${nextStep().name}` : 'Back to the book'}</a><a class="quiet" href="#games-replay-${g.id}">Replay with notes</a><a class="quiet" href="#games">More fights</a></div>`
  }
  $('.tools', m).insertAdjacentHTML('beforeend', '<button type="button" class="quiet" id="quit">Leave the fight</button>')
  $('#quit', m).onclick = () => { C.guess = null; st.saveCur(); go('games') }
  step(); return () => stop?.()
}

function replay(m, g) {
  line(g); let p = 0
  const [bd, panel] = shell(m, `<div class="steps"><button type="button" data-g="s" aria-label="Start">|&lt;</button><button type="button" data-g="b" aria-label="Back">&lt;</button><button type="button" data-g="f" aria-label="Forward">&gt;</button><button type="button" data-g="e" aria-label="End">&gt;|</button></div>`)
  const b = new Board(bd, {})
  panel.innerHTML = `<h1>${esc(g.title || versus(g))}</h1><p>${esc(g.intro)}</p><p class="soft">${esc(versus(g))}, ${esc(g.event)}, ${g.year}. Result: ${esc(score(g))}</p><div id="nt" class="note" role="status"></div>
    <ol class="moves">${Array.from({ length: Math.ceil(g.san.length / 2) }, (_, i) => `<li><span>${i + 1}</span>${[0, 1].map(k => g.san[i * 2 + k] ? `<button type="button" data-p="${i * 2 + k + 1}"${g.notes[i * 2 + k] ? ' class="has"' : ''}>${esc(g.san[i * 2 + k])}</button>` : '').join('')}</li>`).join('')}</ol>
    <p><a class="btn" href="#games-guess-${g.id}">Fight this one</a> <a class="quiet" href="#games">All games</a></p>`
  const show = (n, slide) => {
    p = Math.max(0, Math.min(g.san.length, n)); b.set(g.fens[p], { flip: g.side === 'b', last: g.mv[p - 1], slide })
    for (const x of panel.querySelectorAll('.moves button')) x.toggleAttribute('aria-current', +x.dataset.p === p)
    const c = panel.querySelector('.moves [aria-current]'), box = $('.moves', panel); if (c) box.scrollTop = c.offsetTop - box.offsetTop - box.clientHeight / 2
    $('#nt', panel).textContent = p ? `${moveNo(p - 1)} ${g.san[p - 1]}  ${g.notes[p - 1] || ''}` : 'Use the arrows, or your arrow keys. Moves with a note are underlined.'
  }
  m.onclick = e => { const t = e.target.closest('[data-g],[data-p]'); if (!t) return; if (t.dataset.p) return show(+t.dataset.p, true); ({ s: () => show(0), b: () => show(p - 1), f: () => show(p + 1, true), e: () => show(999) })[t.dataset.g]() }
  const key = e => { if (e.target.matches('input,textarea') || e.target === bd) return; if (e.key === 'ArrowRight') { e.preventDefault(); show(p + 1, true) } if (e.key === 'ArrowLeft') { e.preventDefault(); show(p - 1) } }
  addEventListener('keydown', key); show(0); return () => { removeEventListener('keydown', key); m.onclick = null }
}

// ----- playing against the engine (endings and practice games share this)
const LEVELS = [
  { n: 1, name: 'First steps', depth: 1, skill: 0, slip: .45 }, { n: 2, name: 'Casual', depth: 2, skill: 1, slip: .25 }, { n: 3, name: 'Improving', depth: 3, skill: 4, slip: .12 },
  { n: 4, name: 'Club', depth: 5, skill: 8, slip: .04 }, { n: 5, name: 'Strong club', depth: 7, skill: 12, slip: 0 }, { n: 6, name: 'Expert', depth: 9, skill: 16, slip: 0 },
  { n: 7, name: 'Master', depth: 12, skill: 20, slip: 0 }, { n: 8, name: 'Beyond him', depth: 16, skill: 20, slip: 0 }]
async function reply(c, lv, book) {
  if (book) { const b = book(c.fen()); if (b) return b }
  if (Math.random() < lv.slip) { // a human-looking slip: any move that does not hang mate at once
    const all = c.moves({ verbose: true }).filter(x => { c.move(x); const bad = c.moves().some(s => s.includes('#')); c.undo(); return !bad }); if (all.length) return all[Math.random() * all.length | 0].san
  }
  const r = await think(c.fen(), { depth: lv.depth, skill: lv.skill }); return new Chess(c.fen()).move(uci(r.best)).san
}

export function endings(m, sub) {
  const S = st.S_(), e = D.endings.find(x => x.id === sub)
  if (e) return ending(m, e)
  const n = D.endings.find(x => !S.ends[x.id]?.n) || D.endings[0]
  m.innerHTML = `<div class="page"><h1>Endings</h1><p class="lead">He told students to learn endings first. Beat the engine from each position, then repeat it on another day.</p><p><a class="btn" href="#endings-${n.id}">${S.ends[n.id]?.n ? 'Practise' : 'Next'}: ${esc(n.name)}</a></p>
    ${[1, 2, 3, 4].map(l => `<h2>${['First', 'Pawn endings and patterns', 'Rooks, and his own games', 'His masterpiece'][l - 1]}</h2><ul class="gamelist">${D.endings.filter(x => x.level === l).map(x => `<li><b>${x.goal === 'draw' ? 'Draw' : x.goal === 'mate' ? 'Mate' : 'Win'}</b><div><a href="#endings-${x.id}">${esc(x.name)}</a><p>${esc(x.tip)}</p></div>${S.ends[x.id]?.n ? `<span>Done ${plural(S.ends[x.id].n, 'time')}</span>` : ''}</li>`).join('')}</ul>`).join('')}</div>`
}
function ending(m, e) {
  const [bd, panel] = shell(m), you = e.fen.split(' ')[1], c = new Chess(e.fen); let start = null, over = false, count = 0, alive = true, turn = 0
  const say = (h, t, btns = '') => { panel.innerHTML = `<p class="crumb">Endings <span>${e.goal === 'draw' ? 'Hold the draw' : e.goal === 'mate' ? 'Give mate' : 'Win it'}</span></p><h1>${esc(e.name)}</h1><div role="status"><h2>${h}</h2><p>${t}</p></div>${over ? '' : typeBox}<div class="row">${btns}<button type="button" class="quiet" data-e="back">Take back</button><button type="button" class="quiet" data-e="again">Start again</button><a class="quiet" href="#endings">All endings</a></div>${e.game ? `<p><a href="#games-replay-${e.game}">See how he played it</a></p>` : ''}` }
  const typeBox = '<form class="type"><label for="san">Move on the board, or type it</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ra4"><button>Play</button></div></form>'
  const put = (last, live) => b.set(c.fen(), { live, flip: you === 'b', last, slide: !!last })
  const b = new Board(bd, { onMove: x => mine(x.san) }); controls(b)
  const win = (t) => { over = true; const S = st.S_(), o = S.ends[e.id] || { n: 0 }; S.ends[e.id] = { n: o.n + 1, t: Date.now() }; st.save(); bump(o.n ? 4 : 8); const nx = D.endings[D.endings.indexOf(e) + 1]; put(null, false); b.flash('ok'); b.fx.banner(e.goal === 'draw' ? 'Held' : e.goal === 'mate' ? 'Checkmate' : 'Finished', 'ko'); snd('ko'); say('You did it', t, nx ? `<a class="btn go" href="#endings-${nx.id}">Next: ${esc(nx.name)}</a>` : '') }
  async function mine(san) {
    const before = c.fen(), mv = c.move(san), me = ++turn, mid = c.fen(); count++; b.set(mid, { flip: you === 'b', last: mv }); await b.strike(mv); if (!alive || me !== turn) return
    // a slip never stands: show what it allows, then put the pieces back
    const back = async (a, h, t) => { const fens = [before, mid, c.fen()]; if (!await sendBack(b, a ? fens : fens.slice(0, 2), a ? [mv, a] : [mv], () => alive && me === turn)) return; c.undo(); if (a) c.undo(); count--; put(null, true); say(h, t) }
    if (c.isCheckmate()) return win(`Checkmate in ${plural(count, 'move')}.`)
    if (c.isDraw()) return e.goal === 'draw' ? win('The game is drawn, exactly what you needed.') : back(null, 'Back it goes', c.isStalemate() ? `${esc(san)} is stalemate: the king has no move and is not in check. Leave it a square.` : `${esc(san)} only draws. Look again.`)
    try {
      start ??= winp((await think(before, { depth: 12 }))[0].cp)
      const r = await think(c.fen(), { depth: 13 }); if (!alive || me !== turn) return
      const now = winp(-r[0].cp), bad = e.goal === 'draw' ? now < 25 : now < 62 && start > 66
      const a = c.move(uci(r[0].pv[0]))
      if (c.isCheckmate()) return back(a, 'Back it goes', `${esc(san)} allows mate. Look for the check first.`)
      if (c.isDraw()) return e.goal === 'draw' ? win('The game is drawn, exactly what you needed.') : back(a, 'Back it goes', `${esc(san)} only draws. Look again.`)
      if (bad) return back(a, 'Back it goes', `${esc(san)} lets ${e.goal === 'draw' ? 'the pawn through' : 'the win go'}: ${esc(a.san)}. Look again.`)
      b.set(c.fen(), { live: true, flip: you === 'b', last: a }); b.strike(a)
      if (e.goal === 'draw' && count >= 14) return win('Fourteen moves and still level. That is a draw.')
      if (e.goal === 'win' && -r[0].cp >= 900) return win('The rest is simple: the engine agrees this is completely winning.')
      say(`${esc(a.san)}. Your move`, count < 3 ? esc(e.tip) : 'Keep going.')
    } catch (x) { if (x.message !== 'cancelled') console.error(x), say('The engine is not answering', 'Reload the page to try again.') }
  }
  panel.addEventListener('submit', ev => { ev.preventDefault(); const t = typed(c.fen(), $('#san', panel).value); if (t && b.live) mine(t.san) })
  panel.addEventListener('click', ev => { const k = ev.target.closest('[data-e]')?.dataset.e; if (!k) return; turn++; if (k === 'again') { c.load(e.fen); count = 0 } else { if (c.turn() === you) c.undo(); c.undo(); if (c.turn() !== you) c.load(e.fen); count = Math.max(0, count - 1) } over = false; put(null, true); say('Your move', esc(e.tip)) })
  put(null, true); say('Your move', esc(e.tip)); return () => { alive = false }
}

export function spar(m, sub) {
  const S = st.S_(), C = st.cur; let c, lv, you, alive = true, stop = null
  const book = () => { const h = c.history(), n = h.length; if (n > 17) return null; const o = D.games.filter(g => g.a[n] && h.every((s, i) => g.san[i] === s)).map(g => g.san[n]); return o.length ? o[Math.random() * o.length | 0] : null }
  if (!C.spar) {
    const [bd, panel] = shell(m); const b = new Board(bd, {}); b.set(new Chess().fen(), {})
    const L = LEVELS[S.spar.level - 1]
    panel.innerHTML = `<h1 class="big">Spar</h1><p>A full game against the engine. It follows his own openings while it can. The bar shows who is pushing whom, and you get a call when it slips. Afterwards your worst mistakes join Recall.</p>
      <label for="lv">Level <output id="lo">${L.n}. ${L.name}</output></label><input id="lv" type="range" min="1" max="8" value="${L.n}">
      <p class="soft">Win and the level goes up. Lose twice in a row and it comes down.</p><div class="row"><button class="btn go" data-c="w">Play White</button><button class="btn" data-c="b">Play Black</button></div>`
    $('#lv', panel).oninput = e => { const l = LEVELS[e.target.value - 1]; $('#lo', panel).textContent = `${l.n}. ${l.name}`; st.S_().spar.level = l.n; st.S_().spar.t = Date.now(); st.save() }
    panel.onclick = e => { const k = e.target.closest('[data-c]')?.dataset.c; if (!k) return; C.spar = { you: k, lv: st.S_().spar.level, san: [] }; st.saveCur(); m.innerHTML = ''; stop = spar(m) }
    return () => stop?.() // leaving the page must also end a game started from here
  }
  const R = C.spar; you = R.you; lv = LEVELS[R.lv - 1]; c = new Chess(); R.san.forEach(s => c.move(s))
  const [bd, panel] = shell(m), b = new Board(bd, { onMove: x => mine(x.san) }); controls(b)
  const tug = document.createElement('div'); tug.className = 'hud tug'; tug.innerHTML = `<b>You</b><span class="rope" role="img"><i></i></span><b>Level ${lv.n}</b>`; b.host.before(tug)
  let at = 50, slip = null
  const gauge = w => { at = w; $('.rope i', tug).style.width = Math.max(3, Math.min(97, w)) + '%'; $('.rope', tug).setAttribute('aria-label', `Your winning chances: ${Math.round(w)} percent`) }; gauge(50)
  const put = (last, live) => { b.set(c.fen(), { live, flip: you === 'b', last, slide: !!last }); if (last) snd('move') }
  const moves = () => { const h = c.history(); return `<p class="score">${h.map((s, i) => (i % 2 ? '' : `<span>${(i >> 1) + 1}.</span> `) + esc(s)).join(' ')}</p>` }
  const say = (t, x = '') => { panel.innerHTML = `<p class="crumb">Level ${lv.n}, ${lv.name} <span>You are ${colour(you)}</span></p><div role="status"><h2>${t}</h2>${x ? `<p class="say ok">${x}</p>` : ''}</div><ul class="check"><li>What does my opponent want?</li><li>Which of my pieces is worst?</li><li>Can I trade into something better?</li><li>What is the simplest good move?</li></ul>${R.tb ? '' : '<p class="soft">Taking a move back makes the game unrated.</p>'}<form class="type"><label for="san">Move on the board, or type it</label><div><input id="san" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nf3"><button>Play</button></div></form>${moves()}<div class="row"><button type="button" class="quiet" data-e="back">Take back</button><button type="button" class="quiet" data-e="resign">Resign</button></div>` }
  const keep = () => { R.san = c.history(); st.saveCur() }
  async function mine(san) { const mv = c.move(san), n = c.history().length; keep(); b.set(c.fen(), { flip: you === 'b', last: mv }); await b.strike(mv); if (!alive || c.history().length !== n) return; if (c.isGameOver()) return end(); say('It is thinking...'); await theirs(mv) }
  async function theirs(my) {
    const n = c.history().length, same = k => alive && c.history().length === k
    try {
      const [e0] = await think(c.fen(), { depth: 8 }); if (!same(n)) return
      const was = at, stood = 100 - winp(e0.cp); let x = ''; gauge(stood)
      if (my && slip?.n === n) { if (stood >= slip.w - 6) { x = 'You punished the slip.'; b.fx.pop(my.to, 'Punished', 'crit'); snd('crit'); if (!R.tb) bump(4) } else x = 'They slipped and you let it go. Look for checks and captures first.' }
      else if (my && was - stood > 14) { x = 'That gave ground. Steady.'; b.fx.pop(my.to, 'Ouch', 'hurt') }
      slip = null; const known = book(), s = known || await reply(c, lv); await wait(120); if (!same(n)) return
      const mv = c.move(s); keep(); b.set(c.fen(), { live: true, flip: you === 'b', last: mv }); const hit = b.strike(mv); if (c.isGameOver()) { await hit; return end() } say(`${esc(mv.san)}. Your move`, x)
      const [e1] = await think(c.fen(), { depth: 9 }); if (!same(n + 1)) return
      let now = winp(e1.cp); gauge(now); if (known || now - stood < 14 || now < 52) return
      now = Math.min(now, winp((await think(c.fen(), { depth: 12 }))[0].cp)); if (!same(n + 1)) return // a second, deeper look before calling it
      if (now - stood >= 14) { slip = { n: n + 2, w: now }; b.fx.banner('Strike now'); snd('ok', 4); const h = $('[role=status] h2', panel); if (h) h.textContent = `${mv.san} is a slip. Strike` }
    }
    catch (x) { if (x.message !== 'cancelled') console.error(x), say('The engine is not answering. Reload the page.') }
  }
  const end = (resigned) => {
    const lost = resigned || (c.isCheckmate() && c.turn() === you), draw = !resigned && !c.isCheckmate(), P = st.S_().spar; let note = ''
    if (draw) P.d++; else if (lost) { P.l++; P.run = (P.run || 0) + 1; if (P.run >= 2 && P.level > 1) { P.level--; P.run = 0; note = `Next game is at level ${P.level}.` } } else { P.w++; P.run = 0; if (P.level < 8 && R.lv === P.level) { P.level++; note = `Next game is at level ${P.level}.` } }
    P.t = Date.now(); st.save(); C.spar = null; st.saveCur(); put(null, false); gauge(lost ? 0 : draw ? 50 : 100); const d = R.tb ? 0 : rateGame([500, 750, 1000, 1300, 1600, 1900, 2250, 2600][lv.n - 1], lost ? 0 : draw ? .5 : 1)
    b.fx.banner(lost ? (resigned ? 'Towel in' : 'Knocked out') : draw ? 'Draw' : 'Knockout', 'ko' + (lost ? ' bad' : '')); snd(lost ? 'no' : 'ko')
    review(lost ? 'You lost this one' : draw ? 'A draw' : 'You won', `${R.tb ? 'You took a move back, so this one is unrated.' : `<span class="rt ${d > 0 ? 'up' : 'dn'}">${fmt(d)} rating</span>`} ${note}`)
  }
  async function review(title, note) {
    const h = c.history({ verbose: true }), mine = h.map((x, i) => [x, i]).filter(([x]) => x.color === you), bad = []
    panel.innerHTML = `<h1>${title}</h1><p>${note}</p><p id="rv" role="status">Looking through your moves...</p><progress max="${mine.length}" value="0"></progress>`
    try {
      for (const [k, [x, i]] of mine.entries()) {
        const L = await think(x.before, { depth: 10, multipv: 3 }); if (!alive) return
        const c0 = new Chess(x.before), list = L.map(r => [toSan(x.before, r.pv, 1)[0], r.cp]); let cp = list.find(y => y[0] === x.san)?.[1]; if (cp === undefined) cp = (await scoreMove(x.before, x.san, 10)).cp
        const loss = winp(L[0].cp) - winp(cp); if (loss > 9) { if (!list.some(y => y[0] === x.san)) list.push([x.san, cp]); bad.push({ i, san: x.san, best: list[0][0], loss, fen: c0.fen(), list, line: toSan(x.before, L[0].pv, 4) }) }
        const pr = $('progress', panel); if (pr) pr.value = k + 1
      }
    } catch { /* leaving the page stops the review */ return }
    bad.sort((a, b2) => b2.loss - a.loss); const top = bad.slice(0, 3)
    for (const x of top) { const k = 'own:' + x.fen.split(' ').slice(0, 4).join('_'); st.S_().own[k] = { fen: x.fen, best: x.best, list: x.list, from: `your game on ${new Date().toLocaleDateString()}`, t: Date.now() }; st.schedule(st.S_().rev, k, false) }
    panel.innerHTML = `<h1>${title}</h1><p>${note}</p>${top.length ? `<p>${top.length === 1 ? 'One move' : `These ${top.length} moves`} cost you most. ${top.length === 1 ? 'It comes' : 'They come'} back tomorrow in Recall.</p><ul class="gamelist">${top.map((x, n) => `<li><b>${(x.i >> 1) + 1}</b><div><button type="button" class="link" data-m="${n}">You played ${esc(x.san)}</button><p>Better was ${esc(x.best)}${x.line.length > 1 ? `, for example ${x.line.map(esc).join(' ')}` : ''}</p></div></li>`).join('')}</ul>` : '<p>No serious mistakes. Well played.</p>'}<div class="row"><a class="btn" href="#spar">New game</a><a class="quiet" href="#today">Back to today</a></div>`
    panel.onclick = e => { const x = top[e.target.closest('[data-m]')?.dataset.m]; if (!x) return; const q = new Chess(x.fen), a = q.move(x.san); q.undo(); const z = q.move(x.best); b.set(x.fen, { flip: you === 'b', arrows: [{ from: a.from, to: a.to, kind: 'mine' }, { from: z.from, to: z.to, kind: 'his' }] }) }
  }
  panel.addEventListener('submit', e => { e.preventDefault(); const t = typed(c.fen(), $('#san', panel).value); if (t && b.live) mine(t.san) })
  panel.addEventListener('click', e => { const k = e.target.closest('[data-e]')?.dataset.e; if (k === 'resign') { cancel(); end(true) } if (k === 'back' && b.live && c.history().length > 1) { c.undo(); c.undo(); R.tb = true; slip = null; keep(); put(null, true); say('Your move') } })
  put(null, c.turn() === you); say(c.turn() === you ? 'Your move' : 'It is thinking...'); if (c.turn() !== you) theirs()
  return () => { alive = false }
}
