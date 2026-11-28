// -*- coding: utf-8 -*-
// 问1093-18（经营报告页前端）：总结半屏「汇报版｜文字版」。照用户 11-16 看过的预览：
//   汇报版（默认）＝三数格（标签在上、数字在下、较上期在数字下）＋总体句＋分项要点＋「需要定的事」（空则不出）＋「下一步」；
//   文字版＝四节（一、总体情况／二、分项情况／三、存在问题／四、下月安排）＋口径页脚；
//   同一份回包摆两种样子，切换不重取数；复制按当前版本；数全取回包 data.汇报，页面不重算、不造数；老回包（无汇报）退回原样。
// 反证：每条改法都必须真命中、且让断言变红（MUT=1..7，本脚本默认还会自己逐条跑一遍并核红）。
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7960_q1093_18_report_brief_toggle.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = Number(process.env.MUT || 0);
const ROOTD = path.join(__dirname, '..');
const RP = path.join(ROOTD, 'miniprogram/pages/report');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 替换必须真命中：没命中就抛错（反证无效不许当通过）
const MUTS = {
  1: ['index.js', "if (m !== this.data.sumMode) this.setData({ sumMode: m });", "this.sumOpen(); this.setData({ sumMode: m });"],
  2: ['index.js', "/万元/.test(String(c['标签'])) ? 10000 : 0", "0"],
  3: ['index.wxml', '<view class="sumsec" wx:if="{{sumDecide.length}}">', '<view class="sumsec">'],
  4: ['index.wxml', '<view class="sumsec"><view class="sumt">{{sumFoot}}</view></view>', ''],
  5: ['index.js', "if (d.sumMode === 'rep') {", 'if (true) {'],
  6: ['index.wxml', '<view class="seg sumseg">', '<view class="sumseg">'],
  9: ['index.js', "if (kind === 'custom') return md(rg[0]) + '～' + md(rg[1]) + ' 经营情况';", "if (kind === 'custom') return '山晋国贸 ' + md(rg[0]) + '～' + md(rg[1]) + ' 经营情况';"],
  10: ['index.js', "out.push('当日批完 ' + n + ' 张待批计划')", "out.push('跟进 ' + n + ' 张待批计划')"],
  14: ['index.js', "out.push('催提 ' + k + ' 张已批未提的单')", "out.push('跟进已批未提 ' + k + ' 张')"],
  15: ['index.js', "return sumEnd(n + ' 张待批计划等您审批');", "return sumEnd(n + ' 张待批');"],
  17: ['index.js', "body.indexOf('要不要让价出货') < 0 ? '，要不要让价出货'", "true ? '，要不要让价出货'"],
  16: ['index.js', "const head = body && body.indexOf(name) < 0 && !/^(盈利提醒|待我审批)$/.test(name) ? name + ' ' : '';", "const head = '';"],
  11: ['index.js', "p2(nw.getHours()) + ':' + p2(nw.getMinutes()) + '，口径：'", "'，口径：'"],
  12: ['index.js', "join('，')) }));\n  const decide", "join('；')) }));\n  const decide"],
  13: ['index.wxss', ".s::after{content:'';position:absolute;left:50%;top:50%;width:88rpx;min-width:100%;height:88rpx;", ".s::after{content:'';position:absolute;left:50%;top:50%;width:88rpx;min-width:100%;height:60rpx;"],
  8: ['index.js', "kind === 'week' ? '本周' : kind === 'lastWeek' ? '上周'", "kind === 'week' ? '本月' : kind === 'lastWeek' ? '本月'"],
  7: ['index.wxss', '.sumcells{margin:0 0 48rpx;}', '.sumcells{margin:0 0 50rpx;}']
};
const src = {};
['index.js', 'index.wxml', 'index.wxss'].forEach(f => { src[f] = fs.readFileSync(path.join(RP, f), 'utf8'); });
if (MUT) {
  const [f, a, b] = MUTS[MUT];
  if (src[f].split(a).length !== 2) { console.log('❌ 反证 m' + MUT + ' 替换未命中，无效'); process.exit(2); }
  src[f] = src[f].replace(a, b);
}
// 页面脚本读文件时换成（可能被改过的）文本
const rfs = fs.readFileSync;
fs.readFileSync = function (p, ...r) {
  if (typeof p === 'string' && p.startsWith(RP + path.sep) && src[path.basename(p)] !== undefined && path.dirname(p) === RP && /index\.js$/.test(p)) return src['index.js'];
  return rfs.call(fs, p, ...r);
};

let calls = [];
let reply = null;
const { mkPage } = require('./mpload');
const copied = [];
wx.setClipboardData = o => copied.push(o.data);
wx.cloud = { callFunction: o => { calls.push(o.data); return Promise.resolve({ result: reply }); } };
const mk = () => mkPage('pages/report/index.js', { call: async () => ({}), modal() {}, alert() {} });
const BRIEF = (extra) => ({
  ok: true, data: Object.assign({
    text: '【购销】x', 节: [{ 节: '购销', 工具: 'bizSummary', 文: 'x' }], 下一步: [{ 项: '待批计划', 工具: 'a', 文: '3 张待批。' }, { 项: '压货规格', 工具: 'b', 文: 'Φ25 压货。' }],
    汇报: {
      单位: '山晋国贸', 期间: { 起: '2026-11-01', 止: '2026-11-16', 对比期: null }, 口径: '先进先出',
      总体: '本月销售 286.340 吨。',
      数格: [
        { 标签: '销售（吨）', 值: '286.340', 较上期: { 差: 32.15, 率: 12 } },
        { 标签: '毛利（万元）', 值: '9.640', 较上期: { 差: 12800, 率: 15 } },
        { 标签: '在库（吨）', 值: '912.480', 较上期: { 差: -58.2, 率: -6 } }],
      分段要点: [{ 节: '购销', 要点: ['销售额 112.870 万元', '毛利率 8.54%'] }, { 节: '库存', 要点: ['待出库 86.500 吨'] }],
      需要定的事: [{ 项: '待批计划', 要点: ['3 张待批'] }, { 项: '压货规格', 要点: [] }, { 项: '提货', 要点: ['已批未提 5 张'] }]
    }
  }, extra || {})
});
const tick = () => new Promise(r => setTimeout(r, 20));

(async () => {
  console.log('\n【d7960】问1093-18 总结半屏 汇报版｜文字版' + (MUT ? '（反证 m' + MUT + '）' : ''));
  const pg = mk();
  pg._r = { period: { current: ['2026-11-01', '2026-11-16'] } };
  pg.setData({ kind: 'month' });
  reply = BRIEF();
  calls = [];
  pg.sumOpen(); await tick(); await tick();
  let d = pg.data;
  ok(calls.length === 1 && d.sumHasRep && d.sumMode === 'rep', '打开取一次数，默认汇报版');
  ok(d.sumCells.length === 3 && d.sumCells[0].k === '销售（吨）' && d.sumCells[0].v === '286.340' && d.sumCells[2].k === '在库（吨）', '三数格：标签带单位，数字取回包原值');
  ok(d.sumCells[0].d === '较上期 +32.150', '销售较上期：吨三位小数带符号');
  ok(d.sumCells[1].d === '较上期 +1.280', '毛利较上期：元折万元三位小数带符号');
  ok(d.sumCells[2].d === '较上期 -58.200', '在库较上期：吨三位小数带符号（问1093-18-09）');
  ok(d.sumOverall === '本月销售 286.340 吨。' && d.sumPts.length === 2 && d.sumPts[0].t === '购销：销售额 112.870 万元，毛利率 8.54%。', '总体句与分项要点照回包摆放');
  ok(d.sumDecide.length === 3 && d.sumSteps.length === 3 && d.sumSteps.length <= 3, '需要定的事照回包，下一步不超 3 条');
  pg.sumSwitch({ currentTarget: { dataset: { m: 'text' } } }); await tick();
  d = pg.data;
  ok(calls.length === 1 && d.sumMode === 'text', '切到文字版不重取数');
  ok(d.sumTextSecs.map(x => x.h).join('|') === '一、总体情况|二、分项情况|三、存在问题|四、下月安排', '文字版四节标题');
  ok(/^截至 11-16 \d\d:\d\d，口径：先进先出。$/.test(d.sumFoot), '文字版口径页脚：截至 MM-DD HH:MM（问1093-18-04）');
  copied.length = 0; pg.sumCopy();
  ok(copied.length === 1 && copied[0].includes('一、总体情况') && !copied[0].includes('需要定的事'), '文字版下复制四节全文');
  pg.sumSwitch({ currentTarget: { dataset: { m: 'rep' } } }); await tick();
  copied.length = 0; pg.sumCopy();
  ok(copied.length === 1 && copied[0].includes('需要定的事') && !copied[0].includes('一、总体情况'), '汇报版下复制汇报版全文');
  // 需要定的事为空：整节不出；文字版去掉第三、四节
  const p2 = mk(); p2._r = pg._r; p2.setData({ kind: 'month' });
  const b2 = BRIEF(); b2.data.汇报.需要定的事 = []; reply = b2;
  p2.sumOpen(); await tick(); await tick();
  ok(p2.data.sumDecide.length === 0 && p2.data.sumSteps.length === 0 && p2.data.sumTextSecs.map(x => x.h).join('|') === '一、总体情况|二、分项情况', '无需定的事：汇报版不出这两节，文字版只留一、二节');
  { const b5 = BRIEF(); b5.data.汇报.数格[2].较上期 = null; reply = b5; const p5 = mk(); p5._r = pg._r; p5.setData({ kind: 'month' }); p5.sumOpen(); await tick(); await tick(); ok(p5.data.sumCells[2].d === '', '无较上期的格不出该行'); }
  // 老回包（无汇报）：退回原样
  const p3 = mk(); p3._r = pg._r; p3.setData({ kind: 'month' });
  const b3 = BRIEF(); delete b3.data.汇报; reply = b3;
  p3.sumOpen(); await tick(); await tick();
  ok(p3.data.sumHasRep === false && p3.data.sumSecs.length === 1, '回包没有汇报字段：不出分段控件，按原样逐节出文');
  // 问1110：标题随所选期间走
  const tt = async (kind, cur, extra) => { const q = mk(); q._r = { period: { kind, current: cur } }; q.setData(Object.assign({ kind }, extra || {})); reply = BRIEF(); q.sumOpen(); await tick(); return q.data.sumTitle; };
  ok(await tt('month', ['2026-11-01', '2026-11-16']) === '山晋国贸 11 月经营情况', '标题·本月：照预览「11 月经营情况」');
  ok(await tt('lastWeek', ['2026-11-09', '2026-11-15']) === '山晋国贸 上周经营情况', '标题·上周：不再写「11 月」');
  ok(await tt('week', ['2026-11-16', '2026-11-16']) === '山晋国贸 本周经营情况', '标题·本周');
  ok(await tt('custom', ['2026-11-03', '2026-11-12'], { cStart: '2026-11-03', cEnd: '2026-11-12' }) === '11-03～11-12 经营情况', '标题·自选：去山晋国贸前缀，写所选起止，保一行（问1093-18-06）');
  ok(d.sumCells[2].k === '在库（吨）' && d.sumCells[2].d === '较上期 -58.200' && d.sumCells[0].d === '较上期 +32.150', '在库格也带较上期、吨 3 位（问1093-18-09）');
  { const b6 = BRIEF(); b6.data.汇报.需要定的事 = [{ 项: '盈利提醒', 要点: ['压货规格 3 项，要不要让价出货'] }, { 项: '盈利提醒', 要点: ['压货规格 2 项'] }]; reply = b6; const p6 = mk(); p6._r = pg._r; p6.setData({ kind: 'month' }); p6.sumOpen(); await tick(); await tick();
    ok(p6.data.sumDecide[0].t === '压货规格 3 项，要不要让价出货。' && p6.data.sumDecide[0].t.split('要不要让价出货').length === 2 && p6.data.sumDecide[1].t === '压货规格 2 项，要不要让价出货。', '要点已以「要不要让价出货」收尾就不再补，只出一遍；未带的照补（问1093-18-10）'); }
  // 问1093-18-01～05：句式照定稿预览
  ok(d.sumDecide[0].t === '3 张待批计划等您审批。' && d.sumDecide[1].t === '压货规格，要不要让价出货。' && d.sumDecide[2].t === '提货 已批未提 5 张。' && !d.sumDecide.some(x => /：/.test(x.t)), '需要定的事：带项名主语、整句句号收尾（-03／问1093-18-07）');
  ok(d.sumSteps[0].t === '当日批完 3 张待批计划。' && d.sumSteps[1].t === '定下压货规格的出货方案。' && d.sumSteps[2].t === '催提 5 张已批未提的单。', '下一步：动宾行动句，有已批未提就出催提行（-01／问1093-18-08）');
  ok(d.sumSteps.every(x => !/^(处理|跟进)/.test(x.t) && !/待批。$/.test(x.t)), '下一步不再是「动词＋要点原句」（-08）');
  ok(d.sumSteps.every(x => /。$/.test(x.t) && !/^跟进待批计划$/.test(x.t)) && !d.sumSteps.some(x => /；/.test(x.t)), '下一步每条句号收尾，不再是「跟进＋项名」（-01）');
  const t4 = d.sumTextSecs.filter(x => /四、/.test(x.h))[0];
  ok(t4 && /。$/.test(t4.t) && t4.t.split('。').length === 2 && /；/.test(t4.t) && !/跟进待批计划/.test(t4.t), '下月安排：行动句分号相连，句号收尾（-05）');
  ok(d.sumTextSecs[1].t.split('\n').every(x => /。$/.test(x) && !/；/.test(x)), '文字版分项：逗号分隔、句号收尾（-02）');
  // 静态：结构与间距
  const wx2 = src['index.wxml'], ss = src['index.wxss'];
  ok(/<view class="seg sumseg">[\s\S]*汇报版[\s\S]*文字版/.test(wx2), '半屏顶是汇报版｜文字版分段控件');
  ok(/\.s::after\{content:'';position:absolute;left:50%;top:50%;width:88rpx;min-width:100%;height:88rpx;/.test(ss), '分段控件 .s 热区 ::after 撑到 88rpx（CLAUDE.md 热区 ≥88rpx）');
  ok(/<view class="cells c3 sumcells">[\s\S]*class="cl">\{\{item\.k\}\}[\s\S]*class="cv">\{\{item\.v\}\}[\s\S]*class="cdl"/.test(wx2), '数格：标签在上、数字在下、较上期再下');
  ok(wx2.includes('wx:if="{{sumDecide.length}}"') && wx2.includes('wx:if="{{sumSteps.length}}"'), '需要定的事／下一步为空时整节不渲染');
  ok(wx2.includes('{{sumFoot}}'), '文字版带口径页脚');
  const blk = (ss.match(/\/\* 问1093-18[\s\S]*?\.cdl\{[^}]*\}/) || [''])[0];
  ok(/\.sumseg\{margin:0 0 32rpx;\}/.test(blk) && /\.sumcells\{margin:0 0 48rpx;\}/.test(blk) && /\.cdl\{[^}]*margin-top:8rpx/.test(blk), '新增样式：间距 32／48／8，全在 4pt 网格内');
  const px = (blk.match(/-?\d+(\.\d+)?rpx/g) || []).map(x => parseFloat(x));
  ok(px.length >= 3 && px.every(n => n % 8 === 0), '新增样式 rpx 全是 8 的倍数');
  ok(!/<view class="sum(hint|note|tip)/.test(wx2) && !/说明|提示/.test((wx2.match(/<sheet[\s\S]*?<\/sheet>/) || [''])[0]), '半屏里没有说明性灰字');
  console.log(bad ? '\n❌ d7960 有 ' + bad + ' 项失败' : '\n✅ d7960 全部通过（' + total + ' 项）');
  if (!MUT && process.env.NO_SELFMUT !== '1' && !bad) {
    let miss = 0;
    for (const k of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: String(k), NO_SELFMUT: '1' }), encoding: 'utf8', timeout: 120000 });
      const red = r.status === 1;
      console.log((red ? '  ✅ ' : '  ❌ ') + '反证 m' + k + (red ? ' 真红' : ' 没变红（status ' + r.status + '）'));
      if (!red) miss++;
    }
    if (miss) { console.log('\n❌ d7960 反证有 ' + miss + ' 条没变红'); process.exit(1); }
    console.log('\n✅ d7960 含 ' + Object.keys(MUTS).length + ' 条反证全部真红');
  }
  process.exit(bad ? 1 : 0);
})();
