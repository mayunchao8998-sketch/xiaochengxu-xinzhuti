// -*- coding: utf-8 -*-
// d3623 · 问089-5-07 缺口记录运维界面（AI 质检第 4 个分段「缺口」，只读，只运维）
//   1 qcGap 只开给运维；领导、业务经理、库管、物采、客户、闻喜库、分公司领导、没登录直接调一律被拒（服务端读接口自己拦）
//   2 数格：缺口（条）、近 7 日新增（条）、已起草（条）；四列：问句、岗位（中文岗位名）、次数、末次；次数多的在前
//   3 草稿名与最接近的指标跟缺口行走；没有草稿的行给空；只读，不写任何集合，不占模型额度
//   4 页面：第 4 个分段「缺口」、chips「缺口｜草稿」、数格与四列对齐、不动 ROLE_TABS
// 撤修反证：放宽岗位、去掉岗位再认、去掉近 7 日判断、前端缺分段，对应项必须变红
process.env.FIXED_NOW = '2026-10-24T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
global.Page = global.Page || (() => {}); global.getApp = global.getApp || (() => ({})); global.wx = global.wx || { showToast() {}, navigateBack() {} };
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('s', 'sales', { orgUnit: '物资贸易总部' }), U('k', 'keeper'), U('p', 'purchase'), U('g', 'guest', { company: '客户甲', companyKey: 'co1', companyRole: 'owner' }), U('w', 'wenxi')];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.ai_metric_gaps = [
    { _id: 'g4', q: '客户满意度', role: 'sales', count: 1, firstDay: '2026-10-01', lastDay: '2026-10-24' },
    { _id: 'g1', q: '盘螺昨天发了多少车', role: 'sales', count: 5, firstDay: '2026-10-20', lastDay: '2026-10-23' },
    { _id: 'g2', q: '哪个客户本月退货最多', role: 'sales', count: 3, firstDay: '2026-10-10', lastDay: '2026-10-22' },
    { _id: 'g3', q: '进项票逾期几张', role: 'purchase', count: 2, firstDay: '2026-10-18', lastDay: '2026-10-21' }];
  S.ai_metric_drafts = [{ _id: 'g1', gapId: 'g1', name: '盘螺发车数', near: [{ id: 'x', name: '待出库车数' }], status: 'draft' }, { _id: 'g3', gapId: 'g3', name: '进项票逾期', near: [], status: 'draft' }];
};
async function suite(ai) {
  seed();
  for (const o of ['o-b', 'o-bE', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w', 'o-nobody']) { as(o); const r = await ai.main({ action: 'qcGap' }); ok(!r.ok, '1 ' + o + ' 直接调被拒'); }
  as('o-a'); const r = await ai.main({ action: 'qcGap' });
  const d = r.ok && r.data;
  ok(d && d.cnt === 4 && d.new7 === 2 && d.drafted === 2, '2a 数格：缺口 4 条、近 7 日新增 2 条（10-18 起）、已起草 2 条（实得 ' + (d && [d.cnt, d.new7, d.drafted].join('/')) + '）');
  ok(d && d.rows.map(x => x.n).join() === '5,3,2,1' && d.rows[0].role === '业务经理' && d.rows[2].role === '物采' && d.rows[0].last === '10-23', '2b 次数多的在前，岗位中文名，末次 MM-DD');
  const keep = S.ai_metric_gaps; S.ai_metric_gaps = []; for (let i = 0; i < 30; i++) S.ai_metric_gaps.push({ _id: 'm' + i, q: '第' + String.fromCharCode(65 + i) + '类没有的数', role: 'sales', count: 1 + (i % 4), firstDay: '2026-10-20', lastDay: '2026-10-23' });
  const rm = await ai.main({ action: 'qcGap' }), dm = rm.ok && rm.data; S.ai_metric_gaps = keep;
  ok(dm && dm.cnt === 30 && dm.rows.length === dm.cnt, '2d 缺口数格＝列表行数（同一口径、不截断）：30 条缺口，数格 ' + (dm && dm.cnt) + '，列表 ' + (dm && dm.rows.length) + ' 行');
  ok(d && d.rows.length === d.cnt, '2e 小样本也相等：数格 ' + (d && d.cnt) + '，列表 ' + (d && d.rows.length) + ' 行');
  ok(d && d.rows[0].draft.name === '盘螺发车数' && d.rows[0].draft.near === '待出库车数' && d.rows[1].draft === null && d.rows[2].draft.near === '', '3a 草稿名与最接近的指标跟着缺口行走，没草稿给空');
  const before = JSON.stringify([S.ai_metric_gaps, S.ai_metric_drafts]);
  await ai.main({ action: 'qcGap' });
  ok(JSON.stringify([S.ai_metric_gaps, S.ai_metric_drafts]) === before, '3b 只读：不改缺口、草稿');
  ok(ai._t.NO_QUOTA.indexOf('qcGap') >= 0 && JSON.stringify(ai._t.ALLOW.qcGap) === '["admin"]', '3c 不占模型额度；岗位表只有运维（实得 ' + JSON.stringify(ai._t.ALLOW.qcGap) + '）');
  const J = require('../miniprogram/pages/aiqc/index.js'), w = R('miniprogram/pages/aiqc/index.wxml'), s = R('miniprogram/pages/aiqc/index.wxss');
  const v = J.viewGap(d, 'gap'), vd = J.viewGap(d, 'draft');
  ok(v && v.cells.map(c => c.l).join() === '缺口（条）,近 7 日新增（条）,已起草（条）' && v.cells.map(c => c.v).join() === '4,2,2' && v.rows.length === 4 && vd.rows.length === 2, '4a 页面：三个数格、缺口 4 行、草稿 2 行');
  ok(/data-t="gap" bindtap="pickTab">缺口</.test(w) && /seg g3 g4/.test(w) && /data-k="gap" bindtap="pickGapK">缺口</.test(w) && /data-k="draft" bindtap="pickGapK">草稿</.test(w), '4b 页面：第 4 个分段「缺口」、chips「缺口｜草稿」');
  ok(/问句<\/text><text class="gr">岗位<\/text><text class="ln gn">次数<\/text><text class="ln gd">末次/.test(w) && /草稿名/.test(R('miniprogram/pages/aiqc/index.js')) && /最接近的指标/.test(R('miniprogram/pages/aiqc/index.js')), '4c 页面：四列表头问句、岗位、次数、末次；选中行出草稿名、最接近的指标');
  const px = [];
  s.slice(s.indexOf('.seg.g4')).split('}').forEach(r => { (r.match(/(?:^|[;{\s])(?:width|margin|padding|border-radius):[^;}]*/g) || []).forEach(x => (x.match(/-?\d+rpx/g) || []).forEach(v => px.push(parseInt(v, 10)))); });
  ok(px.length > 3 && px.every(x => x % 8 === 0), '4d 样式间距、列宽、圆角取 8 的倍数（共 ' + px.length + ' 个值）');
  ok(!/ROLE_TABS/.test(R('miniprogram/pages/aiqc/index.js') + w), '4e 不动 ROLE_TABS');
}
(async () => {
  console.log('\n【d3623】089-5-07 缺口记录运维界面');
  await suite(load('cloudfunctions/ai/index.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, edits) => {
    const saved = [];
    const back = () => { saved.slice().reverse().forEach(x => { fs.writeFileSync(x.fp, x.orig); delete require.cache[x.fp]; }); };
    let i2;
    try {
      for (const [file, from, to] of edits) {
        const fp = path.join(__dirname, '..', file), orig = fs.readFileSync(fp, 'utf8');
        if (orig.indexOf(from) < 0) throw new Error('找不到原文：' + from);
        saved.push({ fp, orig }); fs.writeFileSync(fp, orig.split(from).join(to)); delete require.cache[fp];
      }
      i2 = load('cloudfunctions/ai/index.js');
    } catch (e) { back(); ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2); } catch (e) { lines.push('❌ 抛错 ' + e.message); }
    console.log = log; back(); const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  const IDX = 'cloudfunctions/ai/index.js', ACT = 'cloudfunctions/ai/aiqc_act.js', MG = 'cloudfunctions/ai/metricgap.js', PG = 'miniprogram/pages/aiqc/';
  await rev('岗位表放宽给领导', [[IDX, "qcGap:        ['admin'],", "qcGap:        ['admin', 'boss'],"]]);
  await rev('读接口不再认运维（岗位表放宽＋去掉自拦）', [[IDX, "qcGap:        ['admin'],", "qcGap:        ['admin', 'sales', 'boss', 'keeper', 'purchase', 'guest', 'wenxi'],"], [ACT, "if (!me || me.role !== 'admin') return d.fail('仅运维可看');", '']]);
  await rev('占模型额度', [[IDX, "'qcAdopt', 'qcGap', 'qcPending', 'adoptMark',", "'qcAdopt', 'qcPending', 'adoptMark',"]]);
  await rev('近 7 日不看日期', [[MG, "String(g.firstDay || '') >= from", 'true']]);
  await rev('不按次数排序', [[MG, "(Number(b.count) || 0) - (Number(a.count) || 0) ||", '0 ||']]);
  await rev('列表截成 20 行而数格仍记全部', [[MG, '.map(g => {\n    const d = D[g._id];', '.slice(0, 20).map(g => {\n    const d = D[g._id];']]);
  await rev('草稿不跟缺口走', [[MG, 'const d = D[g._id];', 'const d = null;']]);
  await rev('岗位给英文原值', [[MG, "role: RN[g.role] || String(g.role || '')", 'role: String(g.role || "")']]);
  await rev('页面缺第 4 分段', [[PG + 'index.wxml', 'data-t="gap" bindtap="pickTab">缺口', 'data-t="gap" bindtap="pickTab">空']]);
  await rev('页面缺草稿 chip', [[PG + 'index.wxml', 'data-k="draft" bindtap="pickGapK">草稿', 'data-k="draft" bindtap="pickGapK">无']]);
  console.log(bad ? ('\n❌ d3623 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d3623 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
