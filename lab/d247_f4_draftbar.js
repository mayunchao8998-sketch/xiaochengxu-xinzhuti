// d247 · F4 草稿恢复条 + 3 秒撤销（演练断言-第1-2批 第 1 批 F4；设计 09-24 草稿，给代码抄进 lab/）
// 09-24 改稿：对齐 规格-F3F4 §81（审核认可、F4 落地清单第 5 条）——回到表单**照样恢复**，表单顶出灰底条「接着填 · HH:MM 存的，N 车」+「清掉」；
//   不弹 toast「已恢复上次填的内容」（这是「不静默」的意思：有条告诉你恢复了，不是先空着等人点「恢复」）；
//   点「清掉」→ 表单回空白、草稿删掉，不二次确认；3 秒内条上变「已清掉 · 撤销」，点了全回来。
//   原稿写的「有一份没提交的草稿 +「恢复」「丢掉」、点恢复前表单是空的」和规格不符，已改掉。
// 字段名 draftBar / undoBar、方法名 draftClear / undoClear 按规格写；代码定了别的名字就改这里。先红后绿
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const ME_A = { _id: 'u-gA', _openid: 'o-gA', role: 'guest', status: 'active', name: '客户甲', company: '山西测试甲钢铁有限公司', phoneVerified: true };
const ME_B = { _id: 'u-gB', _openid: 'o-gB', role: 'guest', status: 'active', name: '客户乙', company: '山西测试乙路桥有限公司', phoneVerified: true };
const CAR = { plate: '晋测A0001', driver: '测司机', rows: [{ spec: 'Φ12×12', pieces: 10 }] };
const open = me => { const pg = mkPage('pages/plan/index.js', { call: async () => ({}), me: me }); return pg; };
(async () => {
  console.log('\n【d247】F4 草稿恢复条');
  wx._store = {};
  // 身份 A 填一半，切出去存草稿
  let pg = open(ME_A); pg.onLoad({}); pg.onShow && pg.onShow(); await flush();
  pg.setData({ cars: [CAR], carCount: 1 }); pg.onHide && pg.onHide(); await flush();
  ok(Object.keys(wx._store).some(k => /^draft_plan_/.test(k)), '前提：onHide 存了草稿（按身份分键）');

  // 重开：照样恢复 + 出恢复条（不弹 toast）
  const toasts = []; wx.showToast = o => toasts.push(String((o && o.title) || ''));
  pg = open(ME_A); pg.onLoad({}); pg.onShow && pg.onShow(); await flush();
  ok(!!pg.data.draftBar, 'F4 重开出恢复条（draftBar）');
  ok(pg.data.cars && pg.data.cars[0] && pg.data.cars[0].plate === CAR.plate, 'F4 回到表单照样恢复：字段和存的一样');
  ok(!toasts.some(t => /已恢复/.test(t)), 'F4 不弹「已恢复上次填的内容」（' + (toasts.join('、') || '无') + '）');

  // 点「清掉」：表单空白、草稿删掉、不二次确认；出「已清掉 · 撤销」
  let asked = 0; const sm = wx.showModal; wx.showModal = o => { asked++; o && o.success && o.success({ confirm: true }); };
  const fn = pg.draftClear || pg.clearDraft;   // TODO 方法名
  if (fn) fn.call(pg);
  await flush();
  const empty = !(pg.data.cars && pg.data.cars[0] && pg.data.cars[0].plate);
  ok(empty && !Object.keys(wx._store).some(k => /^draft_plan_/.test(k)), 'F4 点「清掉」：表单回空白，草稿删掉');
  ok(!!fn && asked === 0, 'F4 「清掉」不二次确认（' + (fn ? '弹了 ' + asked + ' 次' : '还没有「清掉」方法') + '）');   // 防空过：方法得真存在
  wx.showModal = sm;
  ok(!!pg.data.undoBar && !pg.data.draftBar, 'F4 清掉后条上变「已清掉 · 撤销」（undoBar）');
  if (pg.undoClear) pg.undoClear();
  await flush();
  ok(empty && pg.data.cars && pg.data.cars[0] && pg.data.cars[0].plate === CAR.plate && !pg.data.undoBar, 'F4 3 秒内点「撤销」：字段全回来');
  if (fn) fn.call(pg);
  const shown = !!pg.data.undoBar;
  await new Promise(r => setTimeout(r, 3100));
  ok(shown && !pg.data.undoBar, 'F4 清掉后等 3 秒：撤销条消失');

  // 越权：换身份不出别人的草稿
  wx._store = {};
  pg = open(ME_A); pg.onLoad({}); pg.onShow && pg.onShow(); await flush();
  pg.setData({ cars: [CAR], carCount: 1 }); pg.onHide && pg.onHide(); await flush();
  pg = open(ME_B); pg.onLoad({}); pg.onShow && pg.onShow(); await flush();
  ok(!pg.data.draftBar && !(pg.data.cars && pg.data.cars[0] && pg.data.cars[0].plate === CAR.plate), 'F4 越权：同一台手机换身份 B，不出 A 的草稿');

  // 静态：条上只有状态和按钮，不写说明句（1.16）
  const fs = require('fs'), path = require('path');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.wxml'), 'utf8');
  const J = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.js'), 'utf8');
  ok(/接着填/.test(W + J) && /存的/.test(W + J) && /清掉/.test(W) && /已清掉/.test(W + J) && /撤销/.test(W) && !/已恢复上次填的内容/.test(J),
    'F4 静态：条上「接着填 · … 存的，N 车」「清掉」「已清掉 · 撤销」；不再弹「已恢复上次填的内容」');

  console.log(bad ? '\n❌ d247 有 ' + bad + ' 处不对' : '\n✅ d247 全部通过');
  process.exit(bad ? 1 : 0);
})();
