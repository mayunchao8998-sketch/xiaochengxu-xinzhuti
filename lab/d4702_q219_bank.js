// -*- coding: utf-8 -*-
// d4702 问219-5：回归卷全跑，与 lab/ai_bank/score219_baseline.json 比，只许升不许降；新增 --write 才重写基线（升了才写）。
const fs = require('fs'), path = require('path');
const G = require('./ai_bank/gen219.js'), BF = path.join(__dirname, 'ai_bank', 'score219_baseline.json');
const cs = G.cases(), bad = [];
cs.forEach(c => { let r = false; try { r = !!c.ok(); } catch (e) { r = false; } if (!r) bad.push(c.id); });
const score = cs.length - bad.length;
bad.forEach(b => console.log('FAIL', b));
let base = { score: 0 }; try { base = JSON.parse(fs.readFileSync(BF, 'utf8')); } catch (e) {}
if (process.argv.indexOf('--write') >= 0 && score >= base.score) fs.writeFileSync(BF, JSON.stringify({ total: cs.length, score: score }, null, 1));
const ok = score >= base.score && !bad.length;
console.log(ok ? 'd4702 全绿 ' + score + '/' + cs.length + '（基线 ' + base.score + '）' : '红 ' + score + '/' + cs.length + '（基线 ' + base.score + '）'); process.exit(ok ? 0 : 1);
