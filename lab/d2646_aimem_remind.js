// d2646 · 问085-z 乙：AI 页第二批——「AI 记住的」列表与 ✕ 删除、自定时提醒偏好。独立运行：node lab/d2646_aimem_remind.js
// 行为用桩库真跑 api 云函数（权限隔离：只能删自己的）；源码断言和撤修反证并行；末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs');
process.env.FIXED_NOW = '2026-10-18T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'keeper'), U('b', 'sales'), U('w', 'wenxi'), U('g', 'guest'), U('x', 'keeper', { status: 'pending' }), U('boss', 'boss', { orgUnit: '公司领导' })];
  S.ai_memory = [
    { _id: 'm1', kind: 'mem', userId: 'u-a', tag: 'ask', text: '三级螺纹 25 库存', createdAt: new Date('2026-10-17') },
    { _id: 'm2', kind: 'mem', userId: 'u-a', tag: 'do', text: 'FAKE_华澳 提货计划', createdAt: new Date('2026-10-16') },
    { _id: 'm3', kind: 'mem', userId: 'u-b', tag: 'watch', text: 'FAKE_恒基 待开票', createdAt: new Date('2026-10-15') }];
};
const call = (api, who, action, extra) => { as(who); return api.main(Object.assign({ action }, extra || {})); };
async function suite(api, label) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  seed();
  const l = await call(api, 'o-a', 'qAiMem');
  put(l.ok && l.data.rows.length === 2 && l.data.rows.every(r => r.id !== 'm3'), label + '列表只给本人（a 两条，不含 b 的 m3）');
  put(l.ok && l.data.rows[0].id === 'm1' && l.data.rows[0].tag === 'ask' && l.data.rows[0].text === '三级螺纹 25 库存', label + '按时间倒序、带标签与原文');
  const cross = await call(api, 'o-a', 'delAiMem', { id: 'm3' });
  put(!cross.ok && S.ai_memory.some(r => r._id === 'm3'), label + '隔离：a 删 b 的 m3 被拒，m3 还在');
  const none = await call(api, 'o-a', 'delAiMem', { id: 'nope' });
  put(!none.ok && none.msg === cross.msg, label + '别人的与不存在回同一句，不泄露存在性');
  const mine = await call(api, 'o-a', 'delAiMem', { id: 'm1' });
  put(mine.ok && !S.ai_memory.some(r => r._id === 'm1') && S.ai_memory.length === 2, label + '删自己的 m1 成功，只少一条');
  put(!(await call(api, 'o-a', 'delAiMem', { id: { $ne: '' } })).ok && !(await call(api, 'o-a', 'delAiMem', {})).ok, label + '对象型 id、缺 id 一律拒');
  put(!(await call(api, 'o-w', 'qAiMem')).ok && !(await call(api, 'o-w', 'setAiRemindPref', { pref: { on: true, dailyMax: 3, quietFrom: 22, quietTo: 7 } })).ok, label + '闻喜库岗位读、写都拒');
  put(!(await call(api, 'o-g', 'qAiMem')).ok && !(await call(api, 'o-x', 'qAiMem')).ok, label + '客户岗、未启用账号都拒');
  const d = await call(api, 'o-b', 'qAiRemindPref');
  put(d.ok && d.data.pref.on === true && d.data.pref.dailyMax === 3 && d.data.pref.quietFrom === 22 && d.data.pref.quietTo === 7, label + '没设过：默认开、3 条/天、22 点到 7 点');
  const s1 = await call(api, 'o-b', 'setAiRemindPref', { pref: { on: false, dailyMax: 2, quietFrom: 21, quietTo: 8 } });
  put(s1.ok && S.ai_remind_pref.some(r => r._id === 'u-b' && r.dailyMax === 2) && (await call(api, 'o-b', 'qAiRemindPref')).data.pref.on === false, label + '收紧可存（关、2 条、21～8 点），读回一致');
  put((await call(api, 'o-a', 'qAiRemindPref')).data.pref.dailyMax === 3, label + '偏好按人分开：a 不受 b 影响');
  const bad = [{ on: true, dailyMax: 4, quietFrom: 22, quietTo: 7 }, { on: true, dailyMax: 0, quietFrom: 22, quietTo: 7 }, { on: true, dailyMax: 3, quietFrom: 23, quietTo: 7 }, { on: true, dailyMax: 3, quietFrom: 22, quietTo: 6 }, { on: true, dailyMax: 3, quietFrom: 22, quietTo: 11 }, { on: 'yes', dailyMax: 3, quietFrom: 22, quietTo: 7 }, { on: true, dailyMax: 2.5, quietFrom: 22, quietTo: 7 }];
  let allBad = true; for (const p of bad) { const r = await call(api, 'o-a', 'setAiRemindPref', { pref: p }); if (r.ok) allBad = false; }
  put(allBad && (await call(api, 'o-a', 'qAiRemindPref')).data.pref.dailyMax === 3, label + '放宽一律拒：每天 4 条、0 条、免打扰起 23 点、止 6 点、止 11 点、非布尔、小数');
  return out;
}
(async () => {
  const FILE = 'cloudfunctions/api/index.js';
  const api = load(FILE);
  (await suite(api, '')).forEach(([c, m]) => ok(c, m));
  // 源码断言
  const src = R(FILE), app = JSON.parse(R('miniprogram/app.json'));
  ok(/case 'qAiMem':[^\n]*actQAiMem\(me\)/.test(src) && /case 'delAiMem':[^\n]*actDelAiMem\(me, event\)/.test(src) && /case 'qAiRemindPref':/.test(src) && /case 'setAiRemindPref':/.test(src), '四个动作都进了分发');
  ok(/where\(\{ _id: id, kind: 'mem', userId: me\._id \}\)\.remove\(\)/.test(src), '删除一步带 userId 条件（不先读后删）');
  const sub = app.subpackages.filter(s => s.root === 'pages/aimem');
  ok(sub.length === 1 && JSON.stringify(sub[0].pages) === '["index","remind","perm","gate","pref","toolset","moretools"]', 'app.json 分包 pages/aimem 恰好 index、remind、perm、gate、pref、toolset、moretools 七页（问117 加工具二级页 toolset、moretools；问088补 L315 加偏好页 pref；问088 L189 加运维开关页；L304～L311 AI 权限页 perm 随问088 合入，集成时同步）');
  const wg = R('shared/writegate.js');
  ok(/delAiMem: 'safe', aiMemOp: 'safe', setAiRemindPref: 'safe'/.test(wg), '停写闸登记：三个写动作归 safe（问088 加 aiMemOp）（只写 ai_memory 本人数据）');
  const mj = R('miniprogram/pages/mine/index.js'), mw = R('miniprogram/pages/mine/index.wxml');
  ok(/canAiMem: \['keeper', 'purchase', 'sales', 'boss', 'admin'\]\.indexOf\(role\) >= 0/.test(mj) && /canAiMem\)|canAiMem\b/.test(mw) && /bindtap="goToolSet"/.test(mw) && /mem: !!f\.canAiMem/.test(R('miniprogram/utils/mineTools.js')) && /remind: !!f\.canAiMem/.test(R('miniprogram/utils/mineTools.js')) && /wx:if="\{\{r\.mem\}\}" bindtap="goAiMem"/.test(R('miniprogram/pages/aimem/toolset.wxml')) && /wx:if="\{\{r\.remind \|\| r\.cfg\}\}" bindtap="goAiRemind"/.test(R('miniprogram/pages/aimem/toolset.wxml')), '「我的」设置面板进「AI 与提醒设置」二级页，内含两个入口，内部五个岗位可见（问117）');
  const pj = R('miniprogram/pages/aimem/index.js'), pw = R('miniprogram/pages/aimem/index.wxml'), rj = R('miniprogram/pages/aimem/remind.js'), rw = R('miniprogram/pages/aimem/remind.wxml'), ps = R('miniprogram/pages/aimem/index.wxss'), rs = R('miniprogram/pages/aimem/remind.wxss');
  ok(/call\('qAiMem'/.test(pj) && /submitFlow\('delAiMem', \{ id: id \}\)/.test(pj) && !/[^w]call\('delAiMem'/.test(pj) && /bindtap="del"/.test(pw) && /class="xi"/.test(pw), '记住页：读 qAiMem，每行 ✕ 调 delAiMem');
  ok(/\.rx\{[^}]*width:88rpx;[^}]*height:88rpx/.test(ps), '✕ 热区 88rpx');
  ok(/call\('qAiRemindPref'/.test(rj) && /call\('setAiRemindPref'/.test(rj) && /bindtap="toggle"/.test(rw) && /bindtap="less"/.test(rw) && /bindtap="more"/.test(rw) && /bindchange="pickFrom"/.test(rw) && /bindchange="pickTo"/.test(rw), '提醒页：开关、每天最多加减、不打扰起止选择都接线');
  ok(/FROM = \[18, 19, 20, 21, 22\], TO = \[7, 8, 9, 10\]/.test(rj) && /dailyMax < 3/.test(rj), '提醒页选项范围只含收紧方向（起 18～22、止 7～10、最多 3）');
  ok(/class="gl">不打扰开始</.test(rw) && /class="gl">次日结束</.test(rw) && /class="gn">\{\{fromText\}\}/.test(rw), '不打扰时段两数走数格：标签在上、数字在下');
  ok(!/说明|提示|请先|可以在/.test(pw + rw), '页面没有说明性灰字');
  ok(/\.sw\.on\{ ?background:var\(--kbp\)/.test(rs) && !/#[0-9A-Fa-f]{6}[^;]*\}\s*\.sw\.on/.test(rs), '开关开态走青瓷 token，不用实心色');
  // 岗位点名清单与 main 外层对闻喜库／客户／未启用账号的拦截是双保险，撤掉任一道输出不变（外层先拦），故不设单独反证；上面「闻喜库岗位读写都拒」是端到端钉子
  // 撤修反证：撤掉隔离／范围收紧后，行为断言必须有红
  const REVS = [
    ['删除不带 userId 条件', "where({ _id: id, kind: 'mem', userId: me._id }).remove()", "where({ _id: id, kind: 'mem' }).remove()"],
    ['列表不限本人', "where({ kind: 'mem', userId: me._id }).orderBy", "where({ kind: 'mem' }).orderBy"],
    ['偏好放宽每天上限', 'p.dailyMax < 1 || p.dailyMax > 3', 'p.dailyMax < 1 || p.dailyMax > 9'],
    ['偏好放宽不打扰起点', 'p.quietFrom < 18 || p.quietFrom > 22', 'p.quietFrom < 0 || p.quietFrom > 23'],
    ['偏好不按人分', "await db.collection(AIPREF_COLL).doc(me._id).set", "await db.collection(AIPREF_COLL).doc('all').set"]];
  for (const [name, from, to] of REVS) {
    if (src.split(from).length < 2) { ok(false, '反证 ' + name + '：找不到要撤的原文'); continue; }
    let api2; try { api2 = load(FILE, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); continue; }
    let red = 0; try { red = (await suite(api2, '')).filter(x => !x[0]).length; } catch (e) { red = 1; }
    ok(red > 0, '反证 ' + name + '：撤掉后红 ' + red + ' 条');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
