// Habits, progress, and the reasons behind the design.
import { $, esc, D, st, plural, HABITS, fromKey, shuffle, habit } from './core.js'
import { drill, setArea } from './app.js'
import { TITLES, HIM, rating, titleOf, nextTitle, chip } from './elo.js'

export function habits(m, id) {
  const h = habit(id), S = st.S_()
  if (h) {
    setArea('recall')
    const keys = shuffle(D.games.flatMap(g => Object.entries(g.t).filter(([p, t]) => t.includes(id) && (+p >= 14 || id === 'develop')).map(([p]) => `${g.id}:${p}`)).filter(k => { const i = k.lastIndexOf(':'), g = D.by[k.slice(0, i)], p = k.slice(i + 1), L = g.a[p]; return L[0][1] - L.find(x => x[0] === g.san[p])[1] <= 30 })).slice(0, 6)
    return void drill(m, keys, { title: h.name, schedule: true, finish: ok => `<h2>${ok} of ${keys.length}</h2><p>${h.rule}</p><a class="btn go" href="#habits">All habits</a>` })
  }
  const rate = x => S.habits[x.id] ? S.habits[x.id][1] / S.habits[x.id][0] : null, weak = HABITS.filter(x => (S.habits[x.id]?.[0] || 0) >= 5).sort((a, b) => rate(a) - rate(b))[0]
  m.innerHTML = `<div class="page"><h1>Nine habits</h1><p class="lead">${weak ? `The one that needs you most right now: <a href="#habits-${weak.id}">${weak.name.toLowerCase()}</a>.` : 'This is how he thought at the board. Every move you study is tied to one of these.'}</p>
    <ul class="habits">${HABITS.map(x => { const r = S.habits[x.id]; return `<li><h2>${x.name}</h2><p><b>${x.rule}</b></p><p>${x.why}</p><div class="meter" role="img" aria-label="${r ? `${r[1]} of ${r[0]} found` : 'Not tried yet'}"><i style="width:${r ? r[1] / r[0] * 100 : 0}%"></i></div><p class="soft">${r ? `Found ${r[1]} of ${r[0]}` : 'Not tried yet'}</p><a class="quiet" href="#habits-${x.id}">Practise six positions</a></li>` }).join('')}</ul></div>`
}

const FAST = 3016, MEAN = 11053, SLOW = 23608
export function progress(m) {
  const S = st.S_(), h = st.hours(), days = Object.entries(S.days).filter(([, d]) => d.n || Object.keys(d.time || {}).length).sort(), last = days.slice(-14)
  const sum = k => days.reduce((x, [, d]) => x + (d[k] || 0), 0), n = sum('n'), his = sum('his'), good = sum('good'), conf = { 1: [0, 0], 2: [0, 0], 3: [0, 0] }, ex = [0, 0]
  for (const [, d] of days) { for (const k in d.conf) { conf[k][0] += d.conf[k][0]; conf[k][1] += d.conf[k][1] } ex[0] += d.ex?.[0] || 0; ex[1] += d.ex?.[1] || 0 }
  const pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'None yet'), at = x => Math.min(100, x / SLOW * 100), sure = conf[3][0] >= 8 ? conf[3][1] / conf[3][0] : null
  const rs = Object.entries(S.ratings).filter(([, r]) => !r.gone).sort((a, b) => a[1].day < b[1].day ? 1 : -1)
  const E = S.elo, r = rating(), nx = nextTitle(r), wk = Object.entries(E.hist).filter(([d]) => d < st.today(Date.now() - 6 * st.DAY)).sort().at(-1)?.[1] ?? 800
  m.innerHTML = `<div class="page"><h1>Progress</h1>
    <section class="elo"><p class="num"><b>${r.toLocaleString()}</b> <span>${titleOf(r)}<br>${E.n ? `${r >= wk ? 'Up' : 'Down'} ${Math.abs(r - wk).toLocaleString()} this week` : 'Everyone starts at 800'}</span></p>
      <ol class="ladder">${[...TITLES.map(([x, t]) => [x || 800, t]), [HIM, 'Capablanca himself']].map(([x, t], i) => `<li class="${(i ? x : 0) <= r ? 'on' : ''}${nx && nx[0] === x ? ' next' : ''}"><b>${i ? x.toLocaleString() : 'Start'}</b>${t}${nx && nx[0] === x ? `<span>${(x - r).toLocaleString()} to go</span>` : ''}</li>`).join('')}</ol>
      <p>This is a training rating. Right answers push it up, more for hard positions and bigger stakes. Finished rounds and fights add to it, and so does the first answer of each day. Misses cost less than wins pay, so it will read higher than a real rating. ${HIM.toLocaleString()} is his best five-year average on <a href="https://en.chessbase.com/post/arpad-emre-elo-100th-anniversary">Arpad Elo's list</a>.</p></section>
    <section><h2>${h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString()} hours of real practice</h2>
      <div class="road"><i style="width:${Math.max(.6, at(h))}%"></i><b style="left:${at(FAST)}%"><span>${FAST.toLocaleString()}</span>fastest master</b><b style="left:${at(MEAN)}%"><span>${MEAN.toLocaleString()}</span>average</b><b class="end" style="left:100%"><span>${SLOW.toLocaleString()}</span>slowest</b></div>
      <p>These are the hours it took players in one study to reach master level. Some passed 25,000 without getting there, so the title is not a promise. The hours are the part you control. At one hour a day, ${FAST.toLocaleString()} hours is about 8 years; at three, under 3.</p>
      <label for="pr">Hours of serious chess before this app</label><input id="pr" type="number" min="0" max="50000" inputmode="numeric" value="${S.prior || ''}" placeholder="0"></section>
    ${n ? `<section class="figs"><div><b>${pc(his, n)}</b><span>his exact move</span></div><div><b>${pc(good, n)}</b><span>his move or one as good</span></div><div><b>${pc(ex[1], ex[0])}</b><span>right reason</span></div><div><b>${n.toLocaleString()}</b><span>positions answered</span></div></section>` : ''}
    <section><h2>Last 14 training days</h2>${last.length ? `<div class="days">${last.map(([d, x]) => { const t = Object.values(x.time || {}).reduce((a, b) => a + b, 0) / 60; return `<div title="${d}: ${Math.round(t)} min"><i style="height:${Math.min(100, t / 60 * 100)}%"></i><span>${+d.slice(8)}</span></div>` }).join('')}</div><p class="soft">A full column is one hour. Days off are fine. Nothing resets.</p>` : '<p>Your days will appear here after your first session.</p>'}</section>
    <section><h2>Do you know what you know?</h2><p>${sure === null ? 'Tell the app how sure you are before each move. After a while you will see whether your confidence can be trusted.' : sure > .85 ? 'When you say you are certain, you are usually right. Trust it.' : 'You feel certain more often than you are right. Slow down exactly when it feels obvious.'}</p>
      ${n ? `${['Probe', 'Strike', 'All in'].map((t, i) => { const [a, b] = conf[i + 1]; return `<div class="cal"><span>${t}</span><div class="meter"><i style="width:${a ? b / a * 100 : 0}%"></i></div><b>${a ? Math.round(b / a * 100) + '%' : 'none'}</b></div>` }).join('')}<p class="soft">Share of good moves at each level of confidence.</p>` : ''}</section>
    <section><h2>Your real rating</h2><p>The number at the top is for training. This one is the honest test. Play rated games online or at a club and note the number once a week.</p><form id="rf"><div class="row"><span><label for="rn">Rating</label><input id="rn" type="number" min="100" max="3500" inputmode="numeric" required></span><span><label for="rw">Where</label><input id="rw" maxlength="40" placeholder="Club, website" required></span><button class="btn">Add</button></div></form>
      <ul class="gamelist">${rs.slice(0, 20).map(([k, r]) => `<li><b>${esc(r.r)}</b><div><p>${esc(r.site)}, ${esc(r.day)}</p></div><button type="button" class="quiet" data-rm="${k}">Remove</button></li>`).join('')}</ul></section>
    <section><h2>Backup</h2><p>Your progress is saved in ${st.where}.</p><div class="row"><button type="button" class="quiet" id="cp">Copy a backup</button><button type="button" class="quiet" id="rs">Restore from a backup</button></div><div id="bk" hidden><label for="bt">Paste your backup</label><textarea id="bt" rows="3"></textarea><button type="button" class="btn" id="bg">Restore</button></div><p id="bm" class="soft" role="status"></p></section></div>`
  $('#pr', m).onchange = e => { st.S_().prior = Math.max(0, +e.target.value || 0); st.save(); progress(m) }
  $('#rf', m).onsubmit = e => { e.preventDefault(); st.S_().ratings[Date.now().toString(36)] = { r: +$('#rn', m).value, site: $('#rw', m).value.trim(), day: st.today(), t: Date.now() }; st.save(); progress(m) }
  m.onclick = e => { const k = e.target.closest('[data-rm]')?.dataset.rm; if (k) { st.S_().ratings[k] = { gone: 1, t: Date.now(), day: '' }; st.save(); progress(m) } }
  $('#cp', m).onclick = async () => { const t = st.exportText(); try { await navigator.clipboard.writeText(t); $('#bm', m).textContent = 'Copied. Paste it somewhere safe.' } catch { $('#bk', m).hidden = false; $('#bt', m).value = t; $('#bt', m).select(); $('#bm', m).textContent = 'Copying was blocked. Select the text above and copy it.' } }
  $('#rs', m).onclick = () => { $('#bk', m).hidden = false; $('#bt', m).focus() }
  $('#bg', m).onclick = () => { try { st.importText($('#bt', m).value); progress(m); chip(); $('#bm', m).textContent = 'Restored.' } catch { $('#bm', m).textContent = 'That text is not a backup from this app.' } }
  return () => { m.onclick = null }
}

export function method(m) {
  const R = [
    ['He shows you first', 'Beginners learn more from seeing worked examples than from being thrown in cold: a medium effect across dozens of maths studies. So each round is shown before you play it, and rounds get longer as you improve. The rematch on a later day is without help, because recalling is what makes it stick.', 'Barbieri and others, 2023', 'https://link.springer.com/content/pdf/10.1007/s10648-023-09745-1.pdf'],
    ['You explain, not only guess', 'Adults learning chess who predicted moves and explained them understood more and won more test games. Predicting alone was no better than watching.', 'de Bruin, Rikers and Schmidt, 2007', 'https://repub.eur.nl/pub/66197'],
    ['A wrong move goes back', 'You see the reply that punishes it, the piece returns, and you try again with a stronger hint each time. Getting an answer yourself beats being shown it, as long as you find out what was right.', 'Dunlosky, 2013', 'https://www.aft.org/ae/fall2013/dunlosky'],
    ['Missed positions come back later', 'Testing yourself and spreading practice out were the two best-rated study methods in a large review. The gaps here grow from 1 day to 150.', 'Dunlosky, 2013', 'https://www.aft.org/ae/fall2013/dunlosky'],
    ['You rest in the middle', 'Quiet rest right after learning reduces forgetting. The effect is small to medium, and smaller in young adults.', 'Meta-analysis of wakeful rest', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12808189/'],
    ['You stop after an hour', 'Short breaks reduce fatigue, and hard thinking may need longer ones. No study fixes a perfect session length. An hour is short enough to do well and repeat tomorrow.', 'Albulescu and others, 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9432722/'],
    ['You sleep on it', 'Losing a night of sleep clearly hurts new learning.', 'Newbury and others, 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8893218/'],
    ['You say how sure you are', 'Training people to plan, check and judge their own learning helped university students, with an overall effect that was small to medium.', 'Theobald, 2021', 'https://doi.org/10.1016/j.cedpsych.2021.101976'],
    ['Exposure matters more than IQ', 'Among adults, reasoning ability and chess skill are only weakly linked (r = 0.11). The link is stronger in young players and beginners.', 'Burgoyne and others, 2016', 'https://researchonline.lse.ac.uk/id/eprint/102241'],
    ['The word route', 'Ordinary adults trained this way for six weeks came close to memory champions on word lists, and kept most of it four months later.', 'Dresler and others, 2017', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5439266/'],
    ['What it will not do', 'Reviews find that chess and memory training rarely improve unrelated skills. What you can take elsewhere is the way of learning: test yourself, explain, space it out, rest. Your cards is there for that.', 'Sala and Gobet, 2017', 'https://livrepository.liverpool.ac.uk/3030311/']]
  m.innerHTML = `<div class="page"><h1>Why it is built this way</h1><ul class="habits">${R.map(([t, x, s, u]) => `<li><h2>${t}</h2><p>${x}</p><p class="soft">${u ? `<a href="${u}">${s}</a>` : s}</p></li>`).join('')}</ul>
    <h2>About the moves</h2><p>${plural(D.games.length, 'game')} are loaded, most of them from the Capablanca file at <a href="https://www.pgnmentor.com/files.html">PGN Mentor</a>. Every move was replayed for legality and scored with Stockfish 16. Three famous exhibition games are not in that file and are marked as unconfirmed. The labels for ideas come from simple rules, so now and then a label will miss the point. The engine you play is Stockfish, compiled to JavaScript by Niklas Fiekas and released under the GNU GPL v3 (<a href="https://github.com/niklasf/stockfish.js">source</a>). Move rules by chess.js. Piece drawings by Cburnett, CC BY-SA 3.0.</p></div>`
}
