// -*- coding: utf-8 -*-
// d3213 · 问088 L032：示范换血（总数不加、仅参考不动、岗位分布不变，换进 0 吨与负库存边缘示范）。
// 反证：用换血前（git HEAD~ 内容）跑同一组检查，边缘断言必须变红。
const path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const fs = require('fs');
const FILE = 'cloudfunctions/ai/guide_shots.json';
const now = JSON.parse(fs.readFileSync(path.join(L.ROOT, FILE), 'utf8'));
function checks(d) {
  const r = [];
  r.push(['总条数 90', d.length === 90]);
  r.push(['仅参考 15 条且是前 15 条', d.filter(x => x['仅参考']).length === 15 && d.slice(0, 15).every(x => x['仅参考'])]);
  r.push(['有 0 吨在库的边缘示范', d.some(x => /边缘零吨/.test(x['类型']) && /0\.000 吨/.test(x['标准回答']))]);
  r.push(['有负库存的边缘示范', d.some(x => /负库存/.test(x['类型']) && /-12\.500 吨/.test(x['标准回答']))]);
  r.push(['有 0 吨成交的边缘示范', d.some(x => /零吨成交/.test(x['类型']))]);
  r.push(['条目字段齐全', d.every(x => ['岗位', '类型', '问题', '工具返回', '标准回答', '体现的守则条目'].every(k => x[k] !== undefined))]);
  return r;
}
const dist = d => JSON.stringify(d.reduce((m, x) => (m[x['岗位']] = (m[x['岗位']] || 0) + 1, m), {}));
let before;
const base = process.env.BASE_REF || '1ff6cf55';   // 2026-10-24 审核：原钉 204b364c 不在任何分支上，主仓取不到会假红；1ff6cf55 是 L032 换血提交 44876058 的上一版，guide_shots.json 与 204b364c 同一 blob c3784472
try { before = JSON.parse(cp.execSync('git show ' + base + ':' + FILE, { cwd: L.ROOT, maxBuffer: 1 << 26 }).toString()); } catch (e) { before = null; }
checks(now).forEach(([n, v], i) => L.ok(v, (i + 1) + ' ' + n));
L.ok(before && dist(before) === dist(now), '7 各岗位条数分布与换血前一致 ' + dist(now));
L.ok(before && before.slice(0, 15).every((x, i) => JSON.stringify(x) === JSON.stringify(now[i])), '8 前 15 条仅参考原样');
L.ok(before && now.filter((x, i) => JSON.stringify(x) !== JSON.stringify(before[i])).length === 3, '9 只换了 3 条');
const bad = before ? checks(before).filter(([n, v]) => !v).length : 0;
L.ok(bad >= 3, '10 反证：换血前的内容跑同一组检查，边缘断言红 ' + bad + ' 条');
L.done(__filename, {});
