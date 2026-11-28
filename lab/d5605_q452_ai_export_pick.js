// d5605 · 问452 第 7 条（ai/exportx.js:122）：问 AI 逐单导出「先找单号」的勾选单，库管取的是 ordersAll（三家全量）
//   集采、本部的库管能在勾选单里看到别家的单号、客户、规格、吨数（导出那一步 export 逐单闸会拒，但勾选单本身已经漏了）。
//   现在：集采、本部的库管只列货主＝本单位的单（同 export 逐单闸、api ownerReadOk 问199 戊3）；
//   山晋（贸易分公司）库管照「库房共用」看三家（用户 11-02「库管用的一个」，依据 api/index.js:1226、:1352）。
//   反证：--bug 把过滤撤掉 → 必须有断言变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5605_q452_ai_export_pick.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load } = L;
const BUG = process.argv.indexOf('--bug') >= 0;
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NEW = "const osK = csuK ? (typeof env.ledgerOrders === 'function' ? await env.ledgerOrders() : os.filter(o => o && String(o.stockOwner || '') === csuK)) : os;";   // 问527：真环境已是本单位账，有 ledgerOrders 直接用；这里的假环境没有，走按货主筛
const H = '物资贸易总部', J = '集采分公司', SELF = '';
const CODE = { [SELF]: 'CKS001', [J]: 'CKJ001', [H]: 'CKH001' };
const orders = [SELF, J, H].map((ow, i) => Object.assign({ _id: 'o' + i, code: CODE[ow], mode: 'out', date: '2026-10-20', voided: false, customerName: '客' + i, items: [{ spec: 'Φ20×9000', weight: 4 }] }, ow ? { stockOwner: ow } : {}));
(async () => {
  console.log('\n【d5605】问452 第7条：问 AI 逐单导出勾选单按库管单位' + (BUG ? '（--bug 撤修）' : ''));
  const X = load('cloudfunctions/ai/exportx.js', BUG ? { replace: [{ from: NEW, to: 'const osK = os;' }] } : undefined);
  const env = { ordersAll: async () => orders.slice(), orders: async () => orders.slice(), ownOrders: async () => [], exportCall: async () => ({ ok: true }), apiCall: async () => ({ ok: true }) };
  const CASES = [[{ role: 'keeper', orgUnit: '贸易分公司' }, '山晋库管（库房共用例外）', [SELF, J, H]], [{ role: 'keeper', orgUnit: H }, '本部库管', [H]], [{ role: 'keeper', orgUnit: J }, '集采库管', [J]]];
  for (const c of CASES) {
    const r = await X.answer(c[0], { kind: 'outbill' }, '2026-10-31', env);
    const codes = ((r && r.pick && r.pick.items) || []).map(x => x.code).join(',');
    const seen = [SELF, J, H].filter(x => codes.indexOf(CODE[x]) >= 0);
    ok(JSON.stringify(seen) === JSON.stringify(c[2]), c[1] + ' 勾选单只列 ' + c[2].map(x => x || '自营').join('、') + '（实列：' + (seen.map(x => x || '自营').join('、') || '无') + '）');
    ok(!/CK[SJH]001/.test(JSON.stringify(Object.assign({}, r, { pick: null })).replace(new RegExp(c[2].map(x => CODE[x]).join('|') || '^$', 'g'), '')), c[1] + ' 回话正文不带别家单号');
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
