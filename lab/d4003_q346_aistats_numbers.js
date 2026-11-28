// -*- coding: utf-8 -*-
// 问346（问233 同类三处）：aistats 长数不截断不挤叠、KPI 千分位、审计行无占位；全 ai* 页 吨／万元／万 token 一律 3 位。含反证：撤修即红。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '../miniprogram/pages');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
function load(src) {
  let p;
  const big = { byAction: { a: { calls: 1234567, ok: 1200000 }, b: { calls: 12, ok: 12 } }, a1: { mismatch: 1000, qaFlags: 0, checked: 0 }, a2: { ai: { total: 0 }, rule: {}, shadowed: 0, flagged: 0 }, b1: { due: 0, predictions: 0 }, b2: {}, l4: {} };
  vm.runInNewContext(src, { Page: x => { p = x; }, console: { error() {} },
    wx: { showToast() {}, navigateBack() {}, getDeviceInfo: () => ({ benchmarkLevel: 10 }) },
    require: n => n.endsWith('/ai.js') ? { ask: a => Promise.resolve(a === 'aiStats' ? big : { rows: [] }) } : {} });
  p.setData = d => Object.assign(p.data, d);
  return p;
}
const check = async src => {
  const p = load(src); p.data = Object.assign({}, p.data, { admin: false });
  await p.load(); for (let i = 0; i < 12; i++) await Promise.resolve();
  assert.strictEqual(p.data.kpi[0].v, '1,234,579', 'KPI 大数要千分位');
  assert.strictEqual(p.data.kpi[2].v, '1,000');
  assert.strictEqual(p.data.rows[0].n, '1,234,567', '按功能表数字要千分位');
  assert.strictEqual(p.data.rows[1].n, '12');
};
const wxss = rd('aistats/index.wxss'), js = rd('aistats/index.js');
(async () => {
  await check(js);
  // 反证：撤千分位即红
  let red = false; try { await check(js.replace("v: sep(calls)", "v: calls")); } catch (e) { red = true; } assert(red, '撤 KPI 千分位必须红');
  // 表格列宽：不得回到定宽 176rpx／712rpx 截断
  assert(/\.tbi\.tcost\{[^}]*max-content/.test(wxss) && /\.tbi\.tfn\{[^}]*max-content/.test(wxss), '成本表／按功能表宽度随内容');
  assert(/\.tbi \.ln\{[^}]*flex:1 0 auto/.test(wxss) && !/\.tbi \.ln\{[^}]*[ ;]width:176rpx/.test(wxss), '数列不再定宽 176rpx');
  // 额度小数位一致（已用与额度同为 3 位）
  assert(/usedTok: Number\(wan\(used\.tokens\)\)\.toFixed\(3\)/.test(js) && /limTok: lim \? Number\(wan\(lim\.tokens\)\)\.toFixed\(3\)/.test(js), '已用／额度小数位一致');
  // 审计行：页面源码里没有静态「示例文字」，空数据不出行
  for (const f of ['aistats/index.wxml', 'aistats/index.js']) assert(!/示例文字/.test(rd(f)), f + ' 不得含占位文字');
  // 全 ai* 页吨／万元／万 token 不得 1 位小数
  const bad = [];
  for (const d of fs.readdirSync(root).filter(x => /^ai/.test(x) && x !== 'aiask')) for (const f of fs.readdirSync(path.join(root, d)).filter(x => x.endsWith('.js')))
    fs.readFileSync(path.join(root, d, f), 'utf8').split('\n').forEach((l, i) => {
      if (/toFixed\(1\)/.test(l) && /(吨|万元|token|tons|gross|remain|fix1)/.test(l) && !/秒|sec/.test(l)) bad.push(d + '/' + f + ':' + (i + 1));
    });
  assert.deepStrictEqual(bad, [], '吨／万元／万 token 仍是 1 位：' + bad.join(' '));
  console.log('全绿');
})().catch(e => { console.error(e); process.exit(1); });
