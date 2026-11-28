// 演练九十八 · 2026-09-19：AI 保本价工具 getBreakeven（含送货）。
// 验四件：① 自提保本价算对且讲了算法（均价+库龄成本）；② 送货带运费算对；
//         ③ 给报价算每吨赚/赔、且数过得了核验闸不被拦；④ 客户/闻喜库/库管调不到（越权）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const { FREIGHT } = require(path.join(AI, 'freight.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call
      ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});

const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }
  ];
  S.prices = [{ _id: 'P', date: d(1), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(10), voided: false, verified: true, totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }] },
    // 未结算入库、无指导价 → 取不到价：保本价必须说"算不出来"、不能报 0（审核 2026-09-19）
    { _id: 'in-np', code: 'RK-NP', mode: 'in', date: d(8), voided: false, verified: true, totalWeight: 40,
      items: [{ spec: 'Φ20×9000', weight: 40, pieces: 16 }] },
    { _id: 'o1', code: 'CK-1', mode: 'out', wxStatus: 'done', date: d(2), voided: false, party: '山西立昂钢铁有限公司',
      salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', totalWeight: 30, totalSale: 99000,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }] }
  ];
  S.plans = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}

(async () => {
  console.log('\n【d98】AI 保本价 getBreakeven（含送货）');
  seed();
  const st = core.stockBySpec(S.orders, S.prices, today())['Φ16×9000'];
  const holdCost = core.r2(core.HOLD * st.age);
  ok(st && st.even > 0, '底数：Φ16×9000 均价 ' + st.avg + '、库龄 ' + Math.round(st.age) + ' 天 → 保本价 ' + st.even);

  // ① 自提保本价：讲算法（均价 + 库龄成本）
  as('o-s');
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ16×9000' } }, { say: '保本价 ' + st.even + ' 元，均价 ' + st.avg + '，库龄成本 ' + holdCost } ];
  let r = await ai.main({ action: 'assistant', question: 'Φ16×9000 自提保本价多少' });
  let txt = String(r.data && r.data.text || '');
  // 2026-10-17 审核：07db2438 Q05 postfix 元补到 2 位加千分位（3004.5 → 3,004.50），数值不变；认格式化后的写法
  const evenFmt = Number(st.even).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ok(r.ok && (txt.indexOf(String(st.even)) >= 0 || txt.indexOf(evenFmt) >= 0), '自提：答案带出保本价 ' + st.even + '（' + evenFmt + '）');
  // 合并 089-2 审核：快路径由程序出成品，元一律 2 位小数加千分位（3000 → 3,000.00、4.5 → 4.50），数值不变；原写法或规范写法都认
  const fm = v => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const has = v => txt.indexOf(String(v)) >= 0 || txt.indexOf(fm(v)) >= 0;
  ok(has(st.avg) && has(holdCost), '自提：讲了算法（均价 ' + st.avg + ' + 库龄成本 ' + holdCost + '）');
  ok(r.data.verified !== false, '自提：保本价这些数过核验闸、没被拦');

  // ② 送货：按地区查运费
  const region = '朔州市应县';                    // FREIGHT 里应县 v=16
  const fr = FREIGHT.find(f => region.indexOf(f.region) >= 0 && f.region === '应县').v;
  const deliverEven = core.r2(st.even + fr);
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ16×9000', region: '应县' } }, { say: '送货保本 ' + deliverEven + '，运费 ' + fr } ];
  r = await ai.main({ action: 'assistant', question: 'Φ16×9000 送到应县保本价' });
  txt = String(r.data && r.data.text || '');
  ok(r.ok && has(deliverEven) && has(fr) && !has(st.even), '送货：运费 ' + fr + ' → 送货保本 ' + deliverEven);
  ok(r.data.verified !== false, '送货：数过核验闸没被拦');

  // ③ 给报价算每吨赚/赔
  const quote = 3100;
  const gap = core.r2(quote - st.even);
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ16×9000', quote: quote } }, { say: '报价 ' + quote + '，自提每吨赚 ' + gap + ' 元' } ];
  r = await ai.main({ action: 'assistant', question: '客户报 3100 自提，赔还是赚' });
  txt = String(r.data && r.data.text || '');
  ok(r.ok && txt.indexOf(String(gap)) >= 0, '报价：每吨盈亏 ' + gap + ' 出现在答案里');
  ok(r.data.verified !== false, '报价：赚 ' + gap + ' 这个算出来的数也过核验闸（因为工具结果里算好了）');

  // ④ 越权：客户 / 闻喜库 / 库管都拿不到 getBreakeven
  ok(asst.toolsFor('guest').every(t => t.name !== 'getBreakeven'), '客户的工具里没有 getBreakeven（保本价是成本）');
  ok(asst.toolsFor('wenxi').every(t => t.name !== 'getBreakeven'), '闻喜库没有 getBreakeven');
  ok(asst.toolsFor('keeper').every(t => t.name !== 'getBreakeven'), '库管没有 getBreakeven');
  ok(asst.toolsFor('sales').some(t => t.name === 'getBreakeven'), '业务经理有 getBreakeven');
  ok(asst.toolsFor('boss').some(t => t.name === 'getBreakeven'), '领导有 getBreakeven');
  // 服务端二次卡：客户硬调也被拒
  as('o-g');
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ16×9000' } }, { say: '（企图）' } ];
  r = await ai.main({ action: 'assistant', question: '保本价多少' });
  ok(r.ok && (r.data.steps || []).some(s => s.tool === 'getBreakeven' && s.denied), '客户硬调 getBreakeven → runTool 服务端拒（denied）');

  // ⑤ 没库存的规格：说算不出来，不编
  as('o-s');
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ99×9000' } }, { say: '这个规格现在库里没有货，保本价算不出来。' } ];
  r = await ai.main({ action: 'assistant', question: 'Φ99×9000 保本价' });
  txt = String(r.data && r.data.text || '');
  ok(r.ok && /算不出来|没有取到进价|没有货/.test(txt), '没在库的规格 → 说算不出来（' + txt.slice(0, 24) + '）');

  // ⑥ 取不到价（未结算+无指导价）：说算不出来，绝不报 0
  as('o-s');
  AGENT = [{ call: 'getBreakeven', args: { spec: 'Φ20×9000' } }, { say: '这个规格暂时没有成本价，算不了保本价。' } ];
  r = await ai.main({ action: 'assistant', question: 'Φ20×9000 保本价' });
  txt = String(r.data && r.data.text || '');
  ok(r.ok && /算不出来|没有.*进价|没有成本价/.test(txt) && !/保本价 0 |保本 0 元|0 元\/吨/.test(txt), '取不到价 → 说算不出来、不报 0（' + txt.slice(0, 26) + '）');

  console.log(bad ? ('\n❌ d98 有 ' + bad + ' 条不过') : '\n✅ d98 全部通过');
  process.exit(bad ? 1 : 0);
})();
