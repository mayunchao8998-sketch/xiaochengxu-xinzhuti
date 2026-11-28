// render_aipage · 2026-10-17 P80～P90 AI 页实渲：真 wxml/wxss（e5b_expand 展开）＋ 真纯函数整形（aitoday／aimine）。
// 用法：node lab/render_aipage.js [输出目录]   输出 <帧>.html/.png；压测帧另按 320pt／430pt 宽各一张（1pt＝2rpx，实渲 1rpx＝1px）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js'), AM = require('../miniprogram/pages/aiask/aimine.js');
const OUT = process.argv[2] || '/tmp/aipage_r'; fs.mkdirSync(OUT, { recursive: true });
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
  const a = (role, lite, extra) => Object.assign(base(role), { seg: 'ask', lite, fx: { voice: true }, hello: '王经理，今天想先看什么', chips: [{ key: 'a', label: '先处理哪个规格' }, { key: 'b', label: '这周谁的单最急' }, { key: 'c', label: '库存够不够下周' }, { key: 'd', label: '帮我提个计划' }], quicks: [{ key: 'stock', label: '今天库存' }, { key: 'week', label: '本周经营' }, { key: 'month', label: '本月经营' }, { key: 'myPlans', label: '我的计划' }], snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }] }, extra || {});
  f['ask'] = a('sales', false); f['ask-lite'] = a('sales', true);
  // P83 真实渲染：问 AI 下半屏（回答卡、动作行、点踩抽屉）用页面真 wxml＋占位数据展开（e5b_expand 的 template 真展开，不是旧的假模板）；ai-orb 是画布组件，无头渲染里是空白
  const aiText = require('../miniprogram/pages/aiask/aiText.js');
  const zOf = bs => { let k = bs.findIndex(b => b && b.t === 'h'); if (k < 0) k = bs.length; return { c: bs.slice(0, Math.min(1, k)).map(b => aiText.fsMark(b)), p: bs.slice(1, k), s: bs.slice(k) }; };
  const ans = (q, text, g, extra) => { const pr = aiText.parse(text); return [{ id: 'm1', who: 'me', text: q }, Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '不含寄存货，不含已作废单', sf: { chk: true }, long: false, tbl: [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、待出库', usedL: ['库存', '待出库'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: g.map(x => Object.assign({ src: [{ code: 'FAKE_0911', t: 12.5 }], kl: x.u ? x.k + '（' + x.u + '）' : x.k }, x)), done: true, foot: false, usedOpen: false }, extra || {})]; };
  const G25 = [{ k: '在库', v: '86.400', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '58.400', u: '吨' }];
  const ask2 = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, fx: { voice: true }, msgs, actsId: 'm2', typeId: '', snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }], badReasons: ['数不对', '不是我问的', '漏了东西', '太慢'] }, extra || {});
  const ANS1 = ans('三级螺纹 25 还剩几吨', '三级螺纹 25 现在这样：', G25);
  f['ask-answer'] = ask2(false, ANS1); f['ask-answer-lite'] = ask2(true, ANS1);
  f['ask-drawer'] = ask2(false, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true }); f['ask-drawer-lite'] = ask2(true, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true });
  const EMP = ans('FAKE_批次 0911 还剩几吨', '缺：FAKE_批次 0911 入库单据未导入', [{ k: '在库', v: '—', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '—', u: '吨' }], { imp: aiText.importOf([{ tool: 'getStock' }], 'purchase') });
  f['ask-empty'] = ask2(false, EMP, { actsId: 'm2' });
  // 10-31 问290余帧：重新回答模式菜单展开（研判／查数／导出，当前项打勾）
  f['ask-rtmenu'] = ask2(false, ANS1, { rtmId: 'm2', rtModes: ['研判', '查数', '导出'] }); f['ask-rtmenu-lite'] = ask2(true, ANS1, { rtmId: 'm2', rtModes: ['研判', '查数', '导出'] });
  // P83-12／P83-13：点赞后、点踩后（已记下）、输入框三行
  const mark = (msgs, o) => msgs.map(m => (m.id === 'm2' ? Object.assign({}, m, o) : m));
  f['ask-longnum'] = ask2(false, ans('三级螺纹 25 还剩几吨', '三级螺纹 25 现在这样：', [{ k: '在库', v: '12,345.678', u: '吨', s: true }, { k: '待出', v: '12,345.678', u: '吨', s: true }, { k: '可用', v: '12,345.678', u: '吨', s: true }]));
  f['ask-liked'] = ask2(false, mark(ANS1, { good: true }));
  f['ask-noted'] = ask2(false, mark(ANS1, { bad: true, noted: true }));
  f['ask-3lines'] = ask2(false, ANS1, { input: '三级螺纹 25 这个月出了多少\n再按客户拆一下\n只看已开票的', barMulti: true, fx: { voice: true, full: true } });
  const FIX = ans('不对，是 32 的', aiText.fixText('三级螺纹 32 现在这样：', true), [{ k: '在库', v: '52.000', u: '吨' }, { k: '待出', v: '10.000', u: '吨' }, { k: '可用', v: '42.000', u: '吨' }]);
  f['ask-fix'] = ask2(false, FIX);
  // 问261-3：回答里的单号——有权的可点（青瓷细下划线）、越权的纯文字（blocks 用真 aiText.parse＋服务端口径的 links）
  { const TXT = '计划 JH-1012-05，出库单 SJTH-202610-012，另有 SJTH-202610-099。';
    const dl = (links) => { const m = ans('JH-1012-05 现在到哪一步了', TXT, G25); m[1] = Object.assign(m[1], { blocks: aiText.parse(TXT, { links }).blocks, z: zOf(aiText.parse(TXT, { links }).blocks), dl: links }); return m; };
    const yes = [{ code: 'JH-1012-05', kind: 'plan', id: 'p5' }, { code: 'SJTH-202610-012', kind: 'order', id: 'o12' }, { code: 'SJTH-202610-099', kind: 'order', id: 'o99' }], no = [{ code: 'JH-1012-05', kind: 'plan', id: 'p5' }];
    f['ask-doclink-yes'] = ask2(false, dl(yes)); f['ask-doclink-yes-lite'] = ask2(true, dl(yes)); f['ask-doclink-no'] = ask2(false, dl(no)); f['ask-doclink-no-lite'] = ask2(true, dl(no)); }
  // 问205-33（问168-2 定稿对齐）：同一问「昨天进了几车货」，带数格、明细表、操作行、下一步三行；数据仿真实 getArrivals 回包整形，不含出处（定稿右栏无出处行）
  const PKm = require('../miniprogram/pages/aiask/pk.js');
  const A168 = ans('昨天进了几车货', '**2026-10-28 到货 1 车、35.896 吨。**\n研判：单日到货偏少，进货节奏慢。', [{ k: '到货（车）', v: '1', u: '车' }, { k: '到货（吨）', v: '35.896', u: '吨' }, { k: '对近 7 日日均（%）', v: '−25.5', u: '%' }].map(x => ({ k: x.k, v: x.v })), {
    grid: [{ k: '到货（车）', v: '1' }, { k: '到货（吨）', v: '35.896' }, { k: '对近 7 日日均（%）', v: '−25.5' }], used: '到货', usedL: ['到货'], origin: null,
    ttl: '到货明细', tsig: 'x', tbl: [{}], tbv: { head: [{ t: '单号' }, { t: '车牌' }, { t: '吨', n: true }], rows: [{ i: 0, cells: [{ t: 'RK20261028-001' }, { t: '晋M95868' }, { t: '35.896', n: true }], src: [] }] },
    pk: PKm.local({ cands: ['看这车的入库单'], fups: [{ t: '和上周同日比', q: '和上周同日比' }, { t: '哪些规格快断货', q: '哪些规格快断货' }] }) });
  f['ask-answer-168'] = ask2(false, A168);
  // 11-01 问AI 落地：思考态（输入条收起、底部光球＋停止）、＋半屏（问438，plusView 真分区）、价格走势一句（问412 日期整块不折）
  { const X6 = require('../miniprogram/pages/aiask/x1024_l6.js');
    const TH = [{ id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' }];
    f['ask-thinking'] = ask2(false, TH, { thinking: true, live: true, waitText: '正在查库存', actsId: '' }); f['ask-thinking-lite'] = ask2(true, TH, { thinking: true, live: true, waitText: '正在查库存', actsId: '' });
    const pd = { upOk: true, snaps: [{ k: 'settle', t: '结算单' }], cdDirect: false, fx: { voice: true, deep: true, full: true, mode: true, detail: true, incog: true }, modeT: '自动', detailT: '' };
    f['ask-plus'] = ask2(false, ANS1, { plusSheet: true, plusV: X6.plusView(pd), fx: pd.fx });
    f['ask-plus-on'] = ask2(false, ANS1, { plusSheet: true, plusV: X6.plusView(Object.assign({}, pd, { cdDirect: true, incog: true })), fx: pd.fx, incog: false });
    f['ask-trend'] = ask2(false, ans('三级螺纹 25 最近价格怎么走', '**2026-10-02 到 11-01 三级螺纹 25 指导价从 3,450.00 元涨到 3,520.00 元，涨 70.00 元。**', [{ k: '起（元/吨）', v: '3,450.00' }, { k: '止（元/吨）', v: '3,520.00' }, { k: '涨跌（元/吨）', v: '70.00' }])); }
  // 压测：客户名 30 字、12,345,678.90 元、12,345.678 吨、规格串、待办数 999+
  const stressMine = [{ go: 'planapprove', label: '待批计划', n: 1200, weight: 9, hint: LONG.name + ' ' + LONG.spec, items: [{ party: LONG.name }] }, { go: 'saleinvoice', label: '待开票', n: 999, weight: 5, items: [] }];
  const sqm = { cards: [{ key: 'stock', title: '库存', main: { v: LONG.ton, u: '吨' }, cells: [{ k: LONG.spec, v: LONG.ton, u: '吨' }, { k: '客户', v: LONG.yuan, u: '元' }] }, { key: 'unbilled', title: '待开票', main: { v: LONG.yuan, u: '元' }, cells: [{ k: '单数', v: '999+', u: '' }] }] };
  f['stress-today'] = t('sales', false, null, stressMine);
  f['stress-mine'] = Object.assign(base('boss'), { seg: 'mine', mOpen: 'stock', mv: AM.build('boss', sqm, stressMine, null), say: LONG.name + ' ' + LONG.spec, note: LONG.name });
  f['stress-ask'] = a('sales', false, { hello: LONG.name + ' 的 ' + LONG.spec + ' 还剩 ' + LONG.ton + ' 吨' });
  return f;
}
const jobs = [], F = frames(), env = n => Object.assign({}, process.env, { E5C_H: '1200', E5C_W: String(n) });
const groups = {};
for (const k of Object.keys(F)) {
  if (process.env.FRAMES && !process.env.FRAMES.split(',').includes(k)) continue;
  const widths = k.startsWith('stress') ? [640, 860] : (/^ask-(answer|empty)$/.test(k) ? [750, 640] : (/^ask-longnum$/.test(k) ? [640, 860] : (/^ask-(liked|noted)$/.test(k) ? [750, 640, 860] : [750])));
  for (const w of widths) {
    const d = Object.assign({}, F[k], w < 680 ? { narrow: true } : {});
    const nm = k + (k.startsWith('stress') ? '-' + (w === 640 ? '320pt' : '430pt') : (w === 640 ? '-320pt' : (w === 860 ? '-430pt' : '')));
    fs.writeFileSync(path.join(OUT, nm + '.html'), pageHtml('pages/aiask/index', d, !/^(stress-)?ask($|-lite$|-(answer|drawer|empty|fix|liked|noted|3lines|longnum|doclink|rtmenu|thinking|plus|trend))/.test(k), { tpl: true, tplObj: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"').replace(/max-width:340px/g, 'max-width:' + (w < 680 ? 680 : 340) + 'px').replace('width:750px', w < 750 ? 'width:750px' : 'width:' + w + 'px') + ('<style>textarea{resize:none !important}' + (k === 'ask-3lines' ? '.inp{height:168px !important}' : '') + '</style>' + (k === 'ask-3lines' ? '<script>window.addEventListener("load",function(){setTimeout(function(){document.querySelector(".inp").value="三级螺纹 25 这个月出了多少\\n再按客户拆一下\\n只看已开票的";var f=document.querySelector(".foot").getBoundingClientRect(),p=document.querySelector(".page");p.style.paddingBottom=Math.ceil(innerHeight-f.top+16*innerWidth/750)+"px";document.title="footPad="+p.style.paddingBottom},300)})</script>' : '') ));
    (groups.all = groups.all || []).push(path.join(OUT, nm + '.html') + '@' + w, path.join(OUT, nm + '.png'));
  }
}
if (groups.all && !process.env.NOPNG) {   // NOPNG=1：只出 html 不截图（d4073 量尺用）
  // 每 6 张一批、一批一个 Chrome（同一个 Chrome 连渲多页偶发卡死），批与批串行；每批限时 120 秒，超时报出是哪几张没出
  for (let i = 0; i < groups.all.length; i += 12) {
    const part = groups.all.slice(i, i + 12);
    const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...part], { stdio: 'inherit', env: env(750), timeout: 120000, killSignal: 'SIGTERM' });
    part.filter((x, j) => j % 2 === 1 && !fs.existsSync(x)).forEach(x => console.log('未出图', x));
    if (r.error || r.status) console.log('批异常', i / 12, r.error ? String(r.error.code) : r.status);
  }
}
console.log('done', OUT, Object.keys(F).length);
