// Turns a published PGN collection into the format build.mjs reads: clean names, ids and openings,
// without the games that are already in tools/games.pgn.
//   node tools/collection.mjs Capablanca.pgn outFolder [parts]
import fs from 'fs'
import { parsePgn, replay } from './pgn.mjs'
const [src, out, parts = 4] = process.argv.slice(2)
const ECO = `A00 Irregular opening|A01 Larsen's Opening|A02 Bird's Opening|A04 Réti Opening|A10 English Opening|A40 Queen's pawn game|A45 Queen's pawn, Indian|A50 Indian Defence|A51 Budapest Gambit|A53 Old Indian Defence|A56 Benoni Defence|A57 Benko Gambit|A60 Benoni Defence|A80 Dutch Defence|B00 Uncommon King's pawn|B01 Scandinavian Defence|B02 Alekhine Defence|B06 Modern Defence|B07 Pirc Defence|B10 Caro-Kann Defence|B20 Sicilian Defence|C00 French Defence|C20 King's pawn game|C21 Centre Game|C23 Bishop's Opening|C25 Vienna Game|C30 King's Gambit|C40 King's knight opening|C41 Philidor Defence|C42 Petroff Defence|C44 King's pawn game|C45 Scotch Game|C46 Three Knights|C47 Four Knights|C50 Italian Game|C51 Evans Gambit|C53 Giuoco Piano|C55 Two Knights Defence|C60 Ruy Lopez|D00 Queen's pawn game|D06 Queen's Gambit|D07 Chigorin Defence|D08 Albin Counter-Gambit|D10 Slav Defence|D20 Queen's Gambit Accepted|D30 Queen's Gambit Declined|D32 Tarrasch Defence|D35 Queen's Gambit Declined|D43 Semi-Slav Defence|D50 Queen's Gambit Declined|D70 Grünfeld Defence|E00 Queen's pawn, Indian|E01 Catalan Opening|E10 Queen's pawn, Indian|E11 Bogo-Indian Defence|E12 Queen's Indian Defence|E20 Nimzo-Indian Defence|E60 King's Indian Defence`.split('|').map(x => [x.slice(0, 3), x.slice(4)])
const opening = e => ECO.filter(([k]) => k <= e).at(-1)?.[1] || ''
const person = s => {
  const [last, first = ''] = s.split(',').map(x => x.trim())
  if (last === 'Capablanca') return last
  if (last === 'Lasker') return `${first.slice(0, 2)}. Lasker`
  return first ? `${first[0]}. ${last}` : last
}
const FIX = { 'World Championship 12th': 'World Championship, Havana', 'World Championship 13th': 'World Championship, Buenos Aires', 'USA m': 'Match with Marshall, USA', 'Buenos Aires ol f-A': 'Olympiad final, Buenos Aires', 'Buenos Aires ol prel-D': 'Olympiad, Buenos Aires', 'Hastings 3031': 'Hastings 1930/31', Hastings3435: 'Hastings 1934/35', 'Ramsgate schev': 'Ramsgate', 'Berlin Tageblatt+': 'Berlin Tageblatt' }
const event = e => FIX[e] || e.replace(/^(.*) sim$/, 'Simultaneous display, $1').replace(/ m\d*$/, ', match').replace(/ exhibition$/, ', exhibition').replace(/^New York Rice.*/, 'Rice tournament, New York').replace(/ (prel|f)$/, '')
const moves = g => replay(g.tokens).moves.map(m => m.san).join(' ')
const have = new Set(parsePgn(fs.readFileSync(new URL('games.pgn', import.meta.url), 'utf8')).map(moves)), used = {}, res = []
for (const g of parsePgn(fs.readFileSync(src, 'latin1'))) {
  const m = moves(g); if (have.has(m) || !/Capablanca/.test(g.h.White + g.h.Black)) continue
  have.add(m)
  const year = g.h.Date.slice(0, 4), other = (/^Capablanca/.test(g.h.White) ? g.h.Black : g.h.White).split(',')[0]
  const stem = other.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '') + year, n = used[stem] = (used[stem] || 0) + 1
  const tag = { Id: `${stem}_${n}`, Event: event(g.h.Event.trim()), Year: year, White: person(g.h.White), Black: person(g.h.Black), Result: g.h.Result, Opening: opening(g.h.ECO || '') }
  res.push([year, Object.entries(tag).map(([k, v]) => `[${k} "${v}"]`).join('\n') + `\n\n${m} ${g.h.Result}\n`])
}
for (let i = 0; i < parts; i++) fs.writeFileSync(`${out}/part${i}.pgn`, res.filter((_, k) => k % parts === i).map(x => x[1]).join('\n'))
console.log(`${res.length} more games in ${parts} parts`)
