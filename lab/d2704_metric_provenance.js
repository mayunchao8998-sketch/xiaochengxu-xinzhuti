// -*- coding: utf-8 -*-
// d2704 · 2026-10-19 问089-6-05：认不出的指标给候选（05a）、带数回答并进口径（05b）。预览目录：docs/设计/编号预览-20261018-问089-6/
// 正例：
//   候选：只在最后一次查指标是「表里没有」时出；只给本岗位能看的；2～3 个、最多 3 个；客户岗不出；开关关时不出
//   口径：带数回答由程序并进「先进先出」，不经模型；口径里没写先进先出的指标不并；客户岗不出内部口径
//   前端：pages/aiask 候选胶囊（青绿玻璃、88rpx、点了用指标名重问）、口径进已查明细格；只收白名单口径词
// 反证：D2704_MUT=<k> 重跑本文件（child），撤掉对应实现，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2704_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', MET = 'cloudfunctions/ai/metrics.js';
const FJS = 'miniprogram/pages/aiask/index.js', FML = 'miniprogram/pages/aiask/index.wxml', FSS = 'miniprogram/pages/aiask/index.wxss', FPK = 'miniprogram/pages/aiask/pk.js';
const MUTS = {
  cand_role: [MET, 'if (n && ok[n.id] && names.indexOf(ok[n.id]) < 0)', 'if (n && n.name && names.indexOf(n.name) < 0)'],
  cand_cap: [MET, 'o.mcands = names.slice(0, 3);', 'o.mcands = names.slice(0, 30);'],
  cand_min: [MET, 'if (names.length >= 2) o.mcands', 'if (names.length >= 0) o.mcands'],
  guest_guard: [MET, "me.role === 'guest') return o;", "false) return o;"],
  cal_off: [MET, "o.mcal = '先进先出';", 'o.mcal = undefined;'],
  cal_any: [MET, "/先进先出/.test(String(BY_ID[x.result.metric].caliber || ''))", 'true'],
  srv_cand: [SRV, 'mcands: provOut.mcands, ', ''],
  srv_cal: [SRV, 'mcal: provOut.mcal,', ''],
  f_h88: [FSS, 'min-height:88rpx;', 'min-height:72rpx;'],
  f_tap: [FPK, "add(c, { send: c, tone: i === 0 ? 'rec' : '' })", "add(c, { tone: i === 0 ? 'rec' : '' })"],   // 候选选项行不带 send＝点了不重问
  f_cal_white: [FJS, "d.mcal === '先进先出' ? '先进先出' : ''", "typeof d.mcal === 'string' ? d.mcal : ''"],
  f_cap3: [FJS, "concat(Array.isArray(d.mcands) ? d.mcands : []).slice(0, 3).map(String)", "concat(Array.isArray(d.mcands) ? d.mcands : []).slice(0, 30).map(String)"],
  f_name: [FJS, "queryMetric: '指标表' };", '};']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  if (m[0] === MET) {
    require('./load');
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const C = require('./d2690_fn_common');
const { S, asst, ask, REPO } = C;
const M = require('../cloudfunctions/ai/metrics.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rdf = f => fs.readFileSync(path.join(REPO, f), 'utf8');
const SPEC = 'Φ18×9000';
const nameOf = id => (M.BY_ID[id] || {}).name;
const askQ = (who, q, args) => ask(who, q + ' queryMetric', 'queryMetric', args).then(x => x.d);
(async () => {
  console.log('\n【d2704】认不出给候选、口径并进出处' + (MUT ? '（撤修：' + MUT + '）' : ''));
  asst.FLAGS.queryMetric = true;
  // ① 候选：只在表里没有时出
  const bossNames = M.visible('boss').map(r => r.name);
  const n1 = await askQ('o-bT', '这个指标查一下', { metric: '星期几的吞吐' });
  ok(Array.isArray(n1.mcands) && n1.mcands.length >= 2 && n1.mcands.length <= 3, 'c1 公司领导问表里没有的指标：回包带 2～3 个候选（' + JSON.stringify(n1.mcands) + '）');
  ok(Array.isArray(n1.mcands) && n1.mcands.every(x => bossNames.indexOf(x) >= 0), 'c2 候选都是本岗位能看的指标名');
  ok(n1.mcal === undefined, 'c3 认不出时不带口径');
  const n2 = await askQ('o-sA', '这个指标查一下', { metric: '预付额度还剩多少钱呢' });
  const salesNames = M.visible('sales').map(r => r.name);
  ok(Array.isArray(n2.mcands) && n2.mcands.length >= 2 && n2.mcands.every(x => salesNames.indexOf(x) >= 0) && n2.mcands.indexOf(nameOf('credit_limit')) >= 0 && n2.mcands.indexOf(nameOf('cash_left')) >= 0, 'c4 业务经理问额度类（问736 放开）：候选里有额度、可用现金（' + JSON.stringify(n2.mcands) + '）');
  const n3 = await askQ('o-g', '这个指标查一下', { metric: '星期几的吞吐' });
  ok(n3.mcands === undefined && n3.mcal === undefined, 'c5 客户岗认不出：不给候选');
  const hit = await askQ('o-bT', '这个指标查一下', { metric: 'stock_value_wan', spec: SPEC });
  ok(hit.mcands === undefined, 'c6 查到了：不出候选');
  // ② 口径
  ok(hit.mcal === '先进先出', 'k1 库存货值（口径写先进先出）：回包由程序带口径「先进先出」（' + hit.mcal + '）');
  const nf = await askQ('o-bT', '这个指标查一下', { metric: 'guide_price', spec: SPEC });
  ok(nf.mcal === undefined && nf.mcands === undefined, 'k2 指导价口径没写先进先出：不并口径');
  const gk = await askQ('o-g', '这个指标查一下', { metric: 'stock_spot_guest', spec: SPEC });
  ok(gk.mcal === undefined, 'k3 客户岗：不出内部口径');
  const kp = await askQ('o-k', '这个指标查一下', { metric: 'stock_value_wan', spec: SPEC });
  ok(kp.mcal === undefined, 'k4 库管没有库存货值：拒绝时不带口径');
  // ③ 开关关
  asst.FLAGS.queryMetric = false;
  const off = await askQ('o-bT', '这个指标查一下', { metric: '星期几的吞吐' });
  ok(off.mcands === undefined && off.mcal === undefined, 'o1 开关关：没有候选也没有口径');
  asst.FLAGS.queryMetric = true;
  // ④ provenance 直接喂数
  const P = (role, outs) => M.provenance({ role }, outs);
  const nfo = (near) => [{ tool: 'queryMetric', result: { notFound: true, near } }];
  const five = ['stock_tons', 'hold_age_days', 'guide_price', 'purchase_price', 'breakeven_avg'].map(id => ({ id, name: nameOf(id) }));
  ok((P('boss', nfo(five)).mcands || []).length === 3, 'p1 近似指标给 5 个：最多出 3 个');
  ok(P('boss', nfo([five[0]])).mcands === undefined, 'p2 只有 1 个：不出（2～3 个才排胶囊）');
  const mixed = [{ id: 'biz_in_tons', name: nameOf('biz_in_tons') }, five[0], five[1]];   // 领导专属指标（问736 后额度已不是；问737 后毛利、销售也开给业务经理，改用进货吨——进货是全公司的数，不按人）
  const pm = P('sales', nfo(mixed)).mcands;
  ok(Array.isArray(pm) && pm.indexOf(nameOf('biz_in_tons')) < 0 && pm.length === 2, 'p3 回包里混进本岗位看不了的指标：再按岗位过滤掉（' + JSON.stringify(pm) + '）');
  ok(P('guest', nfo(five)).mcands === undefined, 'p4 客户岗：不出');
  ok(P('boss', [{ tool: 'queryMetric', denied: true, result: { notFound: true, near: five } }]).mcands === undefined, 'p5 被拦的调用：不出');
  ok(P('boss', [{ tool: 'getStock', result: { notFound: true, near: five } }]).mcands === undefined, 'p6 不是查指标的工具：不出');
  const withCal = (metric, extra) => [{ tool: 'queryMetric', result: Object.assign({ metric, value: 1 }, extra || {}) }];
  ok(P('boss', withCal('stock_value_wan')).mcal === '先进先出' && P('boss', withCal('stock_value_wan', { noData: true, value: null })).mcal === undefined, 'p7 取不到数（noData）：不并口径');
  ok(P('keeper', withCal('stock_value_wan')).mcal === undefined, 'p8 本岗位不能看的指标：不并口径');
  // ⑤ 前端
  const js = rdf(FJS), ml = rdf(FML), ss = rdf(FSS);
  // 2026-10-31：问168 起指标候选并进 cands（客户候选＋指标候选合计最多 3 个，转字符串），经 PK.local 画成统一选项行；钉点跟现行写法，口径词仍只认白名单「先进先出」
  ok(/PK\.local\(\{ cands: \(Array\.isArray\(d\.cands\) \? d\.cands : \[\]\)\.concat\(Array\.isArray\(d\.mcands\) \? d\.mcands : \[\]\)\.slice\(0, 3\)\.map\(String\)/.test(js) && /mcal: d\.mcal === '先进先出' \? '先进先出' : ''/.test(js), 'f1 前端只收最多 3 个候选和白名单口径词');
  ok(/queryMetric: '指标表'/.test(js), 'f2 查指标进「已查 N 项」的来源名');
  // 候选胶囊不再单独一块（.mcands 随问168 并入选项行）：候选走 cands → PK.local → <pick-list bindpick="tapPick">，点了用候选名作为 send 重问
  ok(/<pick-list wx:if="\{\{item\.done && item\.pk && item\.kind !== 'stepcard'\}\}" pk="\{\{item\.pk\}\}"[^>]*bindpick="tapPick"/.test(ml) && /\(parts\.cands \|\| \[\]\)\.forEach\(\(c, i\) => add\(c, \{ send: c,/.test(rdf('miniprogram/pages/aiask/pk.js')), 'f3 候选胶囊：点了用指标名重问（并入统一选项行 tapPick，send＝候选名）');
  ok(ml.indexOf('<view class="uk">口径</view>') > 0 && ml.indexOf('<view class="uk">口径</view>') < ml.indexOf('<view class="uk">数据截至</view>'), 'f4 口径在已查明细里，标签在上、数字在下，排在数据截至前');
  const cs = (ss.match(/\.cand2\{[^}]*\}/) || [''])[0];
  ok(/min-height:88rpx/.test(cs) && /rgba\(62,148,132,\.26\)/.test(cs) && /backdrop-filter:blur\(16px\)/.test(cs) && /border-radius:16rpx/.test(cs) && !/border-radius:999rpx/.test(cs), 'f5 胶囊样式：高 88rpx、青绿染色、玻璃模糊（照 05a 预览；问469 文字胶囊圆角 999rpx 改 16rpx）');
  ok(/\.page\.v8\.lite \.cand2\{/.test(ss), 'f6 降级帧：.lite 下胶囊去模糊');
  ok(!new RegExp('wen' + 'xi|mill' + 'stock', 'i').test(cs + ml.slice(ml.indexOf('class="mcands')).slice(0, 600)), 'f7 新增片段与冻结区无关');
  ok(!/(教你|请先|提示：)/.test(ml.slice(ml.indexOf('class="mcands')).slice(0, 600)), 'f8 候选区没有说明性灰字');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2704_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status === 1 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2704 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
