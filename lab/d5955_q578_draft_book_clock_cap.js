// 问578（审查 L5／L2；L1 由 d5930 管）：提计划草稿跟账、保存时间用服务端时钟、并发两存不超 5 份。
// ① 切到集采／本部账存的草稿只在那本账可见（客户端 FOLLOW 带 book，服务端按 uid＋book 隔离）；② savedAt 客户端传 1 也无效；③ 先存 4 份再并发两存，最终 ≤5 份且最老的被顶掉。
// 反证：D5955_MUT=dropbook（提交删草稿又带 book）／dropany（不带 uid）／nofollow（FOLLOW 去掉草稿三项）／nowrite（api.js 写操作不带 book）／clientat（回到认客户端时间）／notrim（不做写后复核）必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const MUT = process.env.D5955_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
// ① 客户端
let CB = rd('miniprogram/utils/curbook.js'), AP = rd('miniprogram/utils/api.js');
if (MUT === 'nofollow') CB = CB.replace(', qPlanDrafts: 1, savePlanDraft: 1, delPlanDraft: 1', '');
if (MUT === 'nowrite') AP = AP.replace('  data = CURBOOK.withBook(action, data);', '');
const cm = { exports: {} }; new Function('module', 'exports', 'require', CB)(cm, cm.exports, q => require(q === './bookunits.js' ? path.join(root, 'miniprogram/utils/bookunits.js') : q));   // 问1004-35：curbook.js 起 require('./bookunits.js')，按所在目录解析
const C = cm.exports;
C.set('集采分公司');
const w = (a) => C.withBook(a, { x: 1 });
ok(w('qPlanDrafts').book === '集采分公司' && w('savePlanDraft').book === '集采分公司' && w('delPlanDraft').book === '集采分公司', '1 切到集采：读、存、删草稿三个动作都带 book');
ok(!('book' in C.withBook('submitPlan', { x: 1 })), '2 不在清单里的写操作不带 book');
C.set('self'); ok(!('book' in w('savePlanDraft')), '3 回自营不带 book');
ok(/data = CURBOOK\.withBook\(action, data\);/.test(AP) && AP.indexOf('data = CURBOOK.withBook(action, data);') > AP.indexOf("if (read) return call_(action, CURBOOK.withBook"), '4 api.call 写操作路径也过 withBook（存、删才带得上）');
// ② ③ 服务端
const PS = rd('cloudfunctions/api/plandrafts.js'); const pm = { exports: {} }; new Function('module', 'exports', 'require', PS)(pm, pm.exports, require);
let API = rd('cloudfunctions/api/index.js');
const a = API.indexOf('const PLANDRAFTS = require'), b = API.indexOf('async function actQUsageWeek');
let SRC = API.slice(a, b);
if (MUT === 'clientat') SRC = SRC.replace('const at = new Date();', 'const at = e && Number(e.savedAt) > 0 && Number(e.savedAt) <= Date.now() ? new Date(Number(e.savedAt)) : new Date();');
if (MUT === 'dropbook') SRC = SRC.replace("where({ _id: id, uid: ow.uid }).remove(); } catch (err) { /* 草稿清理", "where({ _id: id, uid: ow.uid, book: ow.book }).remove(); } catch (err) { /* 草稿清理");
if (MUT === 'dropany') SRC = SRC.replace("where({ _id: id, uid: ow.uid }).remove(); } catch (err) { /* 草稿清理", "where({ _id: id }).remove(); } catch (err) { /* 草稿清理");
if (MUT === 'notrim') SRC = SRC.replace('g < 10 && after.length > PLANDRAFTS.MAX', 'false');
const store = []; let seq = 0;
const match = (d, w) => Object.keys(w).every(k => String(d[k]) === String(w[k]));
const db = { collection: () => ({
  where: w => ({
    orderBy: () => ({ limit: () => ({ get: async () => ({ data: store.filter(d => match(d, w)).sort((x, y) => x.savedAt - y.savedAt).map(d => Object.assign({}, d)) }) }) }),
    update: async o => { let n = 0; store.forEach(d => { if (match(d, w)) { Object.assign(d, o.data); n++; } }); return { stats: { updated: n } }; },
    remove: async () => { let n = 0; for (let i = store.length - 1; i >= 0; i--) if (match(store[i], w)) { store.splice(i, 1); n++; } return { stats: { removed: n } }; }
  }),
  add: async o => { await null; const d = Object.assign({ _id: 'p' + (++seq) }, o.data); store.push(d); return { _id: d._id }; }
}) };
const env = { db, bookMe: (me, e) => e && e.book && e.book !== 'self' ? { _bookView: true, orgUnit: e.book } : { _bookView: false }, isActive: () => true, fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, data: d }), docAbsentErr: () => false, NOPE_MSG: '没有权限', require: p => p === './plandrafts.js' ? pm.exports : require(p) };
const fns = new Function(...Object.keys(env), SRC + '\nreturn { actQPlanDrafts, actSavePlanDraft, actDelPlanDraft, dropPlanDraftAfterSubmit };')(...Object.values(env));
const A = { _id: 'uA' };
const form = (c, t) => ({ mode: 'single', customerName: c, cars: [{ rows: [{ weight: t }] }] });
(async () => {
  let r = await fns.actSavePlanDraft(A, { form: form('集采那份', 1), book: '集采分公司' });
  ok(r.ok && store.length === 1 && store[0].book === '集采分公司', '5 切到集采存的草稿落在集采账');
  let q = await fns.actQPlanDrafts(A, {}); ok(q.ok && q.data.drafts.length === 0, '6 自营账看不到集采账存的草稿');
  q = await fns.actQPlanDrafts(A, { book: '集采分公司' }); ok(q.data.drafts.length === 1 && q.data.drafts[0].customer === '集采那份', '7 集采账看得到');
  q = await fns.actQPlanDrafts(A, { book: '物资贸易总部' }); ok(q.data.drafts.length === 0, '8 本部账也看不到集采账的');
  r = await fns.actDelPlanDraft(A, { id: store[0]._id }); ok(!r.ok && store.length === 1, '9 自营视图删不了集采账的草稿');
  r = await fns.actDelPlanDraft(A, { id: store[0]._id, book: '集采分公司' }); ok(r.ok && store.length === 0, '10 集采视图删得了自己账里的');
  // 服务端时钟
  const t0 = Date.now();
  r = await fns.actSavePlanDraft(A, { form: form('带老时间', 2), savedAt: 1 });
  ok(r.ok && store[0].savedAt.getTime() >= t0, '11 客户端传 savedAt=1 无效，存的是服务端当前时间');
  store.length = 0;
  // 并发
  for (let i = 1; i <= 4; i++) await fns.actSavePlanDraft(A, { form: form('旧' + i, i) });
  const rs = await Promise.all([fns.actSavePlanDraft(A, { form: form('并发甲', 8) }), fns.actSavePlanDraft(A, { form: form('并发乙', 9) })]);
  const mine = store.filter(d => d.uid === 'uA' && d.book === 'self');
  ok(rs.every(x => x.ok) && mine.length === 5, '12 并发两存后最终恰 5 份（实 ' + mine.length + '）');
  ok(!mine.some(d => d.form.customerName === '旧1') && mine.some(d => d.form.customerName === '并发甲') && mine.some(d => d.form.customerName === '并发乙'), '13 被顶掉的是最老的旧1，刚写的两份都在');
  // 问579：切到集采存草稿 → 提交（submitPlan 不带 book）→ 草稿消失；别人的提交删不掉
  store.length = 0;
  await fns.actSavePlanDraft(A, { form: form('集采待交', 3), book: '集采分公司' });
  const jid = store[0]._id;
  await fns.dropPlanDraftAfterSubmit({ _id: 'uB' }, { draftId: jid });
  ok(store.length === 1, '15 别人（uB）带这份草稿 id 提交，删不掉');
  await fns.dropPlanDraftAfterSubmit(A, { draftId: jid });
  ok(store.length === 0, '16 集采账存的草稿，提交请求不带 book 也被删掉');
  console.log(fail ? 'd5955 红 ' + fail : 'd5955 全绿'); process.exit(fail ? 1 : 0);
})();
