// d325 · 2026-09-26 设计草稿：审核 5y 第 59 条（Codex《全量复核与上线闸门》第 10 条）多车通知单版本一致
// 规格：docs/规格-59-多车通知单版本一致-20260926.md
// Codex 原文：「对其他车辆更新使用 .catch(() => {})，可出现文件已生成、一车记了通知单、另一车没记，后续转闻喜库状态不一致。
//   要有整张申请各车版本一致的完成校验；失败不能提示“导出成功”，重试须沿用同一版/同一文件或明确作废并换版。」
// 段落：① 护栏（正常两车、单车）② 第 2 车记通知单失败 ③ 重试沿用同版同文件 ④ 作废换版（第 2 车改单后）
//       ⑤ 转闻喜库第 2 车失败 ⑥ 并发两次导出 ⑦ 撤掉一车后换版（推论）⑧ 找同申请各车那一读失败（5bz，09-26 补）
// 故障桩都在本文件里（挂在 lab 桩的 Query 原型上，不改 lab/stubs），每段开头 reset；每个故障段先有「前提」断言证明故障真打进去。
// 车单直接按「已受理、待库管导出」造（56 另改提交，本件不依赖提交怎么写）。未实现的先红，照实报。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const AC = 'KH-RK-20260926-001', SPEC = 'Φ14×9000', PT = 2.603;
const car = (id, seq, p, x) => Object.assign({ _id: id, code: AC + '-' + seq, applyCode: AC, carSeq: seq, carTotal: 2, applyId: 'csa_d325',
  direction: 'in', status: 'keeper_export', companyKey: A, company: A, customerOpenid: 'o-g', customerName: '人g', date: '2026-09-26',
  truck: '晋测A000' + seq, driver: '司机' + seq, driverPhone: '1380000000' + seq,
  rows: [{ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)), lineId: 'L' + seq }], rev: 3, logs: [] }, x || {});

// ── 故障桩 ──
const F = {};
function resetF() { Object.assign(F, { genFail: '', genFired: 0, xferFail: '', xferFired: 0, gate: false, reads: 0, readsAtFirstWrite: -1, opened: false }); }
const P = Object.getPrototypeOf(stub.database().collection('x'));
const isGen = d => d && (d.noticeFileID !== undefined || d.noticeBatchId !== undefined || d.noticeGenerated === true);
const isXfer = d => d && d.exported === true;
function fault(name, id, d) {
  if (name !== 'customer_stock_jobs') return;
  if (F.genFail && String(id) === F.genFail && isGen(d)) { F.genFail = ''; F.genFired++; const e = new Error('database request timeout (d325 第 2 车记通知单)'); e.errCode = -501001; throw e; }
  if (F.xferFail && String(id) === F.xferFail && isXfer(d)) { F.xferFail = ''; F.xferFired++; const e = new Error('database request timeout (d325 第 2 车转闻喜库)'); e.errCode = -501001; throw e; }
}
async function gateWrite(name) {
  if (!F.gate || F.opened || name !== 'customer_stock_jobs') return;
  for (let i = 0; i < 400 && F.reads < 2; i++) await new Promise(r => setImmediate(r));
  F.opened = true; F.readsAtFirstWrite = F.reads;
}
const upd0 = P.update;
P.update = async function (o) { await gateWrite(this.name); fault(this.name, this.w && this.w._id, o && o.data); return upd0.call(this, o); };
const doc0 = P.doc;
P.doc = function (id) {
  const d = doc0.call(this, id), name = this.name;
  const get0 = d.get, u0 = d.update, s0 = d.set;
  d.get = async function () { if (F.gate && name === 'customer_stock_jobs' && !F.opened) F.reads++; return get0.call(d); };
  d.update = async function (o) { await gateWrite(name); fault(name, id, o && o.data); return u0.call(d, o); };
  d.set = async function (o) { await gateWrite(name); fault(name, id, o && o.data); return s0.call(d, o); };
  return d;
};
// 通知：记给闻喜库的条数
const sent = [];
stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get(_t2, fn) {
  return (arg) => { sent.push({ api: String(ns) + '.' + String(fn), arg: arg }); return Promise.resolve({ errCode: 0 }); };
} }); } });
// 桩的文件号按毫秒取名，同一毫秒两次上传会同名——这里给每次上传加序号，「是不是同一份文件」才比得出来
const up0 = stub.uploadFile; let upSeq = 0;
stub.uploadFile = async function (o) { const r = await up0.call(stub, o); return Object.assign({}, r, { fileID: r.fileID + '#' + (++upSeq) }); };
const wxSent = () => sent.filter(x => /subscribeMessage/.test(x.api) && x.arg && x.arg.touser === 'o-w');
const uploads = () => (S.__uploads || []).filter(u => /通知单/.test(u.path)).length;

function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('k2', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 40, weight: 104.12 }];
  S.customer_stock_jobs = extra || [car('c1', 1, 10), car('c2', 2, 10)];
  S.cust_stock_applies = [{ _id: 'csa_d325', state: 'accepted', applyCode: AC, carTotal: 2, companyKey: A, noticeDone: true }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = []; S.reqVerify = [];
  S.__uploads = []; S.__crashAfterWrite = null; S.__throwOn = null; S.__missing = [];
  sent.length = 0; resetF();
}
const J = id => S.customer_stock_jobs.find(j => j._id === id) || {};
const call = async (who, ev) => { as(who); return api.main(ev); };
const gen = async (id, who, x) => { as(who || 'o-k'); return ex.main(Object.assign({ type: 'custstocknotice', jobId: id }, x || {})); };
const xfer = async (id, who) => call(who || 'o-k', { action: 'exportCustStock', id: id });
const locate = async sc => call('o-w', { action: 'qWenxiLocate', scene: sc });
const act1 = j => (Array.isArray(j.notices) ? j.notices : []).filter(x => x && x.status === 'active' && Number(x.ver) === 1);
// 各车版本一致：都记上、同一份文件、第 1 版、当前版那一条和单头字段对得上、每车核验码扫码码各不同
function same(ids) {
  const js = ids.map(J);
  const f = js[0].noticeFileID;
  return !!f && js.every(j => j.noticeGenerated === true && j.noticeFileID === f && Number(j.noticeVer) === 1
      && act1(j).length === 1 && act1(j)[0].fileID === f && act1(j)[0].scene === j.qrScene && act1(j)[0].code === j.noticeCode && !!j.qrScene && !!j.noticeCode)
    && new Set(js.map(j => j.noticeCode)).size === js.length && new Set(js.map(j => j.qrScene)).size === js.length;
}
const showSame = ids => ids.map(id => { const j = J(id); return id + ':' + (j.noticeGenerated === true ? '记' : '未记') + '/' + String(j.noticeFileID || '无').slice(-12) + '/v' + (j.noticeVer || '-'); }).join(' ');
const say = r => r && r.ok ? 'ok' : ('拒：' + (r && r.msg));
const len = s => Array.from(String(s || '')).length;

(async () => {
  console.log('\n【d325】59 多车通知单版本一致');

  console.log('\n① 护栏：正常两车、单车');
  seed();
  let r = await gen('c1');
  ok(r.ok && same(['c1', 'c2']) && uploads() === 1, '1-1 两车一次生成：同一份文件、各车第 1 版、核验码各不同（' + say(r) + '；' + showSame(['c1', 'c2']) + '）——为什么：护栏，防下面的红是桩坏了');
  ok(r.ok && r.fileID === J('c1').noticeFileID && Number(r.rev) === Number(J('c1').rev), '1-2 回的文件就是各车记的那份，回的 rev 是本车当前版本——为什么：前端拿它打开、再转闻喜库');
  ok(!!J('c1').noticeBatchId && J('c1').noticeBatchId === J('c2').noticeBatchId, '1-3（规格字段）各车记同一个 noticeBatchId（' + (J('c1').noticeBatchId || '无') + '）——为什么：规格 §1，「这一批」要有名字才能核齐、续写、作废');
  r = await xfer('c1');
  ok(r.ok && J('c1').status === 'wenxi_pending' && J('c2').status === 'wenxi_pending' && Number(r.data && r.data.cars) === 2 && wxSent().length === 1, '1-4 转闻喜库：两车一起、回 2 车、闻喜库只收一条（' + say(r) + '）');
  const L1 = await locate(J('c1').qrScene), L2 = await locate(J('c2').qrScene);
  ok(L1.ok && L1.data.seg === 'pending' && L1.data.truck === '晋测A0001' && L2.ok && L2.data.truck === '晋测A0002', '1-5 闻喜库扫各车的码：各落到自己那一车——为什么：护栏，下面「码已失效」的断言靠它不空过');
  seed([car('s1', 1, 10, { applyCode: '', code: 'KH-RK-20260926-009', carTotal: 1, carSeq: 1 })]);
  r = await gen('s1');
  const r2 = await xfer('s1');
  ok(r.ok && same(['s1']) && r2.ok && J('s1').status === 'wenxi_pending', '1-6 单车（没有申请号）：生成、转闻喜库照旧——为什么：59 只改多车，单车不许被带坏');

  console.log('\n② 第 2 车记通知单失败');
  seed();
  F.genFail = 'c2';
  r = await gen('c1');
  ok(F.genFired === 1, '2-0（前提）第 2 车那一写确实失败了一次——防空过');
  ok(!r.ok, '2-1 ★ 回话不是成功（' + say(r) + '）——为什么：Codex「失败不能提示导出成功」；现状吞了第 2 车的错，照样回成功');
  ok(!r.ok && !r.fileID, '2-2 失败不回文件——为什么：不给他打开、打印一张各车没记齐的通知单');
  ok(!r.ok && /第 2 车/.test(r.msg || '') && /没生成完/.test(r.msg || '') && len(r.msg) <= 40, '2-3 结果句三段、点出第 2 车、≤40 字（' + (r.msg || '') + '）——为什么：库管要知道哪一车没记上、下一步是再点导出');
  ok(!same(['c1', 'c2']), '2-4（前提）库里两车确实不一致（' + showSame(['c1', 'c2']) + '）——防下面 2-5 空过');
  const rv1 = J('c1').rev;
  r = await xfer('c1');
  ok(!r.ok && J('c1').status === 'keeper_export' && J('c2').status === 'keeper_export' && wxSent().length === 0, '2-5 ★ 各车没记齐就点转闻喜库：整张一车不转、不通知（' + say(r) + '）——为什么：现状只转第 1 车、回成功，第 2 车悄悄留在库管这边');
  ok(!r.ok && /第 2 车/.test(r.msg || '') && len(r.msg) <= 40, '2-6 拒的话点出第 2 车、≤40 字（' + (r.msg || '') + '）');
  ok(J('c1').rev === rv1, '2-7 拒了不动库（rev 没变）');

  console.log('\n③ 重试：沿用同版同文件');
  seed();
  F.genFail = 'c2';
  r = await gen('c1');
  const u1 = uploads(), f1 = String(J('c1').noticeFileID || ''), code1 = J('c1').noticeCode, sc1 = J('c1').qrScene;
  ok(F.genFired === 1 && u1 === 1 && !!f1, '3-0（前提）第一次确实生成了一份文件、第 2 车那一写失败了（上传 ' + u1 + ' 份）');
  r = await gen('c1');
  ok(r.ok && same(['c1', 'c2']), '3-1 ★ 同一车再点一次：补齐成两车一致才回成功（' + say(r) + '；' + showSame(['c1', 'c2']) + '）');
  ok(uploads() === u1, '3-2 ★ 不重新生成文件（上传 ' + u1 + ' → ' + uploads() + ' 份）——为什么：Codex「重试须沿用同一版 / 同一文件」');
  ok(r.ok && r.fileID === f1 && J('c2').noticeFileID === f1, '3-3 ★ 回的、第 2 车补记的，都是第一次那份文件——为什么：同上，第一次的文件可能已被转出去');
  ok(J('c1').noticeCode === code1 && J('c1').qrScene === sc1 && Number(J('c1').noticeVer) === 1 && act1(J('c1')).length === 1 && (J('c1').notices || []).length === 1, '3-4 版本不跳：第 1 车仍是第 1 版、核验码扫码码不变、版本表只一行');
  r = await xfer('c1');
  ok(r.ok && J('c2').status === 'wenxi_pending' && Number(r.data && r.data.cars) === 2, '3-5 补齐后转闻喜库：两车一起（' + say(r) + '）');
  seed();
  F.genFail = 'c2';
  await gen('c1');
  const f1b = String(J('c1').noticeFileID || ''), u1b = uploads();
  r = await gen('c2');
  ok(F.genFired === 1 && r.ok && same(['c1', 'c2']) && uploads() === u1b && r.fileID === f1b, '3-6 ★ 换第 2 车那一行点重试：也沿用同一份文件（' + say(r) + '，上传 ' + u1b + ' → ' + uploads() + '）——为什么：库管从哪一车点进来都是同一张申请');
  seed();
  await gen('c1');
  const f3 = J('c1').noticeFileID, u3 = uploads();
  r = await gen('c1');
  ok(r.ok && r.fileID === f3 && uploads() === u3 && same(['c1', 'c2']), '3-7 ★ 已成功、内容没变再点（重新下载）：同一份文件、不另生成（上传 ' + u3 + ' → ' + uploads() + '）——为什么：同一版只有一份文件，否则库管手里两份「第 1 版」');

  console.log('\n④ 作废换版：第 2 车改单同意以后');
  // 两遍同样的准备：第一遍只看「没重生成就转」拒不拒，第二遍看换版（互不连累：第一遍现状会把车转走）
  const prep4 = async () => {
    seed();
    await gen('c1');
    const o = { f: J('c1').noticeFileID, sc1: J('c1').qrScene, sc2: J('c2').qrScene, c2: J('c2').noticeCode, u: uploads() };
    const ra = await call('o-g', { action: 'applyCustChange', id: 'c2', rows: [{ spec: SPEC, pieces: 8, weight: Number((8 * PT).toFixed(3)) }], reason: '少来两件' });
    const rb = J('c2').changePending && J('c2').changePending.needBoss ? await call('o-bt', { action: 'reviewCustChange', id: 'c2', pass: true }) : await call('o-k', { action: 'reviewCustChange', id: 'c2', pass: true });
    o.pre = ra.ok && rb.ok && J('c2').rows[0].pieces === 8 && J('c2').noticeGenerated === false && !J('c2').changePending;
    o.say = say(ra) + ' / ' + say(rb);
    return o;
  };
  let o4 = await prep4();
  ok(o4.pre, '4-0（前提）第 2 车改单已生效、通知单要重生成（' + o4.say + '）');
  r = await xfer('c1');
  ok(!r.ok && J('c1').status === 'keeper_export' && J('c2').status === 'keeper_export' && wxSent().length === 0, '4-1 ★ 没重生成就转闻喜库：整张一车不转（' + say(r) + '）——为什么：现状比的只是文件号，第 2 车按改之前的纸转给了闻喜库');
  o4 = await prep4();
  r = await gen('c1');
  ok(r.ok && same(['c1', 'c2']) && J('c1').noticeFileID !== o4.f && uploads() === o4.u + 1, '4-2 重生成：换一份新文件、两车一致（' + say(r) + '）——为什么：内容变了不能沿用旧文件，只能换版');
  ok(J('c2').noticeCode !== o4.c2 && J('c2').qrScene !== o4.sc2 && J('c1').qrScene !== o4.sc1, '4-3 ★（推论，请审核定）换版后两车核验码、扫码码都换新——为什么：旧纸上的码不能和新版一样，否则扫旧纸落到新任务');
  ok((J('c1').notices || []).filter(x => x.status !== 'draft' && x.status !== 'void').length === 1 && Number(J('c1').noticeVer) === 1, '4-4 转闻喜库前换的仍记「第 1 版」、当前有效只一条——为什么：F6 3-1 原口径「还没转闻喜库的都是第 1 版」');
  r = await xfer('c1');
  ok(r.ok && J('c1').status === 'wenxi_pending' && J('c2').status === 'wenxi_pending', '4-5 换版后转闻喜库：两车一起（' + say(r) + '）');
  const Ln = await locate(J('c2').qrScene), Lo2 = await locate(o4.sc2), Lo1 = await locate(o4.sc1);
  ok(Ln.ok && Ln.data.truck === '晋测A0002', '4-6 扫新码：落到第 2 车（护栏）');
  ok(!Lo2.ok && Lo2.msg === '码已失效' && !Lo1.ok && Lo1.msg === '码已失效', '4-7 ★ 扫作废那批的旧码：回「码已失效」（第 2 车 ' + say(Lo2) + '，第 1 车 ' + say(Lo1) + '）——为什么：F6 §3 旧纸单不能提货');

  console.log('\n⑤ 转闻喜库时第 2 车失败');
  seed();
  await gen('c1');
  const f5 = J('c1').noticeFileID, u5 = uploads();
  F.xferFail = 'c2';
  let r5;
  try { r5 = await xfer('c1'); } catch (e) { r5 = { ok: false, msg: '（抛错）' + e.message }; }
  ok(F.xferFired === 1, '5-0（前提）第 2 车转闻喜库那一写确实失败了一次');
  ok(!r5.ok, '5-1 回话不是成功（' + say(r5) + '）');
  ok(!r5.ok && /第 2 车/.test(r5.msg || '') && /没转上/.test(r5.msg || '') && len(r5.msg) <= 40, '5-2 ★ 结果句点出第 2 车没转上、≤40 字（' + (r5.msg || '') + '）——为什么：现状这一下抛错，库管看到的是笼统一句，不知道第 1 车已经过去了');
  ok(J('c2').status === 'keeper_export' && J('c2').noticeFileID === f5 && wxSent().length === 0, '5-3 第 2 车留在库管这边、通知单记录没丢；闻喜库还没收通知——为什么：整张转完才通知一次');
  const L5 = await locate(J('c2').qrScene);
  ok(!L5.ok && L5.msg !== '码已失效', '5-4 ★（推论，请审核定）闻喜库扫还没转过去的第 2 车：不说「码已失效」（' + say(L5) + '）——为什么：这张纸没作废，只是库管还没转完');
  r = await gen('c2');
  ok(r.ok && r.fileID === f5 && uploads() === u5, '5-5 ★ 库管从第 2 车那一行重点导出：沿用同一份文件（' + say(r) + '，上传 ' + u5 + ' → ' + uploads() + '）——为什么：第 1 车已按这份纸转出去了，换版就两车两版');
  r = await xfer('c2');
  ok(r.ok && J('c1').status === 'wenxi_pending' && J('c2').status === 'wenxi_pending', '5-6 再转：两车都到闻喜库（' + say(r) + '）');
  ok(wxSent().length === 1 && Number(r.data && r.data.cars) === 2, '5-7 ★（推论）闻喜库整张只收一条、回「2 车」（收 ' + wxSent().length + ' 条，回 ' + (r.data && r.data.cars) + ' 车）——为什么：续写是同一次导出的补完');

  console.log('\n⑥ 并发两次导出只一版');
  for (const [lab, a, b] of [['6-a 同一车连点两下', 'c1', 'c1'], ['6-b 两个库管一个点第 1 车一个点第 2 车', 'c1', 'c2']]) {
    seed();
    F.gate = true;
    const rs = await Promise.all([gen(a, 'o-k'), gen(b, 'o-k2')]);
    F.gate = false;
    ok(F.readsAtFirstWrite >= 2, lab + '-0（前提）两次都读过单、才有第一笔写（读 ' + F.readsAtFirstWrite + ' 次）——防串行跑空过');
    const oks = rs.filter(x => x.ok);
    const files = new Set(['c1', 'c2'].map(id => J(id).noticeFileID));
    ok(oks.length >= 1 && same(['c1', 'c2']) && files.size === 1, lab + '-1 ★ 至少一次成功，库里两车同一份文件（' + rs.map(say).join(' / ') + '；' + showSame(['c1', 'c2']) + '）——为什么：现状各传各的文件、各写各的车，两车可能各记一份');
    ok(oks.every(x => x.fileID === J('c1').noticeFileID), lab + '-2 成功的那几次回的都是库里那份文件——为什么：不能让库管打开一份没被记上的');
    ok(rs.filter(x => !x.ok).every(x => !x.fileID && /[一-龥]/.test(x.msg || '')), lab + '-3 没成的那次不回文件、回中文');
  }

  console.log('\n⑦ 撤掉一车以后（推论，请审核定）');
  const prep7 = async () => {
    seed();
    await gen('c1');
    const o = { f: J('c1').noticeFileID, sc: J('c1').qrScene };
    const rc = await call('o-g', { action: 'cancelCustStock', id: 'c2', reason: '这车不来了' });
    o.pre = rc.ok && J('c2').status === 'canceled'; o.say = say(rc);
    return o;
  };
  let o7 = await prep7();
  ok(o7.pre, '7-0（前提）客户撤了第 2 车（' + o7.say + '）');
  r = await xfer('c1');
  ok(!r.ok && J('c1').status === 'keeper_export', '7-1 ★ 纸上还印着第 2 车：不许按这张纸转第 1 车（' + say(r) + '）——为什么：闻喜库拿到的纸上有一车已撤');
  o7 = await prep7();
  r = await gen('c1');
  ok(r.ok && J('c1').noticeFileID !== o7.f && J('c1').qrScene !== o7.sc && same(['c1']), '7-2 ★ 重生成：只剩第 1 车、换新文件新码（' + say(r) + '）');
  r = await xfer('c1');
  ok(r.ok && J('c1').status === 'wenxi_pending' && Number(r.data && r.data.cars) === 1, '7-3 转闻喜库：一车（' + say(r) + '）');

  console.log('\n⑧ 找同申请各车那一读失败（审核 09-26 定 5bz：失败关闭）');
  // export custstocknotice :1895 `where({ applyCode, status:'keeper_export' })` —— 现状 .catch → {data:[]}，当成只有一车出单车的纸
  seed();
  S.__throwNth = { col: 'customer_stock_jobs', when: w => !!w.applyCode && w.status === 'keeper_export' };
  let r8;
  try { r8 = await gen('c1'); } catch (e) { r8 = { ok: false, msg: '（抛错）' + e.message }; }
  ok(S.__throwNth === null, '8-0（前提）找同申请各车那一读确实失败了一次——防空过');
  ok(!r8.ok && !r8.fileID, '8-1 ★ 不生成：回话不是成功、不回文件（' + say(r8) + '）——为什么：读不到各车就当一车，出的是一张少车的纸');
  ok(uploads() === 0, '8-2 ★ 不出单车的纸：一份都没上传（上传 ' + uploads() + ' 份）');
  ok(['c1', 'c2'].every(id => J(id).noticeGenerated !== true && !J(id).noticeFileID && !(J(id).notices || []).length && !J(id).qrScene), '8-3 ★ 各车不记文件、不记码（' + showSame(['c1', 'c2']) + '）');
  ok(!r8.ok && r8.msg === '暂时办不了，请稍后再试', '8-4 ★ 回「暂时办不了，请稍后再试」（' + (r8.msg || '') + '）——为什么：同 5w 失败关闭那一句');
  S.__throwNth = null; seed();
  r8 = await gen('c1');
  ok(r8.ok && same(['c1', 'c2']), '8-5 读恢复后（重新造两车）再点：两车一张、照常生成（' + say(r8) + '）——为什么：护栏，失败关闭不能把正常路也堵了');

  console.log('\n' + n + ' 条，' + (n - bad) + ' 过，' + bad + ' 红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
