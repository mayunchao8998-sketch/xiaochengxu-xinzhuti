// d334 · 2026-09-26 本机代码：审核 5cu 第 53b 条 + 5cz 第 53c 条——换绑后旧单仍算本人、操作人 openid 全打码、绑定新路的四个漏洞
// 53b ① 换绑（本人换手机）后，旧微信名下的单本人能看、能提修改；② 直接写 oplogs 的、审计快照里值是 openid 的键都打码；③ 解除面板不再重复那行灰字
// 53c ① 带别的账号业务记录的微信不能要码、不能被绑；② 退役 / 作废过的微信算占用；③ me 不下发 retired / revoked / oldOpenid；
//     ④ 运维不能解除、换绑自己；换绑必带原因，纠正错绑的旧微信进 revokedOpenids、不算身份
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const oid = t => ('o' + t + 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX').slice(0, 28);
const ADM = oid('admin'), ADM2 = oid('admin2'), OLD = oid('salesold'), NEW = oid('salesnew'), NEW2 = oid('salesnew2'), ROLD = oid('removedold'), X = oid('stranger');
const call = async (o, ev) => { as(o); return api.main(ev); };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'adm', _openid: ADM, name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'adm2', _openid: ADM2, name: '运维乙', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 's1', _openid: OLD, uid: OLD, name: '钱经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'r1', _openid: ROLD, name: '老韩', role: 'sales', status: 'removed', phoneVerified: true, orgUnit: '闻喜分公司' },
    { _id: 'k1', _openid: '', name: '韩会计', role: 'keeper', status: 'active' },
    { _id: 'b1', _openid: oid('boss'), name: '领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  S.orders = [{ _id: 'T1', code: 'CK001', mode: 'out', salesOpenid: OLD, salesManager: '钱经理', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-20', items: [{ spec: 'Φ16×9000', weight: 10 }], logs: [] },
    { _id: 'R1', code: 'CK009', mode: 'out', _openid: ROLD, salesOpenid: ROLD, orgUnit: '闻喜分公司', voided: false, date: '2026-09-01', items: [], logs: [] }];
  ['plans', 'requests', 'counters', 'oplogs', 'reqResults', 'customer_stock_jobs', 'customer_stock_ledger', 'switches'].forEach(c => { S[c] = []; });
}
async function ticket(o) { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; }
(async () => {
  console.log('\n【d334】53b / 53c');
  seed();
  // 53b ①：本人换手机
  let tk = await ticket(NEW);
  let r = await call(ADM, { action: 'adminBindUser', id: 's1', code: tk, basis: '当面核对', rebind: true });
  ok(!r.ok && r.msg === '请选换绑原因' && S.users.find(u => u._id === 's1')._openid === OLD, '★ 53c-4a 换绑不带原因：「请选换绑原因」，不动');
  r = await call(ADM, { action: 'adminBindUser', id: 's1', code: tk, basis: '当面核对', rebind: true, rebindKind: 'self' });
  const s1 = S.users.find(u => u._id === 's1');
  ok(r.ok && s1._openid === NEW && (s1.retiredOpenids || []).indexOf(OLD) >= 0, '（前提）本人换手机：换到新微信，旧微信进 retiredOpenids');
  const q = await call(NEW, { action: 'qOrders' });
  const od = await call(NEW, { action: 'qOrderDoc', id: 'T1' });
  const nReq = S.requests.length;
  const ar = await call(NEW, { action: 'applyRequest', orderId: 'T1', type: 'edit', reason: '改备注', changes: { fields: { remark: '改一下' } } });
  // 2026-09-26 5dq 53d：加严——提修改真办成、申请多一条、详情动作里有「申请修改」
  ok(q.ok && JSON.stringify(q.data).indexOf('CK001') >= 0 && ar.ok && S.requests.length === nReq + 1 && od.ok && (od.data.order.acts || []).indexOf('applyRequest') >= 0,
    '★ 53b-1 换绑后本人旧微信名下的单：能看、详情给「申请修改」、提修改办成、申请多一条（' + (ar.msg || 'ok') + '）');
  // 53c ③
  const me = await call(NEW, { action: 'me' });
  const mj = JSON.stringify(me.data || {});
  ok(me.ok && mj.indexOf(OLD) < 0 && !/retiredOpenids|revokedOpenids|oldOpenid/.test(mj), '★ 53c-3 本人 me 不下发 retiredOpenids / revokedOpenids / oldOpenid');
  // 53c ②：退役的旧微信不能再要码、不能再绑给别人
  // 2026-09-26 5dq ⑤ 53d：换下的能要码，但只能绑回原账号（规格-53 最新版，原「要码即拒」作废）
  const t2 = await call(OLD, { action: 'bindTicket' });
  S.users.push({ _id: 'm9', _openid: '', name: '空账号', role: 'sales', status: 'active', orgUnit: '公司领导' });
  const b2 = t2.ok ? await call(ADM, { action: 'adminBindUser', id: 'm9', code: t2.data.code, basis: '当面核对' }) : { ok: true };
  ok(t2.ok && !b2.ok && b2.msg === '这个微信已换下，只能绑回原账号' && !S.users.find(u => u._id === 'm9')._openid, '★ 53c-2 换绑退下来的旧微信：能要码，绑到别的账号被拒（' + b2.msg + '）');
  // 53c ①：带别的账号业务记录的微信
  const t3 = await call(ROLD, { action: 'bindTicket' });
  ok(!t3.ok && /业务记录/.test(t3.msg || ''), '★ 53c-1 已移除账号名下有业务单的微信：要码被拒（' + t3.msg + '）');
  // 53c ④：运维不能解除、换绑自己
  const u1 = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'adm', basis: '试' });
  const tkx = await ticket(X);
  const u2 = await call(ADM, { action: 'adminBindUser', id: 'adm', code: tkx, basis: '当面核对', rebind: true, rebindKind: 'self' });
  ok(!u1.ok && !u2.ok && u1.msg === '不能改自己的绑定，找另一位运维' && u2.msg === u1.msg && S.users.find(u => u._id === 'adm')._openid === ADM, '★ 53c-4b 运维解除 / 换绑自己：拒「不能改自己的绑定，找另一位运维」');
  // 53c ④：纠正错绑——旧微信进 revokedOpenids，不算身份、永久占用
  r = await call(ADM2, { action: 'adminBindUser', id: 's1', code: tkx, basis: '电话核对', rebind: true, rebindKind: 'wrong' });
  const s1b = S.users.find(u => u._id === 's1');
  const meNew = await call(NEW, { action: 'me' });
  const t4 = await call(NEW, { action: 'bindTicket' });
  const lg = (S.oplogs || []).filter(l => l.kind === 'identityBind').map(l => l.path);
  ok(r.ok && s1b._openid === X && (s1b.revokedOpenids || []).some(x => x && x.oid === NEW && x.from === 'wrong') && (s1b.retiredOpenids || []).indexOf(NEW) < 0 && !(meNew.data && meNew.data.user) && !t4.ok && lg.indexOf('admin_rebind_self') >= 0 && lg.indexOf('admin_rebind_wrong') >= 0,
    '★ 53c-4c 纠正错绑：旧微信以 { oid, from:\'wrong\' } 进 revokedOpenids（不进 retired）、立刻没身份、再要码被拒；审计 path 分 self / wrong（' + lg.join(',') + '）');
  // 53b ②：跨动作——操作人 openid 在 oplogs 里一处全文都没有；审计快照里值是 openid 的键打码
  await call(ADM, { action: 'removeUser', id: 'k1' });
  await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 's1', basis: '测试' });
  const ol = JSON.stringify(S.oplogs || []);
  ok(ol.indexOf(ADM) < 0 && ol.indexOf(ADM2) < 0 && ol.indexOf(X) < 0 && ol.indexOf(NEW) < 0, '★ 53b-2 绑定、换绑、解除、删人一路下来：oplogs 里查不到任何操作人 / 当事人 openid 全文');
  // 页面：解除面板不再重复那行灰字；换绑原因单选不预选、没选置灰；运维自己那行不出「微信」；两种原因两种后果句
  const W = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/approve/index.wxml'), 'utf8');
  ok(!/\{\{wxWarn\}\}/.test(W) && /wxPickKind/.test(W) && /wxMode === 'rebind' && !wxKind/.test(W) && /admin && item\.role !== 'admin'/.test(W), '53b-3 / 53c-4d 解除面板没有重复灰字；换绑原因单选、没选置灰；运维行不出「微信」');
  global.wx.setStorageSync('user_role', 'admin'); global.wx.setStorageSync('view_role', 'admin');
  const modals = [];
  const pa = mkPage('pages/approve/index.js', { call: async () => ({}), alert() {}, modal: o => modals.push(o) });
  pa.setData({ admin: true, wxOpen: true, wxUser: { _id: 's1', name: '钱经理', roleName: '业务经理' }, wxMode: 'rebind', wxCode: '123456', wxBasis: '当面核对', wxKind: '' });
  pa.wxSubmit();
  const none = modals.length;
  pa.setData({ wxKind: 'self' }); pa.wxSubmit();
  pa.setData({ wxKind: 'wrong' }); pa.wxSubmit();
  ok(none === 0 && modals[0] && modals[0].content === '钱经理原来的微信立刻登不上，换成这台；旧微信提过的单仍算钱经理的。' && modals[1] && modals[1].title === '纠正错绑' && modals[1].content === '原来那台微信永久失效，它提过的单不算钱经理的。', '53c-4e 没选原因不提交；两种原因两种后果句（规格原文）');

  // ── 2026-09-26 审核 5dp / 5dq 53d ──
  const PH = {}, o0 = stub.openapi;
  stub.openapi = new Proxy({}, { get(_t, ns) { if (ns === 'phonenumber') return { getPhoneNumber: async a => { if (!PH[a.code]) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: PH[a.code] } }; } }; return o0[ns]; } });
  const reg = async (o, unit, ph) => { PH['c' + ph] = ph; const sp = await call(o, { action: 'bindPhone', code: 'c' + ph }); return call(o, { action: 'register', name: '新来的', role: 'sales', orgUnit: unit, phone: ph, phoneSig: sp.data && sp.data.phoneSig, _fv: 2 }); };
  const Q = oid('unbindq'), LEG = oid('legacy'), Y = oid('ylate'), Z = oid('fresh');
  seed();
  S.users.push({ _id: 's2', _openid: Q, name: '周业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '闻喜分公司' },
    { _id: 's3', _openid: oid('s3now'), name: '吴业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '闻喜分公司', revokedOpenids: [LEG] },
    { _id: 'm1', _openid: '', name: '空账号', role: 'sales', status: 'active', orgUnit: '公司领导' });
  await call(ADM, { action: 'adminBindUser', id: 's1', code: await ticket(NEW), basis: '当面核对', rebind: true, rebindKind: 'self' });
  S.orders.push({ _id: 'TW', code: 'CK0W1', mode: 'out', salesOpenid: NEW, orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-21', items: [], logs: [] });   // 误绑期间提的单
  await call(ADM, { action: 'adminBindUser', id: 's1', code: await ticket(X), basis: '电话核对', rebind: true, rebindKind: 'wrong' });
  const un = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 's2', basis: '换人' });
  ok(un.ok && (S.users.find(u => u._id === 's2').revokedOpenids || []).some(x => x.oid === Q && x.from === 'unbind'), '（前提）解除：旧微信以 { oid, from:\'unbind\' } 记下');
  // ① 注册：换下的、纠正作废的、解除的、老格式纯字符串的，同单位、别单位都拒
  const nU = S.users.length, regs = [];
  for (const [o, unit, ph] of [[OLD, '公司领导', '13900000901'], [OLD, '贸易分公司', '13900000902'], [NEW, '公司领导', '13900000903'], [NEW, '贸易分公司', '13900000904'], [Q, '贸易分公司', '13900000905'], [LEG, '公司领导', '13900000906']]) regs.push((await reg(o, unit, ph)).msg);
  ok(regs.every(m => m === '这个微信不能注册，请找运维') && S.users.length === nU, '★ 53d-1 退役、纠正作废（误绑期间提过单）、解除、老格式作废的微信注册：同单位、别单位都拒（' + regs.join('｜') + '）');
  const rz = await reg(Z, '公司领导', '13900000907');
  ok(rz.ok, '53d-1b 对照：从没绑过的新微信照常注册（' + (rz.msg || 'ok') + '）');
  // ② 要码按原因回话
  const tw = await call(NEW, { action: 'bindTicket' }), tl = await call(LEG, { action: 'bindTicket' }), tq = await call(Q, { action: 'bindTicket' }), tx = await call(X, { action: 'bindTicket' });
  ok(tw.msg === '这个微信不能再绑定，请找运维' && tl.msg === tw.msg && tq.ok && tx.msg === '这个微信已有账号', '★ 53d-2 要码按原因：纠正作废 / 老格式「不能再绑定，请找运维」、解除的给码、在用的「已有账号」');
  // ③ 解除的只能绑回原账号；绑回记 rebindBack
  const bq1 = await call(ADM, { action: 'adminBindUser', id: 'm1', code: tq.data.code, basis: '当面核对' });
  const bq2 = await call(ADM, { action: 'adminBindUser', id: 's2', code: tq.data.code, basis: '当面核对' });
  const s2 = S.users.find(u => u._id === 's2'), la = S.oplogs.filter(l => l.kind === 'identityBind').pop() || {};
  ok(bq1.msg === '这个微信已被解除，只能绑回原账号' && bq2.ok && s2._openid === Q && !(s2.revokedOpenids || []).some(x => x.oid === Q) && la.path === 'admin' && la.rebindBack === true,
    '★ 53d-3 解除的微信：绑到别的账号拒，绑回原账号办成、从作废里移出、审计 rebindBack（' + bq1.msg + '）');
  // ④ 纠正作废的原账号也不许绑回（绕过要码，直接在绑定这一层拦）
  S.counters.push({ _id: 'bindt_777777', kind: 'bindTicket', openid: NEW, code: '777777', t: Date.now() });
  const bw = await call(ADM2, { action: 'adminBindUser', id: 's1', code: '777777', basis: '当面核对', rebind: true, rebindKind: 'self' });
  ok(bw.msg === '这个微信不能再绑定，请找运维' && S.users.find(u => u._id === 's1')._openid === X, '★ 53d-4 纠正作废的微信：绑定这一层也拒，原账号也绑不回（' + bw.msg + '）');
  // ⑤ 要码之后才挂上业务单：绑定这一层重查业务记录
  const ty = await ticket(Y);
  S.orders.push({ _id: 'TY', code: 'CK0Y1', mode: 'out', salesOpenid: Y, orgUnit: '闻喜分公司', voided: false, date: '2026-09-22', items: [], logs: [] });
  const by = await call(ADM, { action: 'adminBindUser', id: 'm1', code: ty, basis: '当面核对' });
  ok(!by.ok && /业务记录/.test(by.msg || '') && !S.users.find(u => u._id === 'm1')._openid, '★ 53d-5 要码后才挂上业务单：绑定时重查、拒（' + by.msg + '）');
  // ⑥ rebindKind 不是字符串的一律当没选
  const bk = await call(ADM, { action: 'adminBindUser', id: 's3', code: await ticket(oid('arr')), basis: '当面核对', rebind: true, rebindKind: ['self'] });
  ok(bk.msg === '请选换绑原因', '★ 53d-6 rebindKind 传数组：「请选换绑原因」');
  // ⑦ mine 和服务端动作一致：退役微信的单算本人，解除 / 纠正作废的不算
  seed();
  await call(ADM, { action: 'adminBindUser', id: 's1', code: await ticket(NEW), basis: '当面核对', rebind: true, rebindKind: 'self' });
  S.users.find(u => u._id === 's1').revokedOpenids = [{ oid: Q, from: 'unbind', at: new Date() }, LEG];
  S.orders.push({ _id: 'TQ', code: 'CK0Q1', mode: 'out', salesOpenid: Q, salesManager: '钱经理', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-21', items: [], logs: [] },
    { _id: 'TL', code: 'CK0L1', mode: 'out', salesOpenid: LEG, salesManager: '钱经理', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-21', items: [], logs: [] });
  const dOld = await call(NEW, { action: 'qOrderDoc', id: 'T1' }), dQ = await call(NEW, { action: 'qOrderDoc', id: 'TQ' }), dL = await call(NEW, { action: 'qOrderDoc', id: 'TL' });
  const has = d => d.ok && (d.data.order.acts || []).indexOf('applyRequest') >= 0;
  const cons = d => !d.ok || (d.data.order.mine === true) === has(d);
  const lq = await call(NEW, { action: 'qOrders' });
  const rowsOf = id => ((lq.data && (lq.data.list || lq.data.orders || lq.data)) || []).filter ? ((lq.data.list || lq.data.orders || lq.data) || []).filter(o => o._id === id) : [];
  const lOk = rowsOf('T1').every(o => o.mine === true) && rowsOf('T1').length > 0 && rowsOf('TQ').concat(rowsOf('TL')).every(o => o.mine === false);
  ok(lOk, '★ 53d-7a 列表 mine：退役微信的单 true，解除 / 老格式作废的（看得到时）false（T1 ' + rowsOf('T1').length + ' 行、TQ/TL ' + rowsOf('TQ').concat(rowsOf('TL')).length + ' 行）');
  ok(dOld.ok && dOld.data.order.mine === true && has(dOld) && (!dQ.ok || dQ.data.order.mine === false) && (!dL.ok || dL.data.order.mine === false) && [dOld, dQ, dL].every(cons),
    '★ 53d-7 详情 mine 跟服务端动作一致：退役微信的单 mine=true 有「申请修改」，解除 / 老格式作废的不算本人（' + [dOld, dQ, dL].map(d => d.ok ? String(d.data.order.mine) : d.msg).join('/') + '）');
  // 2026-09-26 审核 5dy 53e V1：53d-7b 改成真算——前端 permtable 拿服务端下发的 me、单据算按钮，要和服务端 acts 一样（退役、老库搬来的都有「开销售结算单」「申请修改」）
  { const PT = require('../miniprogram/utils/permtable.js');
    const MIG = oid('migold');
    seed();
    await call(ADM, { action: 'adminBindUser', id: 's1', code: await ticket(NEW), basis: '当面核对', rebind: true, rebindKind: 'self' });
    Object.assign(S.users.find(u => u._id === 's1'), { oldOpenid: MIG, revokedOpenids: [{ oid: Q, from: 'unbind', at: new Date() }] });
    const base = { mode: 'out', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-20', exported: true, wbConfirmed: true, items: [{ spec: 'Φ16×9000', weight: 10, price: 3000 }], logs: [] };
    S.orders = [Object.assign({ _id: 'R1', code: 'CK0R1', salesOpenid: OLD, salesManager: '钱经理' }, base), Object.assign({ _id: 'M1', code: 'CK0M1', salesOpenid: MIG, salesManager: '钱经理' }, base),
      Object.assign({ _id: 'V1', code: 'CK0V1', salesOpenid: Q, salesManager: '别人' }, base)];
    const me2 = (await call(NEW, { action: 'me' })).data.user;
    const row = [];
    for (const id of ['R1', 'M1', 'V1']) {
      const d = await call(NEW, { action: 'qOrderDoc', id }); const doc = d.ok ? d.data.order : null;
      const sv = doc ? (doc.acts || []).map(a => a.action || a).filter(a => a === 'issueSaleBill' || a === 'applyRequest').sort() : [];
      const cl = doc ? PT.actionsFor(me2, 'order', doc).map(a => a.action).filter(a => a === 'issueSaleBill' || a === 'applyRequest').sort() : [];
      row.push({ id, sv: sv.join('+'), cl: cl.join('+') });
    }
    const R = k => row.find(x => x.id === k);
    ok(R('R1').sv === 'applyRequest+issueSaleBill' && R('R1').cl === R('R1').sv && R('M1').sv === R('R1').sv && R('M1').cl === R('M1').sv && !R('V1').sv && !R('V1').cl,
      '★ 53d-7b 前端 permtable 真算：退役、老库搬来的单和服务端一样有「开销售结算单」「申请修改」，解除作废的没有（' + row.map(x => x.id + ' 服务端[' + x.sv + '] 前端[' + x.cl + ']').join('；') + '）');
    const PI = require('../miniprogram/utils/pii.js');
    const dR = await call(NEW, { action: 'qOrderDoc', id: 'R1' });
    ok(PI.canFullPii(me2, dR.data.order, 'order') === true, '53d-7c 前端 canFullPii 同样先认 mine（退役微信的单看全号）'); }

  // ⑧ oplogs 全表扫：一串动作下来，openid 全文一处都不许有。mk 造 openid：28 位真形状测第一道（按形状），短串测第二道（涉及集合 + 键名）
  async function scanRun(mk, withCover) {
    const A1 = mk('adm'), A2 = mk('adm2'), BS = mk('boss'), SA = mk('sal'), KP = mk('kp'), KP2 = mk('kp2'), GA = mk('ga'), GS = mk('gs');
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [{ _id: 'adm', _openid: A1, name: '运维甲', role: 'admin', status: 'active', phoneVerified: true }, { _id: 'adm2', _openid: A2, name: '运维乙', role: 'admin', status: 'active', phoneVerified: true },
      { _id: 'bs', _openid: BS, name: '领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
      { _id: 'sa', _openid: SA, name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
      { _id: 'kp', _openid: KP, name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true }, { _id: 'kp2', _openid: KP2, name: '库管乙', role: 'keeper', status: 'active', phoneVerified: true },
      { _id: 'ga', _openid: GA, name: '客户甲', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'owner', status: 'active', phoneVerified: true },
      { _id: 'gs', _openid: GS, name: '员工甲', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'staff', status: 'pending', joinReviewBy: GA }];
    ['orders', 'requests', 'counters', 'oplogs', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'customer_stock_ledger', 'switches', 'prices'].forEach(c => { S[c] = []; });
    S.plans = [{ _id: 'p1', schemeCode: 'JH0S01', status: 'pending', orgUnit: '公司领导', customerName: '丁钢铁有限公司', _openid: SA, salesOpenid: SA, byRole: 'sales', companyKey: '#internal',
      stUser: BS, stUserName: '领导甲', planDate: '2026-09-26', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 3, weight: 7.809, price: 4100 }], totalWeight: 7.809, createTime: new Date() }];
    const rs = [];
    const go = async (o, ev) => { const r = await call(o, ev); rs.push(ev.action + ':' + (r.ok ? 'ok' : r.msg)); return r; };
    await go(A1, { action: 'reviewPlan', id: 'p1', pass: false, note: '规格不对', reason: '规格不对' });
    if (withCover) { await go(A1, { action: 'setAway', id: 'kp', cover: 'kp2', from: '2026-09-26', to: '2026-09-30' }); await go(A1, { action: 'endAway', id: 'kp' }); }
    await go(A1, { action: 'reviewUser', id: 'gs', pass: true });
    await go(A1, { action: 'removeUser', id: 'gs' });
    // 强停原因里嵌一段 openid：28 位那轮嵌的是这次没涉及的客户（只有按形状那道拦得住），短串那轮嵌的是操作人自己（只有涉及集合那道拦得住）
    await go(A1, { action: 'forceRetire', id: 'kp2', reason: '离职交接' + (withCover ? GA : A1) });
    const RID = 'ridscan' + (withCover ? 'long' : 'short') + '0000000000';
    S.reqResults.push({ _id: RID, openid: SA, code: 'pending', action: 'addOrder', digest: 'd0', at: new Date(Date.now() - 600000), atMs: Date.now() - 600000 });
    await go(SA, { action: 'addOrder', reqId: RID, mode: 'out', items: [] });
    await go(SA, { action: 'reqVerifyOpen', id: RID });
    const cs = (S.reqVerify || [])[0];
    if (cs) await go(A1, { action: 'reqVerifyDecide', caseId: cs._id, verdict: 'void', why: '核过没办成' });
    await go(A2, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'sa', basis: '换人' });
    const all = [A1, A2, BS, SA, KP, KP2, GA, GS], js = JSON.stringify(S.oplogs);
    return { hits: all.filter(v => js.indexOf(v) >= 0), n: S.oplogs.length, rs: rs };
  }
  const R28 = await scanRun(t => ('o' + t + 'ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ').slice(0, 28), true);
  ok(!R28.hits.length && R28.n >= 6, '★ 53d-8a 28 位真形状：审批退回、设 / 结束休假、审批员工、删人、强停、核实、解除一路下来，oplogs ' + R28.n + ' 条里查不到 openid 全文（漏 ' + R28.hits.length + '）｜' + R28.rs.join(' '));
  const RS = await scanRun(t => 'w-' + t, false);
  ok(!RS.hits.length && RS.n >= 6, '★ 53d-8b 短串（不像 openid）：靠涉及集合 + 键名那一道，oplogs ' + RS.n + ' 条里同样查不到（漏 ' + RS.hits.join(',') + '）｜' + RS.rs.join(' '));

  // ── 2026-09-26 Codex 第九轮 X13（并入 53d）──
  const db = require('wx-server-sdk').database();
  const QP = Object.getPrototypeOf(db.collection('users').where({})), CP = Object.getPrototypeOf(db.collection('x'));
  const cnt0 = QP.count, get0 = QP.get, upd0 = QP.update, add1 = CP.add;
  let cntBad = null, nkBad = false;
  QP.count = async function () { if (cntBad && this.name === cntBad[0] && Object.keys(this.w || {}).indexOf(cntBad[1]) >= 0) { const e = new Error('database request timeout (d334)'); e.errCode = -501001; throw e; } return cnt0.call(this); };
  QP.get = async function () { if (nkBad && this.name === 'users' && /"companyKey":\{"v":false\}/.test(JSON.stringify(this.w || {}))) { nkBad = false; const e = new Error('database request timeout (d334)'); e.errCode = -501001; throw e; } return get0.call(this); };
  const SITES = [['plans', '_openid'], ['customer_stock_jobs', 'customerOpenid'], ['customer_stock_ledger', 'customerOpenid'], ['orders', '_openid'], ['orders', 'salesOpenid'], ['plans', 'salesOpenid'], ['requests', '_openid']];
  // 先验手机号（它自己会写一笔），拍快照，再注册——快照比的是注册这一步动没动账号
  let b0 = '';
  const regX = async (o, x, ph, pre) => { PH['c' + ph] = ph; const sp = await call(o, { action: 'bindPhone', code: 'c' + ph }); b0 = snap(); if (pre) pre(); return call(o, Object.assign({ action: 'register', name: '新来的', phone: ph, phoneSig: sp.data && sp.data.phoneSig, _fv: 2 }, x)); };
  const RJ = oid('rejected');
  const seedX = ex => { seed(); if (ex) S.users.push(Object.assign({ _id: 'rj', _openid: RJ, name: '被驳回的', status: 'rejected', phoneVerified: true }, ex)); };
  const snap = () => JSON.stringify(S.users);
  // ①a 七处计数 × 三条注册路（新微信、被驳回的客户换公司重申、被驳回的内部岗换单位重申）各坏一次
  const REGS = [['新微信注册', null, oid('brandnew'), { role: 'sales', orgUnit: '公司领导' }],
    ['客户换公司重申', { role: 'guest', company: '丁钢铁有限公司', companyKey: '丁钢铁有限公司', companyRole: 'owner' }, RJ, { role: 'guest', company: '丙钢铁有限公司' }],
    ['内部换单位重申', { role: 'sales', orgUnit: '公司领导' }, RJ, { role: 'sales', orgUnit: '贸易分公司' }]];
  const badReg = [];
  for (const [nm, ex, who, x] of REGS) for (const st of SITES) {
    seedX(ex);
    const r = await regX(who, x, '13900000911', () => { cntBad = st; }); cntBad = null;
    if (!(r.msg === '暂时办不了，请稍后再试' && snap() === b0)) badReg.push(nm + '@' + st.join('.') + '→' + (r.ok ? 'ok' : r.msg));
  }
  ok(!badReg.length, '★ X13-1a 业务记录七处计数任一处读失败：三条注册路都暂停（「暂时办不了」），账号、公司、审批状态一字不变' + (badReg.length ? '｜' + badReg.slice(0, 3).join('｜') : ''));
  // ①b guestsNoKey 读失败：新客户、同公司重申、换公司重申、内部岗改客户重申，各坏一次
  const NK = [['新客户', null, oid('brandnew2')], ['同公司重申', { role: 'guest', company: '丙钢铁有限公司', companyKey: '丙钢铁有限公司', companyRole: 'owner' }, RJ],
    ['换公司重申', { role: 'guest', company: '丁钢铁有限公司', companyKey: '丁钢铁有限公司', companyRole: 'owner' }, RJ], ['内部岗改客户', { role: 'sales', orgUnit: '公司领导' }, RJ]];
  const badNk = [];
  for (const [nm, ex, who] of NK) {
    seedX(ex);
    const r = await regX(who, { role: 'guest', company: '丙钢铁有限公司' }, '13900000912', () => { nkBad = true; });
    const hit = !nkBad; nkBad = false;
    if (!(hit && r.msg === '暂时办不了，请稍后再试' && snap() === b0)) badNk.push(nm + '→' + (r.ok ? 'ok' : r.msg) + (hit ? '' : '（没走到老账号那一读）'));
  }
  ok(!badNk.length, '★ X13-1b 没 companyKey 的老客户账号读失败：四条注册路都暂停，账号不变' + (badNk.length ? '｜' + badNk.join('｜') : ''));
  // ①b' 同名公司那一读失败也暂停（不当没有同名主账号）
  seedX(null); let scBad = false;
  const g1 = QP.get; QP.get = async function () { if (scBad && this.name === 'users' && /"companyKey":"丙钢铁有限公司","status"/.test(JSON.stringify(this.w || {}))) { scBad = false; const e = new Error('database request timeout (d334)'); e.errCode = -501001; throw e; } return g1.call(this); };
  const rsc = await regX(oid('brandnew3'), { role: 'guest', company: '丙钢铁有限公司' }, '13900000913', () => { scBad = true; });
  QP.get = g1;
  ok(rsc.msg === '暂时办不了，请稍后再试' && snap() === b0, 'X13-1b\' 同名公司那一读失败：注册暂停（' + rsc.msg + '）');
  // ①c 删人、改岗：计数读失败不当 0（不物理删、不改岗）
  const badRm = [];
  for (const st of SITES) {
    seed(); S.users.push({ _id: 'k9', _openid: oid('k9'), name: '库管丙', role: 'keeper', status: 'active', phoneVerified: true });
    cntBad = st; const r = await call(ADM, { action: 'removeUser', id: 'k9' }); cntBad = null;
    const k9 = S.users.find(u => u._id === 'k9');
    if (!(r.msg === '暂时办不了，请稍后再试' && k9 && k9.status === 'active')) badRm.push(st.join('.') + '→' + (r.ok ? 'ok' : r.msg));
  }
  seed(); S.users.push({ _id: 'k9', _openid: oid('k9'), name: '库管丙', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  cntBad = SITES[4]; const sr = await call(ADM, { action: 'setUserRole', id: 'k9', role: 'guest', company: '戊钢铁有限公司' }); cntBad = null;
  ok(!badRm.length && sr.msg === '暂时办不了，请稍后再试' && S.users.find(u => u._id === 'k9').role === 'keeper', '★ X13-1c 删人、内部改客户：计数读失败不物理删、不改岗（' + (badRm.join('｜') || sr.msg) + '）');
  // ② 绑定的审计没写上：不回成功，回结果未明
  seed(); S.users.push({ _id: 'm2', _openid: '', name: '空账号乙', role: 'sales', status: 'active', orgUnit: '公司领导' });
  const tk2 = await ticket(oid('aud'));
  CP.add = async function (o) { if (this.name === 'oplogs' && o && o.data && o.data.kind === 'identityBind') { const e = new Error('database request timeout (d334)'); e.errCode = -501001; throw e; } return add1.call(this, o); };
  const ba = await call(ADM, { action: 'adminBindUser', id: 'm2', code: tk2, basis: '当面核对' });
  CP.add = add1;
  ok(!ba.ok && ba.unknown === true, '★ X13-2 绑定改上了、审计没写上：不回成功，回结果未明（' + ba.msg + '）');
  // 2026-09-26 审核 5dy 53e Q2：待核有去处——账号记 identityAuditPending；运维再点回「已绑上，审计待补」、在册人员带小签；审计能写了，下一次运维调用补上、清标记，重复补不多一条；定时器同样补
  { const m2 = () => S.users.find(u => u._id === 'm2');
    const pd = m2().identityAuditPending;
    const pj = JSON.stringify(pd || {});
    ok(!!pd && pd.rec && pd.rec.kind === 'identityBind' && pj.indexOf(oid('aud')) < 0 && pj.indexOf(ADM) < 0, '★ 53e-Q2a 审计没写上：账号记「审计待补」，带打码后的审计内容（不含 openid 全文）');
    CP.add = async function (o) { if (this.name === 'oplogs' && o && o.data && o.data.kind === 'identityBind') { const e = new Error('database request timeout (d334)'); e.errCode = -501001; throw e; } return add1.call(this, o); };
    const again = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'm2', basis: '再点一次' });
    const au = await call(ADM, { action: 'activeUsers' });
    CP.add = add1;
    const rowM2 = ((au.data && (au.data.list || au.data)) || []).find ? ((au.data.list || au.data) || []).find(u => u._id === 'm2') : null;
    ok(again.msg === '已绑上，审计待补' && !!m2()._openid && !!rowM2 && rowM2.auditPending === true && !('identityAuditPending' in rowM2), '★ 53e-Q2b 审计还补不上时运维再点：回「已绑上，审计待补」、不动账号；在册人员那一行带「审计待补」（' + again.msg + '）');
    const n0 = S.oplogs.filter(l => l.kind === 'identityBind' && l.late).length;
    await call(ADM, { action: 'activeUsers' });
    await call(ADM, { action: 'activeUsers' });
    const lateLogs = S.oplogs.filter(l => l.kind === 'identityBind' && l.late && l.userId === 'm2');
    ok(n0 === 0 && lateLogs.length === 1 && !m2().identityAuditPending && JSON.stringify(lateLogs).indexOf(oid('aud')) < 0, '★ 53e-Q2c 审计能写了：下一次运维调用补上一条（late）、清掉标记；再调不多一条（补了 ' + lateLogs.length + ' 条）');
    // 定时器也补
    m2().identityAuditPending = { pid: 'p0d334', at: new Date(Date.now() - 5000), rec: { kind: 'identityBind', act: '绑定微信', userId: 'm2', path: 'admin' } };
    as(''); const tm = await api.main({ Type: 'Timer', now: new Date(), nowMs: Date.now() });
    ok(tm.ok && tm.data.idAudit === 1 && !m2().identityAuditPending && S.oplogs.filter(l => l.kind === 'identityBind' && l.late && l.userId === 'm2').length === 2, '53e-Q2d 定时器同样补写、清标记'); }
  // ③ 放锁按 owner：我这次调用中途锁被别人接手（换了 owner），我收尾时不许把别人的锁删掉
  seed(); S.users.push({ _id: 'm3', _openid: '', name: '空账号丙', role: 'sales', status: 'active', orgUnit: '公司领导' });
  const tk3 = await ticket(oid('lock'));
  QP.update = async function (o) { if (this.name === 'users') S.counters.filter(c => c.kind === 'bindLock').forEach(c => { c.owner = 'someone-else'; }); return upd0.call(this, o); };
  const bl = await call(ADM, { action: 'adminBindUser', id: 'm3', code: tk3, basis: '当面核对' });
  QP.update = upd0;
  const left = S.counters.filter(c => c.kind === 'bindLock' && c.owner === 'someone-else').length;
  ok(bl.ok && left === 2, '★ X13-3 放锁按 owner 条件删：中途被别人接手的两把锁收尾后还在（剩 ' + left + '）');
  QP.count = cnt0; QP.get = get0;
  console.log(bad ? '\n❌ d334 有 ' + bad + ' 处不对' : '\n✅ d334 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
