// d212 · 2026-09-24 F11（规格-F11F12 §3，Codex 第五轮第 5 条）：提交三种结果的底层
// ① 服务端 reqResults：同键同摘要回原结果、不重建；同键不同摘要拒；别人的键拒；键格式不对拒；没带键照旧；集合没建照旧跑
//    明确拒绝记 rejected；执行出错记 error，同键再来重跑；处理中回 pending
// ② qReqResult：只回提交人本人；查不到 found:false
// ③ 前端 utils/api.js 真本：写操作自动带不可猜 reqId（wx.getRandomValues）；网络失败 / 云函数执行出错 → 结果未明（不说失败）；
//    -404011 没部署、读操作照旧；submit 结果未明时用同一个键自动查一次
// ④ 客户存货表单：同一轮复用同一个键，内容改了 / 服务端明确回了结果换新键
// ⑤ 闻喜库 D19：结果未明不弹「提交失败」→「还没确认是否提交上」，弹层不关、不移段；再点用同一个键；查到成功按成功走
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西甲钢铁有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: A, companyKey: A }), U('g2', 'guest', { company: A, companyKey: A }), U('k', 'keeper'), U('w', 'wenxi')];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const BODY = { direction: 'in', truck: '晋A12345', driver: '老王', driverPhone: '13811112222', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }] };
const K1 = 'r0123456789abcdef0123456789abcdef';
(async () => {
  console.log('\n【d212】F11 提交结果');
  console.log('\n① 服务端 reqResults');
  seed();
  as('o-g'); let r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY));
  const n1 = S.customer_stock_jobs.length, rec = S.reqResults.find(x => x._id === K1) || {};
  ok(r.ok && n1 === 1 && rec.code === 'ok' && rec.openid === 'o-g' && rec.action === 'submitCustStock' && rec.bizId && rec.digest, '首次提交：建单 1 张，reqResults 记 ok（提交人、动作、单号、摘要）');
  as('o-g'); let r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY));
  // 2026-09-24 §111 对齐（设计复查）：重交回的是原结果 + 首次拍下的 orig（F11 ⑥ 新口径），比时去掉 orig
  const noOrig = d => { const o = Object.assign({}, d || {}); delete o.orig; return JSON.stringify(o); };
  ok(r2.ok && r2.again && S.customer_stock_jobs.length === 1 && noOrig(r2.data) === JSON.stringify(r.data) && r2.data.orig && r2.data.orig.no, '★ 同键同内容再来：回原结果（again）+ 首次原始结果 orig，不建第二张');
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY, { truck: '晋B99999' }));
  ok(!r2.ok && /内容和上次不一样/.test(r2.msg) && S.customer_stock_jobs.length === 1, '★ 同键不同内容：拒（' + r2.msg + '）');
  as('o-g2'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY));
  ok(!r2.ok && /冲突/.test(r2.msg) && S.customer_stock_jobs.length === 1, '别人拿同一个键：拒，不回别人的结果（' + r2.msg + '）');
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: 'abc' }, BODY));
  ok(!r2.ok && /编号不对/.test(r2.msg), '键格式不对（太短 / 可猜）：拒');
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock' }, BODY, { truck: '晋C1' }));
  ok(r2.ok && S.customer_stock_jobs.length === 2, '没带键（老版本前端）：照旧直接跑');
  const K2 = 'r1111111111111111111111111111111a';
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K2 }, BODY, { truck: '' }));
  const rec2 = S.reqResults.find(x => x._id === K2) || {};
  ok(!r2.ok && rec2.code === 'rejected' && rec2.msg === r2.msg, '服务端明确拒绝：记 rejected + 原话（' + r2.msg + '）');
  as('o-g'); const r3 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K2 }, BODY, { truck: '' }));
  ok(!r3.ok && r3.msg === r2.msg && r3.again, '　同键再来：回原来那句拒绝');
  const K3 = 'r2222222222222222222222222222222b', BD = Object.assign({}, BODY, { truck: '晋D1' });
  S.reqResults.push({ _id: K3, openid: 'o-g', action: 'submitCustStock', digest: 'x', code: 'pending' });
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  ok(!r2.ok && r2.msg === '这次提交的内容和上次不一样，请重新提交', '　占位里的摘要对不上：先拒');
  S.reqResults = S.reqResults.filter(x => x._id !== K3);
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  const nj = S.customer_stock_jobs.length;
  const jobK3 = S.customer_stock_jobs.find(j => j.truck === '晋D1');
  // 审核① 兜底：业务写成功以后、落结果之前崩溃（占位还是 pending）→ 同键重试按 reqId 查到业务单，回成功和原单，不重复建
  // 二次返修 ③：pending 超过 60 秒才下结论；业务单上有完成标记 doneReqId → 回成功（不拿别的单号冒充）
  Object.assign(S.reqResults.find(x => x._id === K3), { code: 'pending', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 }); delete S.reqResults.find(x => x._id === K3).data;
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  ok(r2.ok && r2.again && S.customer_stock_jobs.length === nj && S.reqResults.find(x => x._id === K3).code === 'ok' && jobK3.doneReqId === K3,
    '★ 做完了、结果没落（pending 超 60 秒）：按完成标记 doneReqId 查到 → 回成功，不重复建');
  Object.assign(S.reqResults.find(x => x._id === K3), { code: 'error' });
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  ok(r2.ok && r2.again && S.customer_stock_jobs.length === nj, '★ 记了 error、业务单其实写上了：先按 reqId 查到 → 回原单，不重跑');
  ok(jobK3.reqId === K3, '　新建的业务单带 reqId（写库层统一记）');
  Object.assign(S.reqResults.find(x => x._id === K3), { code: 'pending' });
  S.customer_stock_jobs = S.customer_stock_jobs.filter(j => j.truck !== '晋D1');
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  ok(!r2.ok && r2.pending && S.customer_stock_jobs.length === nj - 1, '★ pending 且按 reqId 查不到业务单：回「结果未明」，不许直接重跑');
  S.reqResults.find(x => x._id === K3).code = 'error';
  delete S.reqResults.find(x => x._id === K3).done;   // 2026-09-24 F11 ⑦：半路出错就不会有完成点 done（它只在完成标记全写上后才落）
  S.customer_stock_jobs = S.customer_stock_jobs.filter(j => j.truck !== '晋D1');   // 当作上次半路出错、没建成
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K3 }, BD));
  ok(r2.ok && !r2.again && S.reqResults.find(x => x._id === K3).code === 'ok' && S.customer_stock_jobs.filter(j => j.truck === '晋D1').length === 1, '上一次执行出错（error）且按 reqId 查不到业务单：同键再来重跑，落 ok（' + (r2.msg || '建成') + '）');
  // 改单类（不新建）：改过的业务单记 lastReqId
  S.plans = [{ _id: 'P1', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, status: 'customer_submitted', trucks: [], rows: [], logs: [] }];
  const K6 = 'r6666666666666666666666666666666f';
  as('o-g'); r2 = await api.main({ action: 'cancelMyPlan', id: 'P1', planId: 'P1', reqId: K6 });
  ok(r2.ok && S.plans[0].lastReqId === K6, '改动业务单：记 lastReqId（' + (r2.ok ? '已撤回' : r2.msg) + '）');
  seed(); S.__missing = ['reqResults']; delete S.reqResults;
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY));
  ok(r2.ok && S.customer_stock_jobs.length === 1, 'reqResults 集合线上还没建：照旧跑（不挡业务）'); S.__missing = [];
  // 执行出错：让动作中途抛
  seed();
  const K4 = 'r3333333333333333333333333333333c';
  S.__throwOn = { counters: 'database request timeout' };
  as('o-g'); r2 = await api.main(Object.assign({ action: 'submitCustStock', reqId: K4 }, BODY));
  S.__throwOn = null;
  const rec4 = S.reqResults.find(x => x._id === K4) || {};
  ok(!r2.ok && r2.unknown === true && rec4.code === 'error', '★ 执行出错（取号读库超时，走到总 catch）：记 error，不当「服务端明确拒绝」——记 ' + rec4.code + '（' + (r2.msg || 'ok') + '）');

  console.log('\n② qReqResult');
  seed();
  as('o-g'); await api.main(Object.assign({ action: 'submitCustStock', reqId: K1 }, BODY));
  as('o-g'); let q = await api.main({ action: 'qReqResult', id: K1 });
  ok(q.ok && q.data.found && q.data.code === 'ok' && q.data.status === 'done' && q.data.bizId, '提交人本人查：found、ok、单号');
  as('o-g2'); q = await api.main({ action: 'qReqResult', id: K1 });
  ok(q.ok && q.data.found === false, '★ 同公司别人查：当查不到（只回本人）');
  as('o-g'); q = await api.main({ action: 'qReqResult', id: 'r9999999999999999999999999999999z' });
  ok(q.ok && q.data.found === false, '查不到：found:false（不是失败）');
  as('o-w'); q = await api.main({ action: 'qReqResult', id: K1 });
  ok(q.ok && q.data.found === false, '闻喜库能调（D19 要用），查不到别人的');

  console.log('\n③ 前端 api.js 真本');
  const sent = [];
  let mode = 'ok';
  const rv = [];
  global.getApp = () => ({ globalData: {} });
  global.getCurrentPages = () => [];
  const WX_SAVE = Object.assign({}, global.wx);
  global.wx = Object.assign(global.wx || {}, {
    getRandomValues: o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = (i * 37 + 11) & 255; rv.push(o.length); o.success({ randomValues: b.buffer }); },
    cloud: { callFunction: async o => {
      sent.push(o.data);
      if (o.data.action === 'qReqResult') return { result: { ok: true, data: mode === 'q-ok' ? { found: true, code: 'ok', data: { id: 'X' } } : mode === 'q-rej' ? { found: true, code: 'rejected', msg: '可用不足' } : { found: false } } };
      if (mode === 'net' || mode === 'q-ok' || mode === 'q-rej' || mode === 'q-none') throw { errMsg: 'cloud.callFunction:fail request:fail timeout' };
      if (mode === 'exec') throw { errMsg: 'cloud.callFunction:fail errCode: -504002 functions execute fail' };
      if (mode === 'nodeploy') throw { errMsg: 'cloud.callFunction:fail errCode: -404011 cloud function execution error' };
      if (mode === 'srverr') return { result: { ok: false, unknown: true, msg: '操作没完成' } };
      if (mode === 'pending') return { result: { ok: false, pending: true, msg: '上一次提交还在处理' } };
      return { result: { ok: true, data: { id: 'X' } } };
    } },
    showModal() {}, reLaunch() {}, getAccountInfoSync: () => ({ miniProgram: {} }),
  });
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const AP = require('../miniprogram/utils/api.js');
  await AP.call('submitPlan', { a: 1 });
  const id0 = sent[0].reqId;
  ok(/^r[0-9a-f]{32}$/.test(id0) && rv[0] === 16, '★ 写操作自动带 reqId：wx.getRandomValues 16 字节（' + id0 + '）');
  await AP.call('submitPlan', { a: 1 });
  ok(sent[1].reqId && sent[1].reqId !== id0 || rv.length === 2, '每次明确提交新生成（页面不传就不复用）');
  await AP.call('submitPlan', { a: 1, reqId: id0 });
  ok(sent[2].reqId === id0, '页面传回同一个键：原样用（同一轮重试）');
  await AP.call('qPlans', {}).catch(() => {});
  ok(!('reqId' in sent[3]), '读操作不带 reqId');
  let err;
  for (const [m, want] of [['net', true], ['exec', true], ['nodeploy', false], ['pending', true], ['srverr', true]]) {
    mode = m; err = null; sent.length = 0;
    await AP.call('submitPlan', { b: m }).catch(e => { err = e; });
    ok(err && !!err.unknown === want && (!want || (err.reqId === sent[0].reqId && err.message === '还没确认是否提交上')),
      m + '：' + (want ? '结果未明（不说失败），带回同一个键' : '照旧「' + (err && err.message) + '」'));
  }
  mode = 'net'; err = null;
  await AP.call('qPlans', { c: 1 }).catch(e => { err = e; });
  ok(err && !err.unknown && err.message === '网络不太好，请稍后再试', '读操作网络失败：照旧「网络不太好」');
  for (const [m, want] of [['q-ok', 'ok'], ['q-rej', 'rej'], ['q-none', 'unknown']]) {
    mode = m; sent.length = 0;
    const s = await AP.submit('submitPlan', { d: m });
    const qs = sent.filter(x => x.action === 'qReqResult');
    const got = s.unknown ? 'unknown' : s.ok ? 'ok' : 'rej';
    ok(got === want && qs.length === 1 && qs[0].id === sent[0].reqId, '★ submit 结果未明 → 用同一个键自动查一次 → ' + want + (s.msg ? '（' + s.msg + '）' : ''));
  }
  const rg = global.wx.getRandomValues; delete global.wx.getRandomValues; mode = 'ok'; sent.length = 0;
  await AP.call('submitPlan', { e: 1 });
  ok(!('reqId' in sent[0]), '基础库没有 getRandomValues：不发 reqId（审核定，不许退回 Math.random 拼）');
  global.wx.getRandomValues = rg;
  Object.keys(global.wx).forEach(k => { delete global.wx[k]; }); Object.assign(global.wx, WX_SAVE);

  console.log('\n④ 客户存货表单');
  seed();
  const calls = []; let net = true;
  const H = { call: async (a, d) => { calls.push(Object.assign({ action: a }, d)); if (a === 'submitCustStock' && net) { const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = d.reqId; throw e; }
    if (a === 'qReqResult') return { found: false }; if (a === 'submitCustStock') return { id: 'cs_1', code: 'KC-1' }; return []; },
    alert: (t, m) => calls.push({ alert: t, m: m }), newReqId: (() => { let n = 0; return async () => 'r' + String(++n).padStart(32, '0'); })() };
  global.wx.setStorageSync && global.wx.setStorageSync('user_role', 'guest');
  const cp = mkPage('pages/custstock/index.js', H);
  cp.load = () => {};
  cp.setData({ direction: 'in', truck: '晋A1', driver: '老王', driverPhone: '13811112222', rows: [{ spec: 'Φ16', pieces: '1', weight: '2' }] });
  cp.submit(); await flush(); cp.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const s1 = calls.filter(x => x.action === 'submitCustStock');
  ok(s1.length === 1 && calls.some(x => x.alert === '还没确认是否提交上') && cp.data.truck === '晋A1', '断网：「还没确认是否提交上」，填的还在');
  cp.submit(); await flush(); cp.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const s2 = calls.filter(x => x.action === 'submitCustStock');
  ok(s2.length === 2 && s2[1].reqId === s2[0].reqId, '★ 同一轮再点：同一个键（' + s2[1].reqId + '）');
  cp.setData({ truck: '晋A2' }); cp.submit(); await flush(); cp.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const s3 = calls.filter(x => x.action === 'submitCustStock');
  ok(s3[2].reqId !== s3[1].reqId, '内容改了：换新键');
  net = false; cp.submit(); await flush(); cp.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const s4 = calls.filter(x => x.action === 'submitCustStock');
  ok(s4[3].reqId === s3[2].reqId && !cp._reqId, '成功以后清掉键（下一次是新一轮）');

  console.log('\n⑤ 闻喜库 D19');
  const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
  const wc = []; let wnet = 'net';
  const HW = { call: async (a, d) => { wc.push(Object.assign({ action: a }, d)); if (a === 'uploadWenxiBill') {
      if (wnet === 'net') { const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = d.reqId; throw e; }
      if (wnet === 'rej') throw new Error('这车已经传过了');
      return { mismatch: false }; }
    if (a === 'qReqResult') return wnet === 'q-ok' ? { found: true, code: 'ok', data: { mismatch: false } } : { found: false };
    return { pending: [], done: [] }; },
    askNotice: async () => true, alert: (t, m) => wc.push({ alert: t, m: String((m && m.message) || m) }),
    newReqId: (() => { let n = 0; return async () => 'w' + String(++n).padStart(32, '0'); })() };
  const wp = mkPage('pages/wxtask/index.js', HW);
  wp.load = () => {}; wp.selectComponent = () => null;
  const CUR = () => ({ oid: 'O1', truck: '晋A1', code: 'SJTH-1', files: FILES, rows: [{ spec: 'Φ16', actText: '5' }] });
  wp.setData({ cur: CUR() });
  wp.submit(); await flush(); await flush();
  let al = wc.filter(x => x.alert).pop() || {};
  ok(al.alert === '还没确认是否提交上' && !wc.some(x => x.alert === '提交失败') && wp.data.cur && wp.data.cur.files.bill.length === 1 && !wp.data.busy,
    '★ 断网：不弹「提交失败」→「还没确认是否提交上」；弹层不关、照片还在（D18）');
  ok(wc.filter(x => x.action === 'qReqResult').length === 1 && wc.filter(x => x.action === 'qReqResult')[0].id === wc.find(x => x.action === 'uploadWenxiBill').reqId, '　用同一个键自动查了一次');
  wp.submit(); await flush(); await flush();
  const up = wc.filter(x => x.action === 'uploadWenxiBill');
  ok(up.length === 2 && up[1].reqId === up[0].reqId, '★ 再点「提交」：同一个键重交');
  wnet = 'q-ok'; wp.submit(); await flush(); await flush();
  ok(wp.data.cur === null, '★ 自动查到成功：按成功走（弹层关）');
  wnet = 'rej'; wp.setData({ cur: CUR() }); wp.submit(); await flush(); await flush();
  al = wc.filter(x => x.alert).pop() || {};
  ok(al.alert === '提交失败' && /传过了/.test(al.m) && !wp._reqId && wp.data.cur, '服务端明确拒绝：才「提交失败」+ 原话；键清掉（下一次新键）');
  const WX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.js'), 'utf8');
  const WXML = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  ok(!/submit-result/.test(WX + WXML), 'D19：闻喜库不接 submit-result 组件（布局、按钮不动）');

  console.log(bad ? ('\n❌ d212 有 ' + bad + ' 处不对') : '\n✅ d212 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
