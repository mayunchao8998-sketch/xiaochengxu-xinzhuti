// 问560＋问561：提计划云端草稿。程序判分：服务端上限 5、满了三选、覆盖最早不删正在载入的、按人按账隔离（越权读／改／删／提交即删）、
//   提交成功才删、失败未知不删、坏内容拒收；页面：存草稿、满了三选、继续编辑先固化、删除三秒撤销、导入页并入。
// 反证：D5934_MUT=nolimit / noowner / nobook / delany / dropfail / keep / noclean / nofull3 / noundo / nosolid / noimp
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const MUT = process.env.D5934_MUT || '';
let PS = rd('cloudfunctions/api/plandrafts.js');
if (MUT === 'nolimit') PS = PS.replace('own.length >= MAX', 'false');
if (MUT === 'keep') PS = PS.replace("return !keep || String(d._id) !== String(keep);", "return true;");
if (MUT === 'noclean') PS = PS.replace("if (s.length > MAX_BYTES) return null;", "");
const pm = { exports: {} }; new Function('module', 'exports', 'require', PS)(pm, pm.exports, require);
let API = rd('cloudfunctions/api/index.js');
const a = API.indexOf('const PLANDRAFTS = require'), b = API.indexOf('async function actQUsageWeek');
let SRC = API.slice(a, b);
if (MUT === 'noowner') SRC = SRC.split('uid: ow.uid, ').join('').split(', uid: ow.uid').join('');
if (MUT === 'nobook') SRC = SRC.split(', book: ow.book').join('').split('book: ow.book, ').join('');
if (MUT === 'delany') SRC = SRC.replace("where({ _id: id, uid: ow.uid, book: ow.book }).remove()", "where({ _id: id }).remove()");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
// 内存库
const store = []; let seq = 0;
const match = (d, w) => Object.keys(w).every(k => String(d[k]) === String(w[k]));
const db = { collection: () => ({
  where: w => ({
    orderBy: () => ({ limit: () => ({ get: async () => ({ data: store.filter(d => match(d, w)).sort((x, y) => x.savedAt - y.savedAt).map(d => Object.assign({}, d)) }) }) }),
    update: async o => { let n = 0; store.forEach(d => { if (match(d, w)) { Object.assign(d, o.data); n++; } }); return { stats: { updated: n } }; },
    remove: async () => { let n = 0; for (let i = store.length - 1; i >= 0; i--) if (match(store[i], w)) { store.splice(i, 1); n++; } return { stats: { removed: n } }; }
  }),
  add: async o => { const d = Object.assign({ _id: 'p' + (++seq) }, o.data); store.push(d); return { _id: d._id }; }
}) };
const env = { db, bookMe: (me, e) => e && e.bv ? { _bookView: true, orgUnit: e.bv } : { _bookView: false }, isActive: () => true, fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, data: d }), docAbsentErr: () => false, NOPE_MSG: '没有权限', require: p => p === './plandrafts.js' ? pm.exports : require(p) };
const fns = new Function(...Object.keys(env), SRC + '\nreturn { actQPlanDrafts, actSavePlanDraft, actDelPlanDraft, dropPlanDraftAfterSubmit };')(...Object.values(env));
const A = { _id: 'uA' }, B = { _id: 'uB' };
const form = (c, t) => ({ mode: 'single', customerName: c, cars: [{ rows: [{ weight: t }] }] });
(async () => {
  for (let i = 1; i <= 5; i++) { const r = await fns.actSavePlanDraft(A, { form: form('客户' + i, i) }); if (!r.ok) ok(false, '存第 ' + i + ' 份：' + r.msg); }
  ok(store.filter(d => d.uid === 'uA').length === 5, '1 存满 5 份');
  let r = await fns.actSavePlanDraft(A, { form: form('第六份', 6) });
  ok(r.ok && r.data.full === true && r.data.count === 5 && r.data.oldest.customer === '客户1' && store.length === 5, '2 满了不落库，回 full 与最早一份');
  r = await fns.actSavePlanDraft(A, { form: form('第六份', 6), replaceOldest: true });
  ok(r.ok && !r.data.full && store.length === 5 && !store.some(d => d.form.customerName === '客户1') && r.data.drafts[0].customer === '第六份', '3 覆盖最早并保存，仍 5 份、新的排最前');
  const keepId = store.filter(d => d.form.customerName === '客户2')[0]._id;
  r = await fns.actSavePlanDraft(A, { form: form('第七份', 7), replaceOldest: true, keepId });
  ok(r.ok && store.some(d => d._id === keepId) && !store.some(d => d.form.customerName === '客户3'), '4 带 keepId 时不覆盖正在载入的那份，改覆盖下一份最早的');
  r = await fns.actSavePlanDraft(A, { form: form('客户2改', 2.5), id: keepId });
  ok(r.ok && store.length === 5 && store.filter(d => d._id === keepId)[0].form.customerName === '客户2改', '5 带 id 就地更新，不占新名额');
  r = await fns.actSavePlanDraft(A, { form: { cars: [{ rows: [{ weight: 'x'.repeat(100) }] }], customerName: 'y'.repeat(70000).split('').map(() => 'y').join('').slice(0, 10), junk: 1, ptTerms: new Array(60).fill('z'.repeat(500)) } });
  ok(!r.ok || (r.data && r.data.full), '6 超大表单拒收或不落库（满位）');
  r = await fns.actSavePlanDraft(B, { form: { customerName: 'b', cars: [], ptTerms: new Array(60).fill({ q: 'z'.repeat(500) }).map(x => ({ a: x.q, b: x.q, c: x.q, d: x.q })) } });
  ok(!r.ok && store.filter(d => d.uid === 'uB').length === 0, '7 超过 6 万字的表单拒收');
  r = await fns.actSavePlanDraft(B, { form: 'abc' }); ok(!r.ok, '8 非对象表单拒收');
  r = await fns.actSavePlanDraft(B, { form: Object.assign(form('B客户', 1), { evil: 'x', uid: 'uA' }) });
  ok(r.ok && store.filter(d => d.uid === 'uB').length === 1 && !('evil' in store.filter(d => d.uid === 'uB')[0].form), '9 未知键被丢弃');
  // 越权
  const aId = store.filter(d => d.uid === 'uA')[0]._id, bId = store.filter(d => d.uid === 'uB')[0]._id;
  let q = await fns.actQPlanDrafts(B, {});
  ok(q.ok && q.data.drafts.length === 1 && q.data.drafts[0].customer === 'B客户', '10 列表只回本人');
  r = await fns.actDelPlanDraft(B, { id: aId }); ok(!r.ok && store.some(d => d._id === aId), '11 越权删别人的草稿失败');
  const before = JSON.stringify(store.filter(d => d._id === aId));
  r = await fns.actSavePlanDraft(B, { form: form('篡改', 9), id: aId });
  ok(JSON.stringify(store.filter(d => d._id === aId)) === before, '12 越权带别人的 id 更新不改动原草稿');
  await fns.dropPlanDraftAfterSubmit(B, { draftId: aId }); ok(store.some(d => d._id === aId), '13 越权用别人的草稿 id 提交，删不掉');
  r = await fns.actSavePlanDraft(A, { form: form('另一账', 1), bv: '集采分公司' });
  ok(r.ok && store.filter(d => d.uid === 'uA' && d.book === '集采分公司').length === 1, '14 另一本账单独存，不占本账名额');
  q = await fns.actQPlanDrafts(A, {}); ok(q.data.drafts.length === 5 && q.data.drafts.every(d => d.customer !== '另一账'), '15 本账列表看不到别的账的草稿');
  q = await fns.actQPlanDrafts(A, { bv: '集采分公司' }); ok(q.data.drafts.length === 1 && q.data.drafts[0].customer === '另一账', '16 别的账视图只看到自己那本');
  r = await fns.actDelPlanDraft(A, { id: store.filter(d => d.book === '集采分公司')[0]._id }); ok(!r.ok, '17 本账视图删不了别账的草稿');
  // 提交即删
  await fns.dropPlanDraftAfterSubmit(A, { draftId: aId }); ok(!store.some(d => d._id === aId), '18 提交成功后服务端删对应草稿');
  const src = API;
  let sw = src.slice(src.indexOf("case 'submitPlan'"), src.indexOf("case 'submitPlan'") + 400);
  if (MUT === 'dropfail') sw = sw.replace('sr && sr.ok && !sr.unknown', 'sr');
  ok(/sr && sr\.ok && !sr\.unknown\) await dropPlanDraftAfterSubmit/.test(sw), '19 只在成功且非未知时删草稿，失败、未知不删');
  ok(/case 'qPlanDrafts'/.test(src) && /case 'savePlanDraft'/.test(src) && /case 'delPlanDraft'/.test(src), '20 三个动作都已接入分发');
  // 页面
  let PJ = rd('miniprogram/pages/plan/index.js'), PX = rd('miniprogram/pages/plan/index.wxml'), IJ = rd('miniprogram/pages/plandraft/index.js'), IX = rd('miniprogram/pages/plandraft/index.wxml');
  if (MUT === 'nofull3') PX = PX.split('覆盖最早一份并保存').join('');
  if (MUT === 'noundo') PJ = PJ.replace('draftUndoTap', 'x');
  if (MUT === 'nosolid') PJ = PJ.replace('this._dsSave(cur, { id: this.data.curDraftId, keepId: id }, go)', 'go()');
  if (MUT === 'noimp') IJ = IJ.replace("kind: 'import'", "kind: 'plan'");
  ok(/覆盖最早一份并保存/.test(PX) && /去删除草稿/.test(PX) && /不保存/.test(PX), '21 提计划页满了三选：覆盖最早一份并保存／去删除草稿／不保存');
  ok(/_dsSave\(cur, \{ id: this\.data\.curDraftId, keepId: id \}, go\)/.test(PJ), '22 继续编辑先固化当前有内容的编辑，再载入所选');
  ok(/draftUndoTap/.test(PJ) && /\}, 3000\)/.test(PJ), '23 删除后三秒撤销');
  ok(/存草稿/.test(PX) && /当前编辑/.test(PX) && /继续编辑/.test(PX), '24 底栏存草稿、列表当前编辑标签、继续编辑');
  ok(/kind: 'import'/.test(IJ) && /PD\.save\(L\.formOf/.test(IJ) && /存入草稿/.test(IX), '25 导入页逐份存入云端草稿（kind=import）');
  ok(/replaceOldest: true/.test(IJ) && /覆盖最早一份并保存/.test(IX) && /去删除草稿/.test(IX) && /不保存/.test(IX), '26 导入页满了同样三选');
  ok(/_ds = this\._ds\.filter\(x => x\.id !== d\.id\)/.test(IJ), '27 存成功的离开本地清单，没存的留在导入页');
  ok(/draftId: this\.data\.curDraftId/.test(PJ), '28 提交带当前草稿 id');
  const L = require(path.join(root, 'miniprogram/pages/plandraft/logic.js'));
  const d = L.fromRaw({ customer: '甲', project: 'P', address: 'A', date: '', manager: '', payRaw: '先款后货', items: [{ specRaw: '盘螺 8', tonsRaw: '20', priceRaw: '3000' }], srcRows: [2] }, 0);
  const f = L.formOf(d);
  ok(f.mode === 'single' && f.cars.length === 1 && f.cars[0].rows[0].weight === 20 && f.customerName === '甲' && pm.exports.cleanForm(f) && pm.exports.summary(f).tons === 20, '29 导入草稿转成提计划表单，摘要吨数对');
  ok(!/wx:if="\{\{[^"]*\}\}">[^<]*undefined/.test(PX), '30 页面无 undefined');
  console.log(fail ? 'FAIL ' + fail : '全部通过');
  process.exit(fail ? 1 : 0);
})();
