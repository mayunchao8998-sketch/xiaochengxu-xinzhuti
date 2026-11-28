// 将真实模块在加载时改坏；不写文件、不碰并行文件；每项必须出现行为断言失败，finally恢复加载器。
'use strict';
const Module = require('module'), fs = require('fs');
const { cases } = require('./facts.test');
const sourceCases = require('./source.test').cases;
const F = require('./fixtures');
const target = F.FN_DIR + 'source-facts.js';
const changes = [
  ['字形不归一', 'AF01', 'const key = specKey(row && row.spec);', 'const key = String(row && row.spec);'],
  ['负吨当出库', 'AF01', 'returnMilli: Math.max(0, -r.milli)', 'returnMilli: 0'],
  ['回填后仍占', 'AF01', "p.orderId === undefined || p.orderId === null || p.orderId === ''", 'true'],
  ['锁货不占', 'AF01', "p.status === 'locked'", 'false'],
  ['直发混库存', 'AF01', "if (o.mode === 'direct') return;", ''],
  ['错公司认领', 'AF03', 'own[0].companyKey === p.companyKey', 'true'],
  ['信号scope可信', 'AF03', "scopeKey: 'co:' + p.companyKey", "scopeKey: p.scopeKey || ('co:' + p.companyKey)"],
  ['坏订单仍出半截', 'AF02', "orderOk = false; missing.push", "orderOk = true; missing.push"],
  ['未知在途当0', 'AF01', 'inTransitMilli: null', 'inTransitMilli: 0'],
  ['不报占用源缺失', 'D03', "if (!planOk) missing.push({ source: 'stock', code: 'OCCUPANCY_SOURCE_INCOMPLETE', dep: 'plans' });", ''],
  ['计数差异被吞', 'AF05', "if (!Number.isSafeInteger(manifest.countAfter) || manifest.countAfter !== b.rows.length) return out('SOURCE_COUNT_MISMATCH');", ''],
  ['锁货坏行被吞', 'AF06', "if (OCC(p) || LIVE.includes(p.status)) throw new Error('FACT_ROW_INVALID');", ''],
  ['同计划需求不汇总', 'AF06', 'if (existing) { existing.quantityMilli', 'if (false) { existing.quantityMilli'],
  ['不列库存层差异', 'AF06', "facts.missing.push({ source: 'stock', code: 'STOCK_LAYER_DISCREPANCY', specKey: s.specKey });", ''],
  ['用户投影泄露电话', 'AF01', 'userFacts[u._id] = { companyKey: u.companyKey };', 'userFacts[u._id] = { companyKey: u.companyKey, phone: u.phone };'],
  ['内部标记当客户', 'AF03', "customerRef: typeof p.companyKey === 'string' && p.companyKey.charAt(0) !== '#' ? p.companyKey : null", "customerRef: typeof p.companyKey === 'string' ? p.companyKey : null"],
  ['资料旧单集中冒出', 'AF04', 'if (bjDayNo(day) - bjDayNo(o.date) <= 30) signals.push', 'if (true) signals.push'],
  ['30天误缩29天', 'AF04', '<= 30) signals.push', '<= 29) signals.push'],
  ['30天误扩31天', 'AF04', '<= 30) signals.push', '<= 31) signals.push'],
  ['成本改名泄露', 'AF01', 'salesUserId: manager(o) });', 'salesUserId: manager(o), zz: (o.items[line] || {}).costPrice });']
];
(async () => {
  let good = 0;
  for (const [name, id, from, to] of changes) {
    const original = Module._extensions['.js']; let loaded = false, bad = 0;
    Module._extensions['.js'] = function (m, file) {
      if (file !== (id === 'AF05' || from.includes('STOCK_LAYER_DISCREPANCY') ? F.FN_DIR + 'source.js' : target)) return original(m, file);
      const s = fs.readFileSync(file, 'utf8');
      if (!s.includes(from)) throw new Error('MUTATION_TARGET_MISSING');
      loaded = true; m._compile(s.replace(from, to), file);
    };
    try { await cases.concat(sourceCases).find(c => c.id === id).fn((ok, msg) => { console.log(ok ? 'PASS' : 'RED', name, msg); if (!ok) bad++; }); }
    finally { Module._extensions['.js'] = original; F.fresh(); }
    console.log('反证', name, '命中', loaded, '红', bad);
    if (loaded && bad > 0) good++;
  }
  console.log('A1反证：通过 ' + good + '、失败 ' + (changes.length - good));
  process.exit(good === changes.length ? 0 : 1);
})();
