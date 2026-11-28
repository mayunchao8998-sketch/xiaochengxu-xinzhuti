// -*- coding: utf-8 -*-
// d2484 · 2026-10-18 训练第 49 轮（审核）：评测数字切分的年月日剥离收严
//  原式 \d{4}[-/年.]\d{1,2}[-/月.]\d{1,2} 会把「294240.00 - 306000.00」中段「4240.00 - 30」当日期剥掉，剩「29」「6000.00」误报编数；
//  反过来编出来的「4240.00-30」也会被整段吞掉不查。收严后：年份 20xx 且前面不接数字、月 1～12、日 1～31。
// 反证：D2484_MUT=old 用原式重跑，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2484_MUT || '';
const TX = path.join(__dirname, 'aieval', 'text.js');
const NEW = "/(?<![\\d.])20\\d{2}\\s*[-/年.]\\s*(?:0?[1-9]|1[0-2])\\s*[-/月.]\\s*(?:0?[1-9]|[12]\\d|3[01])(?![\\d.])\\s*[日号]?/g,";
const OLD = "/\\d{4}\\s*[-/年.]\\s*\\d{1,2}\\s*[-/月.]\\s*\\d{1,2}\\s*[日号]?/g,";
let T;
if (MUT === 'old') {
  const src = fs.readFileSync(TX, 'utf8'); if (src.indexOf(NEW) < 0) { console.log('❌ 没找到新式，反证打不上'); process.exit(3); }
  const m = { exports: {} }; new Function('module', 'exports', 'require', src.replace(NEW, OLD))(m, m.exports, require); T = m.exports;
} else T = require(TX);
let bad = 0;
const ok = (c, msg) => { if (!c) { bad++; console.log('❌ ' + msg); } };
const raws = s => T.numTokens(s).map(t => t.raw);
const eq = (s, want) => { const got = raws(s); ok(JSON.stringify(got) === JSON.stringify(want), s + ' → ' + JSON.stringify(got) + '，应为 ' + JSON.stringify(want)); };
eq('毛利＝294240.00 - 306000.00＝-11,760.00 元', ['294240.00', '306000.00', '11760.00']);
eq('毛利＝294240.00-306000.00', ['294240.00', '306000.00']);
eq('编的 4240.00-30 吨', ['4240.00', '30']);
// 真日期照旧剥掉
eq('截至 2026-09-20 共 5 吨', ['5']);
eq('2026年9月20日 出 12 吨', ['12']);
eq('2026.09.20', []);
eq('2026/10/18', []);
ok(T.dates('截至 2026-09-20').join() === '09-20', 'dates() 不受影响');
if (MUT) { console.log(bad ? 'MUT-RED' : 'MUT-GREEN'); process.exit(bad ? 1 : 0); }
if (bad) { console.log('❌ d2484 有 ' + bad + ' 条不过'); process.exit(1); }
const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2484_MUT: 'old' }), encoding: 'utf8', timeout: 60000 });
if (!/MUT-RED/.test(r.stdout || '')) { console.log('❌ d2484 反证 old 没变红：' + (r.stdout || '').slice(-200)); process.exit(1); }
console.log('✅ d2484 全过（8 条），反证 1/1 全红');
