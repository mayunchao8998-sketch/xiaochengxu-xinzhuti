// -*- coding: utf-8 -*-
// d3243 · 2026-10-19 问088 L167／L245／L266／L267（token 成本日表、运维预演页签、分诊、采纳率）
// 撤修反证：把改动文本替换回旧写法再断言，必须红。用法：node lab/d3243_l167_l245_l266_l267_aiqc.js
const fs = require('fs'), path = require('path'), Module = require('module');
const root = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ai = f => path.join(root, 'cloudfunctions', 'ai', f);
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const patched = (file, from, to) => {
  const src = fs.readFileSync(file, 'utf8');
  if (src.indexOf(from) < 0) throw new Error('撤修锚点找不到：' + from.slice(0, 40));
  const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.replace(from, to), file); return m.exports;
};
console.log('\n【d3243】L167／L245／L266／L267');
const Q = require(ai('aiqc.js'));

// ── L167 token 成本日表 ──
const logs = [
  { day: '2026-10-19', action: 'assistant', tokens: 124800, openid: 'a' }, { day: '2026-10-19', action: 'approveRisk', tokens: 98600, openid: 'b' }, { day: '2026-10-19', action: 'docShadow', tokens: 31200, openid: 'a' },
  { day: '2026-10-18', action: 'assistant', tokens: 120000, openid: 'a' }, { day: '2026-10-18', action: 'approveRisk', tokens: 30000, openid: 'b' }, { day: '2026-10-18', action: 'docShadow', tokens: 31200, openid: 'a' },
];
const c = Q.costDaily(logs, { a: 'sales', b: 'boss' }, '2026-10-19', '2026-10-18');
ok(c.tokenWan === 25.46 && c.cost === 127.3 && c.total.cost === 127.3, 'L167 今日 token＝25.460 万、成本＝127.30 元（5 元／万）');
ok(c.vsPrev === 41 && Q.costDaily(logs, {}, '2026-10-19', '2026-10-01').vsPrev === null, 'L167 较昨日 %，昨日无数据不给');
ok(c.byAction[0].name === '问 AI' && c.byAction[0].tokenWan === 12.48 && c.byAction[0].cost === 62.4, 'L167 按功能：问 AI 12.480／62.40');
ok(c.byAction.find(x => x.name === '审批风险').abnormal === true && !c.byAction.find(x => x.name === '问 AI').abnormal, 'L167 翻倍且≥1 万 token 的功能标「异常」，其余不标');
ok(c.byRole.map(x => x.name).join() === '业务经理,领导' && Math.abs(c.byRole.reduce((s, x) => s + x.cost, 0) - 127.3) < 0.011, 'L167 按岗位拆分，合计对得上');
const idx = read('cloudfunctions/ai/index.js');
ok(/aiStats:\s+\['boss', 'admin'\]/.test(idx) && /costDaily\(logs, roleOf/.test(idx) && /cost, run:/.test(idx), 'L167 随 aiStats 回传（仅公司领导与运维进得来），不含 openid 或明文');
ok(!/openid|_openid/.test(JSON.stringify(c)), 'L167 结果里没有 openid');
const stub = { Page: () => {}, wx: { showToast() {}, navigateBack() {} }, getApp: () => ({}) };
Object.assign(global, stub);
const Sx = (() => { try { return require(path.join(root, 'miniprogram/pages/aistats/index.js')); } catch (e) { return null; } })();
const cv = Sx && Sx.costView ? Sx.costView({ day: '2026-10-19', tokenWan: 25.46, cost: 127.3, vsPrev: 36, byAction: [{ name: '问 AI', tokenWan: 12.48, cost: 62.4, abnormal: true }], byRole: [{ name: '业务经理', tokenWan: 11.2, cost: 56 }], total: { tokenWan: 25.46, cost: 127.3 } }) : null;
ok(cv && cv.cells[0].v === '25.460' && cv.cells[1].v === '127.30' && cv.cells[2].v === '+36' && cv.cells[0].l === '今日 token（万）' && cv.byAction[0].ab === true && cv.byRole[cv.byRole.length - 1].k === '合计', 'L167 页面排版：3 位／2 位小数、单位进标签、合计行');
ok(/costV\.cells/.test(read('miniprogram/pages/aistats/index.wxml')) && /\.lite \.abn/.test(read('miniprogram/pages/aistats/index.wxss')), 'L167 页面有数格与异常胶囊，.lite 降级帧在');
let r1 = false; try { const Q0 = patched(ai('aiqc.js'), 'const YUAN_PER_WAN = 5;', 'const YUAN_PER_WAN = 6;'); r1 = Q0.costDaily(logs, {}, '2026-10-19', '2026-10-18').cost !== 127.3; } catch (e) { r1 = false; }
ok(r1 === true, 'L167 撤修反证：单价改了成本就对不上');

// ── L245 预演 ──
const A = require('./d1900_common').mkAsst();
const rk = Q.rehearse('keeper', '库存还剩多少', A.toolsFor);
ok(rk.lib === '测试库' && rk.steps[0].n === '理解问题' && rk.steps[1].st === '成功' && rk.steps[rk.steps.length - 1].n === '核对数字' && rk.count === rk.steps.length, 'L245 库管问库存：理解→查库存成功→核对数字');
const rk2 = Q.rehearse('keeper', '看看结算和回款', A.toolsFor);
ok(rk2.steps.some(s => s.st === '拒绝') && rk2.steps[rk2.steps.length - 1].st === '拒绝', 'L245 库管越权查结算：该步「拒绝」且就此停步');
ok(Q.rehearse('sales', '待出库有几车', A.toolsFor).steps.every(s => s.st !== '拒绝'), 'L245 业务经理查待出库不拒绝');
ok(Q.rehearse('sales', '你好', A.toolsFor).steps.some(s => s.st === '拒绝'), 'L245 问不到对应查询时如实拒绝');
let r2 = false; try { const Q1 = patched(ai('aiqc.js'), 'if (!allowed.has(r[1]))', 'if (false)'); r2 = Q1.rehearse('keeper', '看看结算', A.toolsFor).steps.every(s => s.st !== '拒绝'); } catch (e) { r2 = false; }
ok(r2 === true, 'L245 撤修反证：不查岗位权限，越权那步就不再拒绝');
const act = require(ai('aiqc_act.js')).acts({ fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, data: d }), asst: A, aiColl: () => ({}), C: {} });
(async () => {
  const bad1 = await act.qcRehearse({}, { role: 'admin', q: '库存' });
  ok(bad1.ok === false, 'L245 预演岗位白名单：运维岗位不能被模拟');
  ok((await act.qcRehearse({}, { role: 'sales', q: 'x'.repeat(61) })).ok === false, 'L245 问法超 60 字拒');
  ok((await act.qcRehearse({}, { role: 'sales', q: '库存' })).ok === true, 'L245 正常预演返回');
  ok(/qcRehearse:\s+\['admin'\]/.test(idx) && /qcTriage:\s+\['admin'\]/.test(idx) && /qcTriageRun:\s+\['admin'\]/.test(idx) && /qcAdopt:\s+\['admin'\]/.test(idx), 'L245／L266／L267 动作只开给运维');
  ok((() => { const nq = (idx.match(/const NO_QUOTA = \[([^\]]*)\]/) || [])[1] || ''; return ['qcRehearse', 'qcTriage', 'qcTriageRun', 'qcAdopt', 'qcGap', 'adoptMark'].every(k => nq.indexOf("'" + k + "'") >= 0); })(), 'L245 质检动作不占问 AI 次数');
  ok(/"root": "pages\/aiqc"/.test(read('miniprogram/app.json')) && /wx:if="\{\{r\.qc\}\}" bindtap="goAiQc"/.test(read('miniprogram/pages/aimem/toolset.wxml')) && /qc: !!f\.isAdmin/.test(read('miniprogram/utils/mineTools.js')) && !/goAiQc/.test(read('miniprogram/pages/mine/index.wxml')), 'L245 「AI 质检」入口只运维（问117 收进「AI 与提醒设置」二级页运维组），页面已登记');
  const wx = read('miniprogram/pages/aiqc/index.wxml');
  ok(/预演/.test(wx) && /分诊/.test(wx) && /采纳/.test(wx) && /测试库/.test(wx) && /输入问法/.test(wx) && /运行/.test(wx), 'L245 三页签与预演控件文案对得上预览');
  ok(/\.lite \.g3/.test(read('miniprogram/pages/aiqc/index.wxss')) && /\.lite \.btn/.test(read('miniprogram/pages/aiqc/index.wxss')) && /\.lite \.pill/.test(read('miniprogram/pages/aiqc/index.wxss')) && !/说明|提示：/.test(wx), 'L245 有 .lite 降级帧，页面无说明性文字');

  // ── L266 分诊 ──
  ok(Q.classify({ bad: { why: ['不是我问的'] } }) === '意图分类' && Q.classify({ bad: { why: ['数不对'] } }) === '取数' && Q.classify({ bad: { why: ['太啰嗦'] } }) === '表述', 'L266 点踩理由归队列');
  ok(Q.classify({ bad: { why: ['其他'] }, steps: [] }) === '意图分类' && Q.classify({ bad: { why: [] }, steps: [{ denied: true }] }) === '取数' && Q.classify({ bad: { why: [] }, steps: [{ n: 3 }] }) === '表述', 'L266 没点理由时按调用步骤归');
  const tl = Q.triageList([{ _id: '1', q: 'a', bad: { at: 3, why: ['数不对'] }, triage: '取数' }, { _id: '2', q: 'b', bad: { at: 2, why: ['不是我问的'] } }, { _id: '3', q: 'c', bad: { at: 1, why: ['太啰嗦'] }, incog: true }, { _id: '4', q: 'd' }]);
  ok(tl.total === 2 && tl.done === 1 && tl.todo === 1 && tl.cnt['取数'] === 1 && tl.cnt['意图分类'] === 1, 'L266 无痕与未点踩的不进列表；已分诊／待分诊数对');
  ok(tl.rows[0].id === '1' && tl.rows.every(r => !('openid' in r) && !('answer' in r)), 'L266 列表只给问句与队列，不带 openid 和回答');
  let r3 = false; try { const Q2 = patched(ai('aiqc.js'), "l.incog !== true", 'true'); r3 = Q2.triageList([{ _id: '3', bad: { at: 1, why: [] }, incog: true }]).total === 1; } catch (e) { r3 = false; }
  ok(r3 === true, 'L266 撤修反证：不剔无痕记录，无痕问句就进了列表');
  const writes = [];
  const act2 = require(ai('aiqc_act.js')).acts({ fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, data: d }), asst: A, C: { logs: 'L' },
    aiColl: () => ({ where: () => ({ limit: () => ({ get: async () => ({ data: [{ _id: 'x', q: 'q', bad: { at: 1, why: ['数不对'] } }] }) }) }), doc: id => ({ update: async o => { writes.push([id, o.data]); } }) }) });
  const run = await act2.qcTriageRun({}, {});
  ok(run.ok && writes.length === 1 && writes[0][1].triage === '取数' && Object.keys(writes[0][1]).join() === 'triage', 'L266 继续分诊只写 triage 一个字段（规则归队，不调模型）');

  // ── L267 采纳率 ──
  const ad = Q.adoptStats([{ adoptKind: 'draft', adopt: 'adopt', adoptRole: 'sales' }, { adoptKind: 'draft', adopt: 'rewrite', adoptRole: 'sales' }, { adoptKind: 'draft', adopt: 'abandon', adoptRole: 'sales' }, { adoptKind: 'draft', adopt: 'give', adoptRole: 'sales' }, { adoptKind: 'price', adopt: 'adopt', adoptRole: 'sales' }, { adoptKind: 'draft', adopt: 'bogus', adoptRole: 'sales' }], 'draft');
  ok(ad.length === 1 && ad[0].role === '业务经理' && ad[0].give === 4 && ad[0].adopt === 1 && ad[0].rewrite === 1 && ad[0].abandon === 1, 'L267 草稿：给出 4、采纳／改写／放弃各 1，价格提示与非法值不混入');
  ok(Q.adoptStats([{ adoptKind: 'price', adopt: 'adopt', adoptRole: 'purchase' }], 'price')[0].role === '物采', 'L267 价格提示单独统计');
  let r4 = false; try { const Q3 = patched(ai('aiqc.js'), "l.adoptKind === kind &&", ''); r4 = Q3.adoptStats([{ adoptKind: 'price', adopt: 'adopt', adoptRole: 'sales' }], 'draft').length === 1; } catch (e) { r4 = false; }
  ok(r4 === true, 'L267 撤修反证：不分草稿／价格提示，两类就混了');
  const w2 = [];
  const act3 = require(ai('aiqc_act.js')).acts({ fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, data: d }), asst: A, C: { logs: 'L' },
    aiColl: () => ({ where: q => ({ limit: () => ({ get: async () => ({ data: q.openid === 'me' ? [{ _id: 'x' }] : [] }) }) }), doc: id => ({ update: async o => { w2.push([id, o.data]); } }) }) });
  await act3.adoptMark({ _openid: 'me', role: 'sales' }, { logId: 'x', kind: 'draft', adopt: 'adopt' });
  await act3.adoptMark({ _openid: 'other', role: 'sales' }, { logId: 'x', kind: 'draft', adopt: 'adopt' });
  await act3.adoptMark({ _openid: 'me', role: 'sales' }, { logId: 'x', kind: 'draft', adopt: 'hack' });
  ok(w2.length === 1 && w2[0][1].adoptRole === 'sales', 'L267 只改本人名下留痕；别人的、非法取值的不写');
  ok(/adoptMark:\s+INTERNAL/.test(idx) && (() => { const nq = (idx.match(/const NO_QUOTA = \[([^\]]*)\]/) || [])[1] || ''; return nq.indexOf("'adoptMark'") >= 0; })() && /exportDo:\s+INTERNAL/.test(idx), 'L267 埋点动作开给内部五岗（客户与闻喜库没有）');
  const View = (() => { try { return require(path.join(root, 'miniprogram/pages/aiqc/index.js')); } catch (e) { return {}; } })();
  const vt = View.viewTriage && View.viewTriage(tl, '');
  ok(vt && vt.chips[0].n === '全部 2' && vt.cells[0].l === '已分诊（条）' && vt.cells[1].v === '1', 'L266 页面：全部 N 筹码＋已分诊／待分诊数格');
  const vr = View.viewRehearse && View.viewRehearse(rk2);
  ok(vr && vr.cells[0].l === '步数（步）' && vr.cells[1].l === '耗时（秒）' && vr.steps.some(s => s.cls === 'am'), 'L245 页面：步数、耗时数格，拒绝步琥珀色');
  console.log(bad ? '\nd3243 ❌ 有红' : '\nd3243 ✅ 全过');
  process.exit(bad ? 1 : 0);
})();
