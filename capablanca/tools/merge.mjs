// Joins the parts written by build.mjs, oldest game first:  node tools/merge.mjs out.json part.json ...
import fs from 'fs'
const [out, ...parts] = process.argv.slice(2)
const all = parts.flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8'))).sort((a, b) => a.year - b.year || a.id.localeCompare(b.id))
if (new Set(all.map(g => g.id)).size !== all.length) throw new Error('two games share an id')
for (const g of all) for (const k of ['title', 'intro', 'lesson']) if (!g[k]) delete g[k]
for (const g of all) if (!Object.keys(g.notes).length) delete g.notes
fs.writeFileSync(out, '[\n' + all.map(g => JSON.stringify(g)).join(',\n') + '\n]\n')
console.log(`${all.length} games, ${(fs.statSync(out).size / 1048576).toFixed(2)} MB`)
