// 问1066-1：expertIngest 新增 kind:"data"（行情数据点）的正反例 ＋ 观点链路基线（d6964 在仓库里不存在，这里补一份同类基线）。
// 纯内存桩；运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d7442_expert_data.js
'use strict';
const core = require('../cloudfunctions/expertIngest/core.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };

function mkDb() {
  const S = {};
  return {
    S,
    collection(n) {
      S[n] = S[n] || {};
      return {
        doc(id) {
          return {
            async get() { if (!S[n][id]) { const e = new Error('document not exist'); e.errCode = -1; throw e; } return { data: S[n][id] }; },
            async set(o) { S[n][id] = o.data; return {}; },
          };
        },
      };
    },
  };
}
const KEY = 'k-test';
const NOW = Date.UTC(2026, 10, 14, 2, 0, 0);
const ev = (body, key) => ({ httpMethod: 'POST', headers: key === null ? {} : { 'X-Ingest-Key': key === undefined ? KEY : key }, body: JSON.stringify(body) });
const run = async (db, body, key, hy) => {
  const r = await core.handle(ev(body, key), { db, hy: hy || (async () => { throw new Error('data 不许走混元'); }), key: KEY, now: NOW });
  return { code: r.statusCode, b: JSON.parse(r.body) };
};
const D = o => Object.assign({ kind: 'data', metric: 'rb_futures_close', region: '全国', spec: '螺纹钢主力', value: 3120, unit: '元/吨', asOf: '2026-11-13', source: '上期所', url: 'https://example.com/a' }, o || {});

(async () => {
  console.log('【一】kind:"data" 正例');
  let db = mkDb(), r = await run(db, D());
  ok(r.code === 200 && r.b.ok && r.b.kind === 'data', '合法数据点收下');
  const rows = Object.values(db.S.market_data || {});
  ok(rows.length === 1 && rows[0].value === 3120 && rows[0].metric === 'rb_futures_close' && rows[0].asOf === '2026-11-13' && rows[0].url === 'https://example.com/a', '原样入 market_data');
  ok(!db.S.expert_views && !db.S.expert_rejected && !db.S.expert_ingest_cnt, '不碰观点三个集合、不占每日 30 条限额');
  r = await run(db, D({ value: 9999 }));
  ok(r.code === 200 && r.b.duplicate === true && Object.values(db.S.market_data)[0].value === 3120, '同 metric+region+spec+asOf 算重复、不覆盖');
  r = await run(db, D({ asOf: '2026-11-12' }));
  ok(r.code === 200 && !r.b.duplicate && Object.keys(db.S.market_data).length === 2, '换日期不算重复');
  r = await run(db, D({ spec: '螺纹钢次主力' }));
  ok(!r.b.duplicate && Object.keys(db.S.market_data).length === 3, '换 spec 不算重复');
  r = await run(db, D({ metric: 'policy', value: '工信部：2026 年继续压减粗钢产量', unit: '' }));
  ok(r.code === 200 && r.b.ok && Object.values(db.S.market_data).some(x => x.metric === 'policy' && /压减粗钢/.test(x.value)), 'policy 的 value 放原文要点');
  const all = ['rb_futures_close', 'rb_futures_oi', 'ore_62', 'coke', 'coking_coal', 'scrap', 'mysteel_social_stock', 'mysteel_mill_stock', 'apparent_demand', 'output', 'bf_rate', 'eaf_rate', 'spot_price', 'mill_adjust', 'deal_volume', 'policy'];
  ok(core.METRICS.join() === all.join(), 'metric 清单与任务书一致（16 项）');

  console.log('【二】kind:"data" 反例');
  db = mkDb();
  r = await run(db, D(), null);
  ok(r.code === 401, '没钥匙 401');
  r = await run(db, D(), 'wrong');
  ok(r.code === 401, '钥匙错 401');
  ok(!db.S.market_data, '钥匙不对一条不写');
  const badCases = [
    ['metric 不在清单', D({ metric: 'gold' })],
    ['缺 metric', D({ metric: undefined })],
    ['asOf 不是日期', D({ asOf: '2026-13-40' })],
    ['asOf 格式不对', D({ asOf: '11/13' })],
    ['value 是字符串（非 policy）', D({ value: '3120' })],
    ['value 是 NaN 字符串', D({ value: 'abc' })],
    ['缺 unit（非 policy）', D({ unit: '' })],
    ['缺 source', D({ source: '' })],
    ['url 不是 https', D({ url: 'http://example.com/a' })],
    ['缺 url', D({ url: undefined })],
    ['policy 的 value 为空', D({ metric: 'policy', value: '', unit: '' })],
  ];
  for (const c of badCases) { const x = await run(db, c[1]); ok(x.code === 400 && x.b.ok === false, c[0] + ' → 400'); }
  ok(!db.S.market_data || Object.keys(db.S.market_data).length === 0, '所有反例一条都没写进库');
  const g = await core.handle({ httpMethod: 'GET', headers: { 'x-ingest-key': KEY }, body: '{}' }, { db, key: KEY, now: NOW });
  ok(g.statusCode === 405, 'GET 仍 405');

  console.log('【三】观点链路基线（不带 kind 的老推送行为不变）');
  db = mkDb();
  let hyCalls = 0;
  const hy = async () => { hyCalls++; return JSON.stringify({ summary: '螺纹钢价格偏强', org: '某研究院', source: '某站', publishedAt: '2026-11-13', direction: '涨' }); };
  const op = { url: 'https://example.com/x1', siteName: '某站', title: '螺纹钢周评', text: '本周螺纹钢价格偏强运行。', publishedAt: '2026-11-13', summary: '螺纹钢价格偏强', org: '某研究院', direction: '涨' };   // 问1155：摘要、机构、方向由 Muse 随请求给
  r = await run(db, op, undefined, hy);
  ok(r.code === 200 && r.b.status === '在架' && hyCalls === 0, '观点：Muse 自带摘要机构方向、不调混元、上架');
  ok(Object.keys(db.S.expert_views).length === 1 && Object.values(db.S.expert_views)[0].direction === '涨', '观点：入 expert_views');
  r = await run(db, op, undefined, hy);
  ok(r.b.duplicate === true && hyCalls === 0, '观点：同 url 重复照旧 duplicate、仍不调混元');
  r = await run(db, Object.assign({}, op, { url: 'https://example.com/x2', text: '' }), undefined, hy);
  ok(r.code === 400, '观点：缺字段仍 400');
  r = await run(db, Object.assign({}, op, { url: 'http://example.com/x3' }), undefined, hy);
  ok(r.code === 400, '观点：非 https 仍 400');
  r = await run(db, op, 'wrong', hy);
  ok(r.code === 401, '观点：钥匙错仍 401');
  r = await run(db, Object.assign({}, op, { url: 'https://example.com/x4', kind: 'view' }), undefined, hy);
  ok(r.code === 200 && hyCalls === 0, '观点：kind 写成别的值仍按观点处理（只有 "data" 走新支）');

  console.log('\n通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
