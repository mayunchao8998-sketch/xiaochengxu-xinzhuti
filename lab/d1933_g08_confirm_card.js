// d1933 · 2026-10-16 G08 返修：计划批准遇亏损的确认卡（数格由服务端下发）＋详情页「已送领导确认」常驻标签。
// 服务端：loss.grid 带 毛利／保本价／扣利息后（定稿预览 ④ 三格，无压库利息格）＋出处 label；红条金额取整千分位；分公司领导不下发金额。前端：loss-confirm 组件只排版；lossSubmit 用卡、左键走驳回；详情页标签。
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 5000;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, code, date, w, pr) => ({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
};
const plan = (id, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'self', payMode: 'credit', rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10, quotePrice: pr }], totalWeight: 10, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }, x || {});

// 前端桩：捕获 Component 定义、桩住 utils/api.js 与 submitFlow.js 后加载 lossgate.js
function loadCard() {
  let def = null; global.Component = d => { def = d; };
  delete require.cache[path.join(MP, 'components/loss-confirm/index.js')];
  require(path.join(MP, 'components/loss-confirm/index.js'));
  const inst = Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o); } }, def.methods);
  return inst;
}
function loadLG(subs, modalLog, host) {
  const ap = path.join(MP, 'utils/api.js'), sp = path.join(MP, 'utils/submitFlow.js'), lp = path.join(MP, 'utils/lossgate.js');
  require.cache[ap] = { id: ap, filename: ap, loaded: true, exports: { modal: o => { modalLog.push(o); setTimeout(() => o.success && o.success({ confirm: true }), 0); } } };
  require.cache[sp] = { id: sp, filename: sp, loaded: true, exports: { submitFlow: subs } };
  delete require.cache[lp];
  global.getCurrentPages = () => (host ? [host] : []);
  return require(lp);
}
(async () => {
  console.log('\n【d1933】G08 确认卡与常驻标签');
  // ===== 服务端：数格 =====
  seed([IN('A', 'A', ago(30), 40, 1000)], [plan('P', 900)]);
  let r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  const g = r.loss && r.loss.grid;
  ok(r.ok === false && r.needLossConfirm === true && !!g, '1 计划亏损被拦，loss.grid 随错误下发');
  ok(g && g.grossFen === -100000 && g.grossFen === r.loss.bookFen, '1b 毛利＝本单账面毛利（' + (g && g.grossFen) + '）');
  ok(g && Number.isSafeInteger(g.afterFen) && g.afterFen <= g.grossFen && !('fundFen' in g), '1c 扣利息后由服务端算好下发（＝毛利－压库利息，扣后 ' + (g && g.afterFen) + '），grid 里没有压库利息格');
  const num = t => Number(String(t).replace(/,/g, ''));
  ok(g && g.beText === undefined && g.minText === undefined, '1d 问770：服务端不再下发保本价、最低能卖到（加权均价口径不可显示）（' + (g && g.beText) + '）');
  ok(g && g.label === '账面成本层，不是实物批次', '1e 出处 label 由服务端下发，与 G01 同一句（' + (g && g.label) + '）');
  {
    // 与 G01 审批卡同源同值：同一张计划的审批详情（planDocExtras）里的保本价、最低能卖到，就是确认卡的保本价与「至少卖到」
    as('o-b'); const dd = await api.main({ action: 'qPlanDoc', id: 'P' });
    const g01 = dd && dd.ok && dd.data.plan && dd.data.plan.review && dd.data.plan.review.g01;
    ok(g01 && g01.beText === undefined && g01.minText === undefined, '1f 问770：G01 审批卡同样不下发保本价、最低能卖到（G01 ' + (g01 && g01.beText) + '／' + (g01 && g01.minText) + '）');
  }
  ok(/账面亏 1,000 元/.test(r.loss.text) && !/\.00/.test(r.loss.text), '1g 红条金额取整千分位、不带 .00（' + r.loss.text + '）');
  ok(r.loss.text.indexOf('至少卖到') < 0 && r.loss.text.indexOf('整体亏') < 0 && r.loss.minPrice === undefined, '1h 问770：红条只剩账面亏，没有至少卖到、整体亏（' + r.loss.text + '）');
  seed([IN('A', 'A', ago(30), 40, 1000)], [plan('P', 900, { orgUnit: E })]);
  r = await call('o-be', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss.unit === true && !r.loss.grid && !/\d{3}/.test(JSON.stringify(r.loss)), '2 反证：分公司领导的 loss 里没有 grid、没有金额（' + JSON.stringify(r.loss) + '）');
  seed([IN('A', 'A', ago(30), 40, 1000)], [plan('P', 1100)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === true && !r.needLossConfirm, '3 反证：不亏的计划照常批，不拦也不带 grid');

  // ===== 前端：组件 =====
  const cm = loadCard();
  const loss = { bookFen: -270000, text: '账面亏 2,700 元', grid: { grossFen: -270000, afterFen: -340200, label: '账面成本层，不是实物批次' } };
  const p1 = cm.open({ loss, sec: 'PLAN-0233 · 华澳 · 30.000 吨', leftText: '驳回' });
  const d = cm.data;
  ok(d.vis && d.cells.map(c => c.l).join() === '毛利,扣利息后', '4 问770：组件两格，顺序：毛利／扣利息后（标签在上、数在下），没有保本价、没有压库利息');
  ok(d.cells.map(c => c.n).join('|') === '-2,700|-3,402', '4b 数格内容＝服务端数的千分位排版（' + d.cells.map(c => c.n).join('|') + '）');
  ok(d.cells[0].cls === 'neg' && d.cells[1].cls === 'neg', '4c 亏的数染红');
  ok(d.parts.filter(x => x.b).map(x => x.t).join('|') === '2,700', '4d 提示条里金额加粗（' + d.parts.filter(x => x.b).map(x => x.t).join('|') + '）');
  ok(d.leftText === '驳回' && d.title === '低于保本价' && d.sec.indexOf('PLAN-0233') === 0, '4e 左键「驳回」、标题「低于保本价」（预览原文）、卡头单号');
  ok(d.label === '账面成本层，不是实物批次' && d.srcOpen === false, '4j 出处 › 默认收起，label 备好');
  cm.onSrc(); ok(cm.data.srcOpen === true, '4k 点出处 › 展开口径'); cm.onSrc(); ok(cm.data.srcOpen === false, '4l 再点收起');
  cm.onOk(); ok(await p1 === 'ok' && !cm.data.vis, '4f 点「知道亏，照出」→ ok 并收起');
  const p2 = cm.open({ loss, leftText: '驳回' }); cm.onLeft(); ok(await p2 === 'left', '4g 点左键 → left');
  cm.open({ loss: { unit: true, text: '这张计划按账面算是亏的' } }); ok(cm.data.cells.length === 0 && cm.data.parts.length === 1, '4h 反证：没有 grid（分公司领导）不出数格');
  cm.open({ loss, changed: true }); ok(/再确认/.test(cm.data.title), '4i 金额变了：标题提示再确认一次');
  // ===== 前端：lossSubmit 用卡 =====
  const ml = [], card = loadCard(); card.open0 = card.open;
  let asked = 0, ans = 'ok'; card.open = function (o) { asked++; card.last = o; return Promise.resolve(ans); };
  const host = { selectComponent: s => s === '#lossConfirm' ? card : null };
  let sent = [];
  const sub = (a, dd) => { sent.push(dd); return dd.confirmLossFen === undefined ? Promise.reject(Object.assign(new Error('x'), { needLossConfirm: true, loss })) : Promise.resolve({ id: 'P' }); };
  let LG = loadLG(sub, ml, host);
  let res = await LG.lossSubmit('reviewPlan', { id: 'P' }, { card: true, sec: 'S', leftText: '驳回' });
  ok(asked === 1 && ml.length === 0 && sent.length === 2 && sent[1].confirmLossFen === -270000 && res.id === 'P', '5 批准遇亏：弹的是确认卡（不是系统弹窗），点了「知道亏，照出」带 confirmLossFen 重发');
  ok(card.last.loss === loss && card.last.sec === 'S' && card.last.leftText === '驳回', '5b 卡拿到的是服务端 loss 原样，不在前端另算');
  asked = 0; sent = []; ans = 'left';
  res = await LG.lossSubmit('reviewPlan', { id: 'P' }, { card: true, sec: 'S', leftText: '驳回' });
  ok(res.lossCancelled === true && res.lossLeft === true && sent.length === 1, '5c 点左键「驳回」：不重发，返回 lossLeft 交调用方走驳回');
  asked = 0; sent = []; ans = 'x';
  res = await LG.lossSubmit('reviewPlan', { id: 'P' }, { card: true });
  ok(res.lossCancelled === true && !res.lossLeft && sent.length === 1, '5d 取消：不重发');
  sent = []; ml.length = 0; asked = 0; ans = 'ok';
  LG = loadLG(sub, ml, null);
  res = await LG.lossSubmit('settleSale', { id: 'L' });
  ok(asked === 0 && ml.length === 1 && ml[0].confirmText === '知道亏，照出' && sent[1] && sent[1].confirmLossFen === -270000, '5e 反证：没带 card 的入口（领导自己结算）仍是系统弹窗，行为不变');
  LG = loadLG(sub, ml, host); sent = []; ml.length = 0; asked = 0;
  res = await LG.lossSubmit('settleSale', { id: 'L' });
  ok(asked === 0 && ml.length === 1, '5f 反证：宿主页有卡但入口没要卡，也不弹卡（只有计划批准用）');

  // ===== 静态：接线 =====
  const pa = rd('utils/planActs.js');
  ok(/LG\.lossSubmit\('reviewPlan', args, \{ card: true/.test(pa) && /d\.lossLeft\) reject\(p, host\)/.test(pa), '6 planActs.approve：要卡；左键驳回走原驳回流程');
  // 审批页壳化（b8bacb849 问1009/1010）：确认卡与组件注册随页面本体搬到 components/pg-approve
  for (const [pg, dir] of [['detail', 'pages/detail'], ['planapprove', 'components/pg-approve']]) {
    ok(/<loss-confirm id="lossConfirm"/.test(rd(dir + '/index.wxml')) && /"loss-confirm": "\/components\/loss-confirm\/index"/.test(rd(dir + '/index.json')), '6b ' + pg + ' 页放了确认卡并注册组件');
  }
  const dw = rd('pages/detail/index.wxml'), dj = rd('pages/detail/index.js'), ds = rd('pages/detail/index.wxss');
  const dwn = dw.replace(/\n/g, '');
  ok(/<view class="card lossc" wx:if="\{\{o\.lossTag\}\}">.*?结算状态.*?已送领导确认/.test(dwn) && dwn.indexOf('noMoney') < 0, '7 详情页「结算状态」是独立一张玻璃卡（标题「结算状态」＋胶囊＋时间）');
  { const i1 = dwn.indexOf('class="card dsc"'), i2 = dwn.indexOf('class="card lossc"'), i3 = dwn.indexOf('class="line last" wx:if="{{o.sales}}"');
    ok(i1 > 0 && i3 > i1 && i2 > i3 && !/class="line[^"]*lossline/.test(dwn), '7a 放在详情首卡之后，不再塞进首卡行里（没有 lossline 行）'); }
  { const ch = rd('components/loss-confirm/index.wxml'), cj = rd('components/loss-confirm/index.js'); ok(/出处 ›/.test(ch) && /onSrc/.test(ch) && /srcOpen && label/.test(ch) && /wx:if="\{\{label\}\}"/.test(ch), '7d 确认卡头右上角有「出处 ›」，点开展开口径'); ok(!/fundFen|压库利息/.test(cj), '7e 组件里没有压库利息格'); }
  ok(/lossTag: d\.lossPending && d\.saleSettleStatus !== 'settled'/.test(dj), '7b 标签只在送了领导、还没落结算时出现（落了结算或领导退回即消失）');
  ok(/\.losspill\{[^}]*rgba\(122,101,64,\.18\)/.test(ds) && /\.lite \.losspill/.test(ds), '7c 琥珀玻璃胶囊＋.lite 降级');
  const lw = rd('components/loss-confirm/index.wxml'), lc = rd('components/loss-confirm/index.wxss');
  ok(/lc-bar/.test(lw) && /知道亏，照出/.test(lw) && /lc-alert/.test(lw) && /backdrop-filter/.test(lc) && /\.lite \.lc-alert/.test(lc) && /\.lc-wrap\.lite/.test(lc), '8 确认卡：红色玻璃条、底栏双钮、玻璃与 .lite 都在');
  ok(!/说明|提示：|请先|注意/.test(lw), '8b 反证：卡里没有说明性灰字');
  // 日期格式化函数
  const m = /function lossAtText\(at\) \{[\s\S]*?\n\}\n/.exec(dj); const fn = new Function(m[0] + 'return lossAtText;')();
  ok(/^\d\d\/\d\d \d\d:\d\d$/.test(fn(new Date())) && /^\d\d\/\d\d \d\d:\d\d$/.test(fn({ $date: Date.now() })) && fn(null) === '' && fn('坏') === '', '9 时间格式 MM/DD HH:mm，缺或坏＝空（标签仍在，不写错时间）');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1933 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
