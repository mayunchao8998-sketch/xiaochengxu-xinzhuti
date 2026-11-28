// X-08（台账逐动作路径之四）：392 格的结构与「候选动作」字段。
// 每格列出的动作名必须是服务端真实存在的 case；每个动作的岗位／状态要与权限表一一对应；台账不得把任何格写成已验。
// 闻喜库行只数行数、不判断内容（闻喜库保持原状）。
const fs = require('fs'), path = require('path');
const ledger = require('./v14ledger');
const perm = require('../cloudfunctions/api/permtable');
const ST12 = require('../cloudfunctions/api/state12');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
const cases = new Set([...src.matchAll(/case '([A-Za-z0-9_]+)':/g)].map(m => m[1]));
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
const kinds = ['plan', 'order', 'custstock', 'request'];
const states = Object.keys(ST12.STATES);
const rows = ledger.render().split('\n').filter(l => /^\| (plan|order|custstock|request) \| /.test(l)).map(l => l.split(' | ').map(s => s.replace(/^\| /, '').replace(/ \|$/, '')));
ok(rows.length === 4 * 7 * 14, '登记格总数 392（四类业务 × 七岗 × 十四态），实际 ' + rows.length);
const seen = new Set(rows.map(r => r[0] + '/' + r[1] + '/' + r[2]));
ok(seen.size === rows.length, '没有重复格');
ok(kinds.every(k => roles.every(r => states.every(s => seen.has(k + '/' + r + '/' + s)))), '每个 业务×岗位×状态 组合都有一格');
ok(rows.every(r => r.length === 8), '每格八列齐全');
ok(rows.every(r => r[7] === '未逐动作验证'), '台账不虚报：392 格全部如实标「未逐动作验证」');
let withActs = 0, missing = [], mismatch = [];
for (const r of rows) {
  const [k, role, st, , acts] = r;
  const want = perm.RULES.filter(x => x.kind === k && x.states.includes(st) && x.roles[role]).map(x => x.action);
  const got = acts === '无候选写动作' ? [] : acts.split('、').map(a => a.replace(/\(.*$/, ''));
  if (got.length) withActs++;
  if (JSON.stringify(got) !== JSON.stringify(want)) mismatch.push(k + '/' + role + '/' + st);
  got.forEach(a => { if (!cases.has(a)) missing.push(a + '@' + k + '/' + role + '/' + st); });
}
ok(mismatch.length === 0, '候选动作与权限表逐格一致' + (mismatch.length ? '：' + mismatch.slice(0, 3).join(',') : ''));
ok(missing.length === 0, '每个候选动作名都是服务端真实 case' + (missing.length ? '：' + missing.slice(0, 3).join(',') : ''));
ok(withActs > 0, '有候选动作的格 ' + withActs + ' 个，空格 ' + (rows.length - withActs) + ' 个（空格不等于可读）');
if (bad) { console.log('❌ d818 有 ' + bad + ' 项失败'); process.exit(1); }
console.log('✅ d818 全部通过');
