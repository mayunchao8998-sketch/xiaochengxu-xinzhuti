// render_aipage · 2026-10-17 P80～P90 AI 页实渲：真 wxml/wxss（e5b_expand 展开）＋ 真纯函数整形（aitoday／aimine）。
// 用法：node lab/render_aipage.js [输出目录]   输出 <帧>.html/.png；压测帧另按 320pt／430pt 宽各一张（1pt＝2rpx，实渲 1rpx＝1px）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/wcs-k1017/lab/e5b_expand');
const AT = require('/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/wcs-k1017/miniprogram/pages/aiask/aitoday.js'), AM = require('/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/wcs-k1017/miniprogram/pages/aiask/aimine.js');
const OUT = '/tmp/_unused_k'; 
const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const mine = [{ go: 'planapprove', label: '待批计划', n: 3, weight: 9, hint: '最早的一单等了 2 天', items: [{ party: '太原钢铁贸易有限公司' }] }, { go: 'saleinvoice', label: '待开票', n: 5, weight: 5, items: [] }, { go: 'fixcannot', label: '资料补不了', n: 1, weight: 3, items: [] }];
const qm = { cards: [{ key: 'stock', title: '库存', main: { v: '1,286.500', u: '吨' }, cells: [{ k: '螺纹钢', v: '812.300', u: '吨' }, { k: '盘螺', v: '474.200', u: '吨' }] }, { key: 'unbilled', title: '待开票', main: { v: '356,000.00', u: '元' }, cells: [{ k: '单数', v: '5', u: '' }] }, { key: 'credit', title: '额度', main: { v: '2,400,000.00', u: '元' }, cells: [{ k: '已用', v: '900,000.00', u: '元' }] }] };
const LONG = { name: '山西晋中某某建筑工程集团有限责任公司第三分公司北区项目部', ton: '12,345.678', yuan: '12,345,678.90', spec: 'HRB400E Φ25 12m 盘螺' };
function frames() {
  const f = {};
  const t = (role, lite, extra, mineArr) => Object.assign(base(role), { seg: 'today', lite, tv: AT.view(role, mineArr || mine, '王经理', 9, 0) }, extra || {});
  f['today'] = t('sales', false); f['today-lite'] = t('sales', true);
  const m = (role, lite, extra) => Object.assign(base(role), { seg: 'mine', lite, mOpen: 'stock', mv: AM.build(role, qm, mine, null), say: '先处理哪个规格', note: '螺纹钢低于你设的 800 吨' }, extra || {});
  f['mine'] = m('boss', false); f['mine-lite'] = m('boss', true); f['mine-hide'] = m('boss', false, { mHide: true });
  const a = (role, lite, extra) => Object.assign(base(role), { seg: 'ask', lite, hello: '王经理，今天想先看什么', chips: [{ key: 'a', label: '先处理哪个规格' }, { key: 'b', label: '这周谁的单最急' }, { key: 'c', label: '库存够不够下周' }, { key: 'd', label: '帮我提个计划' }], snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }] }, extra || {});
  f['ask'] = a('sales', false); f['ask-lite'] = a('sales', true);
  // P83 真实渲染：问 AI 下半屏（回答卡、动作行、点踩抽屉）用页面真 wxml＋占位数据展开（e5b_expand 的 template 真展开，不是旧的假模板）；ai-orb 是画布组件，无头渲染里是空白
  const aiText = require('/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/wcs-k1017/miniprogram/utils/aiText.js');
  const zOf = bs => { let k = bs.findIndex(b => b && b.t === 'h'); if (k < 0) k = bs.length; return { c: bs.slice(0, Math.min(1, k)), p: bs.slice(1, k), s: bs.slice(k) }; };
  const ans = (q, text, g, extra) => { const pr = aiText.parse(text); return [{ id: 'm1', who: 'me', text: q }, Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、待出库', usedL: ['库存', '待出库'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: g.map(x => Object.assign({ src: [{ code: 'FAKE_0911', t: 12.5 }] }, x)), done: true, foot: false, usedOpen: false }, extra || {})]; };
  const G25 = [{ k: '在库', v: '86.400', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '58.400', u: '吨' }];
  const ask2 = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: 'm2', typeId: '', snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }], badReasons: ['数不对', '不是我问的', '漏了东西', '太慢'] }, extra || {});
  const ANS1 = ans('三级螺纹 25 还剩几吨', '三级螺纹 25 现在这样：', G25);
  f['ask-answer'] = ask2(false, ANS1); f['ask-answer-lite'] = ask2(true, ANS1);
  f['ask-drawer'] = ask2(false, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true }); f['ask-drawer-lite'] = ask2(true, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true });
  const EMP = ans('FAKE_批次 0911 还剩几吨', '缺：FAKE_批次 0911 入库单据未导入', [{ k: '在库', v: '—', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '—', u: '吨' }], { imp: aiText.importOf([{ tool: 'getStock' }], 'purchase') });
  f['ask-empty'] = ask2(false, EMP, { actsId: 'm2' });
  const FIX = ans('不对，是 32 的', aiText.fixText('三级螺纹 32 现在这样：', true), [{ k: '在库', v: '52.000', u: '吨' }, { k: '待出', v: '10.000', u: '吨' }, { k: '可用', v: '42.000', u: '吨' }]);
  f['ask-fix'] = ask2(false, FIX);
  // 压测：客户名 30 字、12,345,678.90 元、12,345.678 吨、规格串、待办数 999+
  const stressMine = [{ go: 'planapprove', label: '待批计划', n: 1200, weight: 9, hint: LONG.name + ' ' + LONG.spec, items: [{ party: LONG.name }] }, { go: 'saleinvoice', label: '待开票', n: 999, weight: 5, items: [] }];
  const sqm = { cards: [{ key: 'stock', title: '库存', main: { v: LONG.ton, u: '吨' }, cells: [{ k: LONG.spec, v: LONG.ton, u: '吨' }, { k: '客户', v: LONG.yuan, u: '元' }] }, { key: 'unbilled', title: '待开票', main: { v: LONG.yuan, u: '元' }, cells: [{ k: '单数', v: '999+', u: '' }] }] };
  f['stress-today'] = t('sales', false, null, stressMine);
  f['stress-mine'] = Object.assign(base('boss'), { seg: 'mine', mOpen: 'stock', mv: AM.build('boss', sqm, stressMine, null), say: LONG.name + ' ' + LONG.spec, note: LONG.name });
  f['stress-ask'] = a('sales', false, { hello: LONG.name + ' 的 ' + LONG.spec + ' 还剩 ' + LONG.ton + ' 吨' });
  return f;
}

module.exports={frames,pageHtml,base,AT,AM,ans:null};
