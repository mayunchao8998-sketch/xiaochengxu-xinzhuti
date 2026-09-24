const want = new Set(['add','sfc','saleinvoice','plan','market','request','welcome','approve','custstock','planapprove','mine','detail','myplan','register']);
const srcs = ['flow87-63补渲.js','flow80-复核第二批.js','flow89-复核第四批.js','flow92-复核开关.js','flow68-我的页定稿.js','flow75-定稿9到12.js','flow90-复核第五批.js','flow85-复核第三批.js'];
const out = []; const seen = new Set();
for (const f of srcs) { let c; try { c = require('../' + f); } catch (e) { console.error('skip', f, e.message); continue; }
  for (const r of (c.rows || [])) { const key = r[2]; for (const [pk, cap] of r[3]) { const pg = pk.split('#')[0]; if (!want.has(pg)) continue;
    const id = f + '|' + key + '|' + pk; if (seen.has(id)) continue; seen.add(id);
    const d = c[key] && c[key][pk]; if (!d) continue; out.push({ f, key, pk, cap: (r[0] || '') + ' ' + (cap || ''), role: key }); } } }
require('fs').writeFileSync(__dirname + '/list.json', JSON.stringify(out, null, 1)); console.log(out.length, [...new Set(out.map(o => o.pk.split('#')[0]))].join(','));
