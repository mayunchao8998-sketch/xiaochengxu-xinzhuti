// 演练三六四三 · 2026-10-24 CX-17：未回款汇总表「去向」列——全是对内单才标「对内保供」，掺一单对外或没填 channel 的旧单就标「对外」；
// 文字叫「单据金额」不叫欠款。反证：恒标对外 / 旧单当对内，必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { S } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const FILE = path.join(AI, 'assistant.js');
const core = require(path.join(AI, 'core.js'));
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 2026-11-03 问499 全量新红：没填单位的领导按新口径空范围不拿自营数，领导夹具改填公司领导单位，仍测去向列
const boss = { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' };
const O = (id, party, ch, amt) => ({ _id: id, code: 'CK-' + id, mode: 'out', date: d(3), voided: false, party: party, salesOpenid: 'o-s', salesManager: '李杰',
  channel: ch, payStatus: 'unpaid', saleSettleStatus: 'settled', totalSale: amt, totalWeight: 10, items: [{ spec: 'Φ16×9000', weight: 10 }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [boss, { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true }];
  S.orders = [O('a1', '甲内部', 'internal', 100000), O('a2', '甲内部', 'internal', 50000),
    O('b2', '乙混合', 'external', 20000), O('b1', '乙混合', 'internal', 80000), O('c1', '丙对外', 'external', 30000), O('e1', '丁旧单', undefined, 40000)];
  S.prices = []; S.plans = [];
}
async function run(src) {
  const key = require.resolve(FILE);
  delete require.cache[key];
  if (src) { const M = require('module'); const m = new M(key, module); m.filename = key; m.paths = M._nodeModulePaths(AI); m._compile(src, key); require.cache[key] = m; }
  const asst = require(FILE);
  const data = require(path.join(AI, 'data.js'));
  const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
  seed();
  return asst.answer(boss, 'receivables', {}, today(), env);
}
(async () => {
  const r = await run();
  const row = k => (r.table || []).find(x => x.客户 === k) || {};
  console.log('正例：');
  ok(row('甲内部').去向 === '对内保供', '全是对内单 → 对内保供');
  ok(row('乙混合').去向 === '对外', '掺一单对外 → 对外');
  ok(row('丙对外').去向 === '对外', '全对外 → 对外');
  ok(row('丁旧单').去向 === '对外', '没填 channel 的旧单按对外（宁可不标保供）');
  ok(/单据金额/.test(r.text || '') && !/欠款/.test(r.text || ''), '汇总文字叫「单据金额」、不出「欠款」');
  const src = fs.readFileSync(FILE, 'utf8');
  const tgt = "if (o.channel !== 'internal') x.ext++;";
  ok(src.indexOf(tgt) >= 0, '判据行在');
  console.log('反证：');
  const muts = [['b1 恒标对外', src.replace("去向: byParty[k].ext ? '对外' : '对内保供'", "去向: '对外'")],
    ['b2 没填 channel 的旧单当对内', src.replace(tgt, "if (o.channel === 'external') x.ext++;")]];
  let red = 0;
  for (const [n, s] of muts) {
    if (s === src) { ok(false, n + ' 没替换上'); continue; }
    const m = await run(s);
    const g = k => ((m.table || []).find(x => x.客户 === k) || {}).去向;
    const caught = !(g('甲内部') === '对内保供' && g('乙混合') === '对外' && g('丙对外') === '对外' && g('丁旧单') === '对外');
    ok(caught, n + ' 变红'); if (caught) red++;
  }
  await run();
  console.log(bad ? '❌ d3643 失败 ' + bad + ' 项' : '✅ d3643 正例全过，反证 ' + red + '/2 全红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
