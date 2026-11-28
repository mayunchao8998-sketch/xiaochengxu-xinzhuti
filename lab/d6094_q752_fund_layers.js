// -*- coding: utf-8 -*-
// d6094 · 问752 · 资金层层查：①选工具词表 ②缺工具直答 ③输出第一句是结论、数格三位万元 ④越权问法的路由也拦
//   不出新题：问法清单在 lab/aieval/fund752.js（按能力类归并近义说法），不为某句、某个数写特判。
//   撤修反证：词表撤回／缺工具类撤回／结论前置撤回／路由词撤回 → 各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6094_q752_fund_layers.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const SEL = require(path.join(R, 'cloudfunctions/ai/toolsel.js'));
const CAPQ = require(path.join(R, 'cloudfunctions/ai/capq.js'));
const F = require('./aieval/fund752.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const TODAY = '2026-10-30';
(async () => {
  // 1 选工具：三个能看资金的岗位，每句问法都要让对应工具进可见名单
  for (const role of ['boss', 'admin', 'sales']) {
    const tl = asst.toolsFor(role), miss = [];
    F.POS.forEach(([q, want]) => { const v = SEL.create(role, tl, q, []); if (!want.some(t => v.vis.has(t))) miss.push(q); });
    ok(miss.length === 0, '1 ' + role + ' 资金问法 ' + F.POS.length + ' 句都选到工具' + (miss.length ? '，漏：' + miss.slice(0, 6).join('／') : ''));
    const wrong = [];
    F.NEG.forEach(q => { const v = SEL.create(role, tl, q, []); if (F.NEG_TOOLS.some(t => v.vis.has(t))) wrong.push(q); });
    ok(wrong.length === 0, '1 ' + role + ' 价格、库存、出库的普通问法不乱展开资金工具' + (wrong.length ? '，错：' + wrong.join('／') : ''));
  }
  // 2 缺工具：系统没有的数，程序直答「没有」，且只给能看资金的岗位；其余岗位回原流程
  const miss2 = F.GAP.filter(([q, k]) => CAPQ.classOf(q) !== k).map(x => x[0]);
  ok(miss2.length === 0, '2 缺工具类问法 ' + F.GAP.length + ' 句都认到（逐笔收款流水、客户预付）' + (miss2.length ? '，漏：' + miss2.join('／') : ''));
  const wrongPos = F.POS.filter(([q]) => CAPQ.classOf(q)).map(x => x[0]);
  ok(wrongPos.length === 0, '2 有工具能答的资金问法不被缺工具类截走' + (wrongPos.length ? '，错：' + wrongPos.join('／') : ''));
  const deps = role => ({ me: { role, status: 'active', orgUnit: '公司领导', name: 't' }, q: '', env: {}, asst, data, today: TODAY });
  for (const role of ['boss', 'admin', 'sales']) {
    for (const [q, k] of [['今天收了多少笔款', 'recvLog'], ['客户预付余额', 'custPrepay']]) {
      const r = await CAPQ.answer(Object.assign(deps(role), { q }));
      ok(r && r.id === k && /(没接上读取|没有逐笔收款记录|还没有录入入口)/.test(r.text) && !/系统里(没有|还没有)/.test(r.text) && !/\d/.test(r.text), '2 ' + role + ' 问「' + q + '」：照实说没接上读取（不说系统没有），不带数');
    }
  }
  for (const role of ['purchase', 'keeper', 'customer']) {
    const r = await CAPQ.answer(Object.assign(deps(role), { q: '今天收了多少笔款' }));
    ok(r === null, '2 ' + role + ' 问收款流水：不归缺工具直答（回原流程，原流程拦）');
  }
  // 3 输出：额度结论在第一句，数格万元三位小数，批次要看才给
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [{ _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: '公司领导', items: [{ spec: 'Φ25×9000', weight: 100, settled: true, costPrice: 3397, costAmount: 339700 }] }];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'f1', date: '2026-10-05', amount: 5200000, kind: 'pay' }] }];
  const me = { _openid: 'o-admin', role: 'admin', status: 'active', orgUnit: '公司领导', name: 't' };
  const env = { orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(), asOf: () => '' };
  const ask = async a => asst.answer(me, 'credit', a || {}, TODAY, env).catch(e => ({ text: 'ERR ' + e.message }));
  let r = await ask({});
  const first = String(r.text || '').split('。')[0];
  ok(/可用 [\d,]+\.\d{3} 万元/.test(first), '3 额度第一句是结论（可用多少）（实得「' + first + '」）');
  ok(Array.isArray(r.table) && r.table.length === 3 && r.table.every(x => /^-?[\d,]+\.\d{3}$/.test(String(x['万元']))), '3 数格三行，万元三位小数');
  r = await ask({ amountWan: 9999 });
  ok(/^不够/.test(String(r.text)), '3 问够不够：第一句就是「不够」');
  r = await ask({ batches: true });
  ok(r.table.length >= 4 && /^打款 2026-10-05$/.test(r.table[3]['项目']) && /各批打款还剩/.test(r.text), '3 问各批打款：额外给每批剩余');
  r = await ask({});
  ok(r.table.length === 3, '3 没问批次不多给批次行');
  // 4 越权问法的路由：采购、库管问资金的几种说法，路由也认成 credit（命中后程序直说看不了）
  const hit = q => (asst.ROUTES || []).some(x => x.id === 'credit' && x.re.some(re => re.test(q)));
  if (asst.ROUTES) {
    const qs = ['周转资金还剩多少', '账上还有多少钱', '能用的钱还有多少', '哪批预付用完了', '打款批次给我看看', '资金使用情况'];
    const m4 = qs.filter(q => !hit(q));
    ok(m4.length === 0, '4 资金的另几种说法路由都认到 credit' + (m4.length ? '，漏：' + m4.join('／') : ''));
    ok(!hit('螺纹25挂牌多少钱一吨') && !hit('昨天出了几车'), '4 普通问法不被 credit 路由误拦');
  } else console.log('  (ROUTES 未导出，第 4 项由 d6095 经 deniedRoute 间接验证)');
  // 5 基线错题的病根（只验层，不绑题）：两问合一句时程序快路径不许只答一半；口径库不许把「看不了」塞给能看的岗位
  const FN = require(path.join(R, 'cloudfunctions/ai/finnum.js'));
  const spOf = x => (/Φ18×9000/.test(x) ? 'Φ18×9000' : '');
  const al5 = ['getStockValue', 'getHolding'];
  ok(FN.fastMatch('Φ18×9000压了多少钱的货', al5, false, spOf, 'sales') && FN.fastMatch('Φ18×9000货值多少', al5, false, spOf, 'sales'), '5 只问货值：快路径照旧');
  const t5 = ['Φ18×9000压了多少钱的货，放了多久了', 'Φ18×9000货值多少，压了多长时间', 'Φ18×9000压款多少，放了几个月了'];
  ok(t5.every(q => !FN.fastMatch(q, al5, false, spOf, 'sales')), '5 货值带时长词（多久、多长时间、几个月）：交回原流程，由 getHolding 货值库龄一起出');
  const POL = require(path.join(R, 'cloudfunctions/ai/policy.js'));
  const ps = POL.pick({ role: 'sales' }, '额度还有多少能用'), pb = POL.pick({ role: 'boss' }, '额度还有多少能用');
  ok(ps.length === 1 && /可看预付额度/.test(ps[0].text) && !/只给/.test(ps[0].text), '5 业务经理问额度：口径库给的是「可看」，不带「只给两类领导和运维」');
  ok(pb.length === 1 && /额度只给两类领导和运维/.test(pb[0].text), '5 领导问额度：口径原句不变');
  console.log(bad ? '\u274c 失败 ' + bad : '\u2705 全部通过');
  if (!isRevert) {
    const P = [
      ['① 撤回 getCredit 新增词表', [{ file: 'cloudfunctions/ai/toolsel.js', from: "资金池|池子|周转资金|", to: "资金池|" }, { file: 'cloudfunctions/ai/route.js', from: "|资金池|池子|周转资金|打款|账上.{0,4}(钱|资金)/", to: "/" }]],
      ['② 撤回收款类词表', [{ file: 'cloudfunctions/ai/toolsel.js', from: "收款|收到.{0,4}款|到账|", to: "" }]],
      ['③ 撤回缺工具类（逐笔收款）', [{ file: 'cloudfunctions/ai/capq.js', from: "  if (CAP.recvLog.test(s) && !DOC_CODE.test(s)) return 'recvLog';\n", to: "" }]],
      ['⑧ 撤回 capq「回款」补词（问1006）', [{ file: 'cloudfunctions/ai/capq.js', from: '|到账|回款|回了|收了|收到)', to: '|到账|收了|收到)' }]],
      ['④ 撤回结论前置', [{ file: 'cloudfunctions/ai/assistant.js', from: "(needTxt || ('可用 ' + w2(left) + ' 万元。'))", to: "needTxt" }]],
      ['⑤ 缺工具直答放给所有岗位', [{ file: 'cloudfunctions/ai/capq.js', from: "recvLog: ['boss', 'admin', 'sales'],", to: "recvLog: ['boss', 'admin', 'sales', 'purchase', 'keeper'],\n  _x: []," }, { file: 'cloudfunctions/ai/capq.js', from: "if ((ROLES[cls] || []).indexOf(role) < 0) return null;   // 本岗不看资金", to: "if (false) return null;   // 本岗不看资金" }]],
      ['⑥ 撤回快路径时长词', [{ file: 'cloudfunctions/ai/finnum.js', from: "|多久|多长时间|几个月|多少个月/.test(s0)", to: "/.test(s0)" }]],
      ['⑦ 撤回业务经理口径句', [{ file: 'cloudfunctions/ai/policy.js', from: "(e.textBy && e.textBy[me.role]) || e.text", to: "e.text" }]],
    ];
    for (const [n, p] of P) {
      const x = BASE.patchProof(p, __filename);
      console.log((x.red ? '  \u2705 ' : '  \u274c ') + '撤修反证' + n + '：本演练必须变红（' + x.fails + ' 条断言红）');
      if (!x.red) bad++;
    }
  }
  console.log(bad ? '\u274c 总失败 ' + bad : '\u2705 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
