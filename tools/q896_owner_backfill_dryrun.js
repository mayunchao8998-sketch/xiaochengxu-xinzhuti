// 问896 回补干跑：只读两份本地导出，输出清单，绝不连云端、不写任何库。
// 用法：node tools/q896_owner_backfill_dryrun.js <orders.json> <users.json>
//   orders.json＝出库单导出（数组，字段 code/salesManager/salesOpenid/mode/voided）
//   users.json ＝users 导出（数组，字段 name/role/status/_openid/orgUnit）
// 输出三段：可唯一匹配（单号→账号）／匹配不唯一（列出候选）／匹配不到。交审核定，不自动写。
'use strict';
const fs = require('fs');
function plan(orders, users) {
  const act = users.filter(u => u && u.role === 'sales' && u.status === 'active' && u._openid);
  const out = { unique: [], ambiguous: [], none: [] };
  orders.forEach(o => {
    if (!o || o.voided === true || o.mode === 'in') return;
    const nm = String(o.salesManager || '').trim();
    if (!nm || String(o.salesOpenid || '').trim()) return;
    const c = act.filter(u => String(u.name || '').trim() === nm);
    const row = { code: o.code, salesManager: nm };
    if (c.length === 1) out.unique.push(Object.assign(row, { account: c[0].name, orgUnit: c[0].orgUnit || '', _id: c[0]._id }));
    else if (c.length > 1) out.ambiguous.push(Object.assign(row, { candidates: c.map(u => ({ _id: u._id, name: u.name, orgUnit: u.orgUnit || '' })) }));
    else out.none.push(row);
  });
  return out;
}
module.exports = { plan };
if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  if (!a || !b) { console.log('用法：node tools/q896_owner_backfill_dryrun.js <orders.json> <users.json>'); process.exit(1); }
  const r = plan(JSON.parse(fs.readFileSync(a, 'utf8')), JSON.parse(fs.readFileSync(b, 'utf8')));
  console.log('【问896 回补干跑·不写云端】可唯一匹配 ' + r.unique.length + '／匹配不唯一 ' + r.ambiguous.length + '／匹配不到 ' + r.none.length);
  r.unique.forEach(x => console.log('唯一\t' + x.code + '\t' + x.salesManager + '\t→ ' + x.account + '（' + x.orgUnit + '）'));
  r.ambiguous.forEach(x => console.log('不唯一\t' + x.code + '\t' + x.salesManager + '\t候选 ' + x.candidates.map(c => c.name + '/' + c.orgUnit).join('、')));
  r.none.forEach(x => console.log('无匹配\t' + x.code + '\t' + x.salesManager));
}
