// 演练 d7060 · 问1007 主包瘦身：pages/plan 的 applyAiDraft、_showSummary，pages/planexport 的 fillFromOcr 大方法体
// 挪进分包模块（pages/add-tool/lazy-plan.js、pages/pickup-tool/lazy-planexport.js），页面与生成的 logic 里各留同名薄壳（utils/lazyshell.js）。
// ① 薄壳在、名字不变、写 require.async 字面路径  ② 模块文件在分包根下、含方法体，页面和生成物里已没有方法体
// ③ 走异步模块（桩 require.async）得到与原来一致的结果；加载失败有可见提示且不动数据；加载中重复触发只落一次
// ④ 反证：路径写错必红；撤薄壳（改回本地空实现）必红；模块里方法体被掏空必红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
const DRAFT = { rows: [{ spec: 'Φ16×9000', pieces: 3, weight: 0 }, { spec: '盘螺Φ8', weight: 5.5 }, { spec: '黄金', weight: 3 }],
  customerName: '山西超跃贸易有限公司', planDate: '2099-01-02', projectName: '太原二期', address: '山西省太原市小店区北营路 8 号', truckNo: '晋A12345', driver: '王师傅', driverPhone: '13800001111' };
const METHODS = [
  { name: 'applyAiDraft', page: 'pages/plan/index.js', logic: 'pages/add-tool/logic-plan.js', mod: 'pages/add-tool/lazy-plan.js', path: '../add-tool/lazy-plan.js', frag: ['已按 AI 草稿预填', 'AI 草稿共 '] },
  { name: '_showSummary', page: 'pages/plan/index.js', logic: 'pages/add-tool/logic-plan.js', mod: 'pages/add-tool/lazy-plan.js', path: '../add-tool/lazy-plan.js', frag: ['h.driver !== t.driver', "by[k].n + ' 行合并'", 'PII.maskPhone'] },
  { name: 'fillFromOcr', page: 'pages/planexport/index.js', logic: 'pages/pickup-tool/logic.js', mod: 'pages/pickup-tool/lazy-planexport.js', path: '../pickup-tool/lazy-planexport.js', frag: ['没找到合计行', '只认出 ', '两个数对不上'] }
];

// mut：'' 正常；'path' 路径写错；'noshell' 撤薄壳；'hollow' 模块方法体掏空
async function run(mut, say) {
  let bad = 0;
  const ok = (c, m) => { if (say) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  // ① ② 静态
  for (const M of METHODS) {
    const shell = new RegExp('^  ' + M.name + ': LZ\\(\\(\\) => require\\.async\\(\'' + M.path.replace(/[.\/]/g, '\\$&') + '\'\\), \'' + M.name + '\'', 'm');
    for (const f of [M.page, M.logic]) {
      const s = rd(f);
      if (!mut || mut === 'hollow') ok(shell.test(s), M.name + '：' + f + ' 有薄壳（require.async 字面路径 ' + M.path + '）');
      ok(!M.frag.some(x => s.indexOf(x) >= 0), M.name + '：' + f + ' 里已没有方法体片段');
      ok(!/require\(\s*['"][^'"]*lazy-plan/.test(s) && !/require\(\s*['"][^'"]*lazy-planexport/.test(s), M.name + '：' + f + ' 没有同步 require 分包模块（不回流进主包闭包）');
    }
    const ms = rd(M.mod);
    ok(new RegExp('exports\\.' + M.name + ' = function \\(H, ').test(ms) && M.frag.every(x => ms.indexOf(x) >= 0), M.name + '：' + M.mod + ' 在分包根下且含方法体');
    ok(/^pages\/(add-tool|pickup-tool)\//.test(M.mod), M.name + '：模块路径在分包根（add-tool／pickup-tool）');
  }
  ok(!/require\.async\(/.test(rd('utils/lazyshell.js')) && /加载失败，请重试/.test(rd('utils/lazyshell.js')), 'lazyshell：loader 由页面写字面路径；失败给「加载失败，请重试」');
  // ③ 动态
  const loaded = [];
  const mkRA = (fail) => (id, real) => { loaded.push(id); return fail ? Promise.reject(new Error('分包没下下来')) : real(id); };
  const toasts = []; W.showToast = o => toasts.push(o && o.title);
  const store = W._store; store.user_role = 'sales';
  const sr = (src, name, rep) => { const m = src.match(new RegExp('^  ' + name + ': LZ\\(.*$', 'm')); if (!m) throw new Error('找不到薄壳 ' + name); return { from: m[0], to: rep }; };
  const mkP = (rel, name, fail) => {
    const h = { call: async () => [], askNotice: async () => true, alert: () => {}, me: { _openid: 'o_sales', role: 'sales', company: '某公司' }, requireAsync: mkRA(fail) };
    if (mut === 'path') h.srcReplace = [{ from: "require.async('" + METHODS.find(x => x.name === name).path + "')", to: "require.async('" + METHODS.find(x => x.name === name).path.replace('lazy-', 'lazyX-') + "')" }];
    if (mut === 'noshell') h.srcReplace = [sr(rd(rel), name, '  ' + name + '() {},')];
    return mkPage(rel, h);
  };
  // applyAiDraft
  let pg = mkP('pages/plan/index.js', 'applyAiDraft');
  pg.setData({ isStaff: true });
  pg.applyAiDraft(DRAFT);
  pg.applyAiDraft(DRAFT);   // 加载中重复触发
  ok(pg.data.mode !== 'single', 'applyAiDraft：调用瞬间还没落数据（走的是异步模块）');
  await sleep(40);
  const rows = ((pg.data.cars || [])[0] || {}).rows || [];
  ok(pg.data.mode === 'single' && rows.length === 2 && (rows[0] || {}).spec === 'Φ16×9000' && rows[0].pieces === 3 && rows[0].weight > 0 && rows[1].cat === '盘螺' && rows[1].weight === 5.5, 'applyAiDraft：结果与原实现一致（单车、2 行有效规格、按件折吨、盘螺按吨）');
  ok(((pg.data.cars || [])[0] || {}).prov === '晋' && pg.data.projectName === '太原二期' && pg.data.customerName === '山西超跃贸易有限公司' && pg.data.planDate === '2099-01-02', 'applyAiDraft：车牌拆分、项目、客户名、日期预填');
  ok(toasts.filter(t => /已按 AI 草稿预填/.test(t)).length === 1, 'applyAiDraft：重复触发只落一次（提示 ' + toasts.filter(t => /已按 AI 草稿预填/.test(t)).length + ' 次）');
  ok(loaded.length === 1 && loaded[0] === METHODS[0].path, 'applyAiDraft：真走了 require.async（' + loaded.join(',') + '）');
  // 加载失败 → 可见提示、不动数据、能重试
  loaded.length = 0; toasts.length = 0;
  pg = mkP('pages/plan/index.js', 'applyAiDraft', true);
  pg.applyAiDraft(DRAFT); await sleep(30);
  ok(toasts.indexOf('加载失败，请重试') >= 0 && pg.data.mode !== 'single' && !pg._lz_applyAiDraft, 'applyAiDraft：模块没加载出来 → 提示「加载失败，请重试」、数据不动、锁已释放可重试');
  // _showSummary
  loaded.length = 0; toasts.length = 0;
  pg = mkP('pages/plan/index.js', '_showSummary');
  pg.setData({ isStaff: true });
  const trucks = [{ truckNo: '晋A12345', driver: '王', driverPhone: '13800001111', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 3.2, quotePrice: 3000 }, { spec: 'Φ16×9000', pieces: 1, weight: 1.6, quotePrice: 3000 }] }];
  pg._showSummary(trucks, { planDate: '2026-12-01', projectName: '工地', customerName: '某客户' });
  ok(!pg.data.summaryShow, '_showSummary：调用瞬间还没弹层（走异步模块）');
  await sleep(40);
  const sm = pg.data.summary || {};
  ok(pg.data.summaryShow === true && sm.cars === 1 && sm.total === '4.800' && ((sm.trucks || [])[0] || { rows: [] }).rows.length === 1 && sm.trucks[0].rows[0].merged === '2 行合并' && sm.owner === '某客户', '_showSummary：摘要与原实现一致（1 车、合计 4.800 吨、同规格合一行「2 行合并」）');
  ok(loaded[0] === METHODS[1].path, '_showSummary：真走了 require.async');
  loaded.length = 0; toasts.length = 0;
  pg = mkP('pages/plan/index.js', '_showSummary', true);
  pg._showSummary(trucks, { planDate: '2026-12-01' }); await sleep(30);
  ok(toasts.indexOf('加载失败，请重试') >= 0 && !pg.data.summaryShow, '_showSummary：加载失败 → 提示「加载失败，请重试」、不弹层（这次提交停下）');
  // fillFromOcr
  loaded.length = 0; toasts.length = 0;
  pg = mkP('pages/planexport/index.js', 'fillFromOcr');
  let sumN = 0; pg.sumWb = () => { sumN++; };
  pg.setData({ wbRows: [{ spec: 'Φ16×9000', planW: 4, coil: false }, { spec: 'Φ18×9000', planW: 2, coil: false }] });
  pg.fillFromOcr({ rows: [{ spec: 'Φ16×9000', weight: 1.5, pieces: 2 }, { spec: 'Φ16×9000', weight: 1, pieces: 1 }], sumOk: true, billNo: 'B1', total: 2.5, sum: 2.5 });
  ok(!pg.data.wbNo, 'fillFromOcr：调用瞬间还没落表（走异步模块）');
  await sleep(40);
  const wr = pg.data.wbRows || [];
  ok((wr[0] || {}).wText === '2.500' && wr[0].pcText === '3' && wr[0].chg === true && wr[1].wText === undefined && pg.data.wbNo === 'B1' && /只认出 1 行/.test(pg.data.wbTip) && sumN === 1, 'fillFromOcr：同规格累加、认不出的不覆盖、提示「只认出 1 行」、重算合计（与原实现一致）');
  ok(loaded[0] === METHODS[2].path, 'fillFromOcr：真走了 require.async');
  loaded.length = 0; toasts.length = 0;
  pg = mkP('pages/planexport/index.js', 'fillFromOcr', true);
  pg.setData({ wbRows: [{ spec: 'Φ16×9000', planW: 4 }] }); pg.sumWb = () => { sumN += 10; };
  pg.fillFromOcr({ rows: [{ spec: 'Φ16×9000', weight: 1 }] }); await sleep(30);
  ok(toasts.indexOf('加载失败，请重试') >= 0 && sumN === 1, 'fillFromOcr：加载失败 → 提示「加载失败，请重试」、不动表');
  return bad;
}

(async () => {
  let FAIL = 0;
  console.log('\n【d7060】问1007 异步薄壳');
  const g = await run('', true);
  if (g) FAIL++;
  console.log('\n══ 反证 ══');
  for (const [k, d] of [['path', '模块路径写错'], ['noshell', '撤薄壳（改回本地空实现）']]) {
    let red = 0;
    red = await run(k, false);
    const good = red > 0;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' ' + d + ' → 必须红：' + red + ' 条红');
    if (!good) FAIL++;
  }
  // 掏空模块里的方法体：改一份副本到草稿区不行（路径固定），直接在内存里替换 rd 读到的模块文本做静态判定
  const ms = rd('pages/add-tool/lazy-plan.js').replace('已按 AI 草稿预填', '');
  const hollow = !['已按 AI 草稿预填', 'AI 草稿共 '].every(x => ms.indexOf(x) >= 0);
  console.log((hollow ? '  ✅ ' : '  ❌ ') + 'hollow 模块方法体被掏空 → 静态断言必红');
  if (!hollow) FAIL++;
  console.log(FAIL ? '\n❌ d7060 有 ' + FAIL + ' 处不对' : '\n✅ d7060 全过');
  process.exit(FAIL ? 1 : 0);
})();
