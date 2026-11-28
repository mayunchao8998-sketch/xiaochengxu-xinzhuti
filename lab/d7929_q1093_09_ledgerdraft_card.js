// 问1093-09（问898／问964）：经营报告「出账稿」盈亏卡与「亏损风险规格」列表。
// 查：标签与角标跟所选期间（本周／上周／本月／自选）一个词；元两位千分位、单位进标签；三格一行（数太长退两列）；未计价吨数并排一格；
// 跌价风险写明估算；亏损风险规格「在库（吨）」「浮亏（元）」、名次靠左；云端回包带分数；两份 ledgerdraft.js 一致。
// 反证 MUT=1：把上述每一处改回旧样，应全部变红。
const fs = require('fs'), path = require('path'), Module = require('module');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
const mp = path.join(__dirname, '..', 'miniprogram/');
const rd = f => fs.readFileSync(mp + f, 'utf8');
let ldjs = rd('pages/report/ledgerdraft.js'), wr = rd('pages/report/weekrisk.js'), wxml = rd('pages/report/index.wxml'), wxss = rd('pages/report/index.wxss'), idx = rd('pages/report/index.js');
let cloud = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/ledgerdraft.js'), 'utf8'), ldCopy = rd('pages/ledgerdraft/ledgerdraft.js'); let dwxml = rd('pages/ledgerdraft/index.wxml');
if (MUT) {
  ldjs = ldjs.split('toFixed(2)').join('toFixed(0)').replace("per + '毛利（元）'", "'本周毛利'").replace("'亏损单（张）'", "'亏损单'").replace("'估算跌价（元）'", "'跌价风险'").replace('Number(d.pendingMilli) > 0', 'false').replace("String(c.v).length > 11", 'false');
  wr = wr.replace('floatYuan: fen2(x), open', 'floatYuan: sgn(x.floatYuan), open');
  wxml = wxml.replace('<text class="ch gy">{{ld.per}}</text>', `<text class="ch gy" wx:if="{{kind === 'week' || kind === 'month'}}">上周</text>`).replace('{{rkPer}}', '上周').replace('在库（吨）', '在库 吨').replace('浮亏（元）', '浮亏 元').split('{{ld.topCols}}').join('');
  wxss = wxss.replace('.cells.c3{', '.cells.c3x{').replace('.rkn{display:inline-block;min-width:32rpx;margin-right:16rpx;text-align:left;', '.rkn{display:inline-block;width:48rpx;margin-right:16rpx;text-align:right;');
  idx = idx.replace('LDV.view(r.data, per)', 'LDV.view(r.data)').replace('rkPer: per', 'rkPer: ""');
  cloud = cloud.replace('totalFen: cur.drop.totalFen', 'totalFen: 0');
  dwxml = dwxml.replace('跌价风险（估算，元）', '跌价风险');
}
const load = (src, name) => { const m = new Module(mp + 'pages/report/' + name); m.filename = mp + 'pages/report/' + name; m.paths = Module._nodeModulePaths(path.dirname(m.filename)); m._compile(src, m.filename); return m.exports; };
const LD = load(ldjs, 'ledgerdraft.js'), WR = load(wr, 'weekrisk.js');
const base = () => ({ status: 'ok', periodText: '11/09–11/11', basis: '先进先出', src: 's', asOfText: '数据截至', cells: [{ k: '收入', v: '3' }, { k: '先进先出成本', v: '2' }, { k: '毛利', v: '1,315' }],
  saleFen: 531512, cogsFen: 400000, grossFen: 131512, pendingMilli: 0,
  loss: { status: 'ok', n: 0, rows: [] }, drop: { status: 'ok', totalYuan: -9653, totalFen: -965312, rows: [{ spec: 'Φ28×12000', text: 't', floatYuan: -2823, floatFen: -282345 }] }, unbilled: null, diff: [] });
console.log('\n【d7929】问1093-09 出账稿盈亏卡' + (MUT ? '（反证）' : ''));
{ const v = LD.view(base(), '本月');
  ok(v.top[0].k === '本月毛利（元）' && v.per === '本月', '标签跟所选期间：本月 → 「本月毛利（元）」，角标同一个词');
  ok(LD.view(base(), '自选').top[0].k === '自选毛利（元）' && LD.view(base(), '上周').top[0].k === '上周毛利（元）' && LD.view(base()).top[0].k === '本周毛利（元）', '自选／上周／缺省（本周）各写各的，不串');
  ok(v.top[0].v === '1,315.12' && v.top[2].v === '-9,653.12' && v.top[2].c === 'dn', '元两位千分位：毛利 1,315.12、跌价 -9,653.12（负数标红）');
  ok(v.top[1].k === '亏损单（张）' && v.top[1].v === '0' && v.top[2].k === '估算跌价（元）', '亏损单（张）；跌价标签写明估算、单位进标签');
  ok(v.top.length === 3 && v.topCols === 'c3', '没未计价吨数：三格一行（c3）');
  const b = base(); b.pendingMilli = 12340; const v2 = LD.view(b, '本周');
  ok(v2.top.length === 4 && v2.top[3].k === '未计价（吨）' && v2.top[3].v === '12.340', '有未计价吨数：并排多一格「未计价（吨）」吨 3 位');
  const c = base(); c.grossFen = 123456789012; c.saleFen = 123456789012 + 400000; const v3 = LD.view(c, '本月');
  ok(v3.top[0].v === '1,234,567,890.12' && v3.topCols === 'c2', '数太长（>11 字）退两列，不被切');
  ok(v.cells[0].k === '收入（元）' && v.cells[2].k === '本月毛利（元）' && v.cells[2].v === '1,315.12' && v.cells[1].v === '4,000.00', '全屏页数格：单位进标签、两位小数');
  ok(v.dropRows[0].amt === '-2,823.45', '跌价明细行两位小数');
  const o = base(); delete o.saleFen; delete o.cogsFen; delete o.grossFen; const v4 = LD.view(o, '本周');
  ok(v4.top[0].v === '1,315.00' && v4.cells[0].k === '收入', '旧回包没带分数：沿用整元（毛利 1,315.00），不报错');
}
{ const r = WR.view({ status: 'ok', rows: [{ spec: 'Φ28×12000', rank: 1, tons: 121.7, band: '0–30 天', floatYuan: -2823, floatFen: -282345 }] });
  ok(r.rows[0].floatYuan === '−2,823.45' && r.rows[0].tons === '121.700', '亏损风险规格：浮亏元两位千分位、吨三位'); }
ok(/<text class="bhr">\{\{ld\.periodText\}\}<\/text><text class="ch gy">\{\{ld\.per\}\}<\/text>/.test(wxml), '出账稿角标读 ld.per（所选期间），不写死「上周」');
ok(/亏损风险规格　按最该处理排<\/text><text class="ch gy">\{\{rkPer\}\}<\/text>/.test(wxml), '亏损风险规格角标读 rkPer');
ok(/LDV\.view\(r\.data, per\)/.test(idx) && /rkPer: per/.test(idx) && /KIND_TAG\[this\.data\.kind\]/.test(idx), '页面按所选期间把期间词传给 view');
ok(/class="cells \{\{ld\.topCols\}\}"/.test(wxml), '盈亏卡数格用 topCols（c3／c2）');
ok(/<text class="cl">在库（吨）<\/text>/.test(wxml) && /<text class="cl">浮亏（元）<\/text>/.test(wxml) && !/在库 吨|浮亏 元/.test(wxml), '亏损风险规格数格：单位写成（吨）（元），不用空格');
ok(/\.cells\.c3\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(wxss) && /\.cells\.c3 \.cv,\.cells\.c2 \.cv\{white-space:nowrap/.test(wxss), '三列等宽、数字不换行');
ok(/\.rkn\{display:inline-block;min-width:32rpx;margin-right:16rpx;text-align:left;/.test(wxss), '名次靠左（不再右对齐缩进 48rpx），与下面标签同一左边');
ok(/跌价风险（估算，元）/.test(dwxml), '全屏出账稿页「跌价风险」标题写明估算与单位');
ok(/saleFen: cur\.saleFen, cogsFen: cur\.cogsFen, grossFen: cur\.grossFen/.test(cloud) && /totalFen: cur\.drop\.totalFen/.test(cloud) && /floatFen: x\.floatFen/.test(cloud), '云端回包带分数：收入／成本／毛利／跌价合计与逐行');
ok(ldCopy === ldjs, '两份 ledgerdraft.js（report／ledgerdraft 分包）一致');
console.log(bad ? '\n❌ d7929 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7929 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
