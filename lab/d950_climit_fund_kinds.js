// d950 · 2026-10-04 A27/F20：额度页「记一笔·冲减」类型三选一（21 号规格 §1），前端载荷对上服务端 actAddFundBatch（a759967）
// ① 冲减没选类型：不发（按钮置灰）；② 更正带 kind reverse / 负数 / of / reason；③ 退款带 kind refund / 负数 / refNo / reason；
// ④ 调批次带 kind reclass / 正数 / from / to / reason，「到」的半屏不出已选作「从」的那批；⑤ 增加带 kind pay；
// 三类和增加都走真服务端（桩库）记上；缺必填（原批、退款凭证号、原因、两批）不发
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const flush = () => new Promise(res => setTimeout(res, 60));
(async () => {
  console.log('\n【d950】额度页冲减类型三选一 · 前端载荷');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' })];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 3000000, fundBatches: [
    { id: 'FB_FAKE_1', date: '2026-09-01', amount: 1000000, note: '', byName: '人bt', at: new Date() },
    { id: 'FB_FAKE_2', date: '2026-09-15', amount: 2000000, note: '', byName: '人bt', at: new Date() }] }];
  ['orders', 'plans', 'oplogs', 'reqResults', 'counters', 'requests', 'bizIntents'].forEach(c => { S[c] = []; });
  global.wx.cloud.callFunction = async o => { as('o-bt'); return { result: await api.main(Object.assign({}, o.data)) }; };
  global.wx.setStorageSync('user_role', 'boss');
  global.wx.showModal = o => o.success({ confirm: true });
  const toasts = [];
  global.wx.showToast = o => toasts.push(o.title);
  const sent = [], res = [];
  const pg = mkPage('pages/climit/index.js', {
    call: async (action, data) => {
      if (action === 'addFundBatch') sent.push(Object.assign({}, data));
      as('o-bt'); const x = await api.main(Object.assign({ action }, data || {}));
      if (action === 'addFundBatch') res.push(x);
      if (!x.ok) { const e = new Error(x.msg); throw e; } return x.data;
    }, modal: o => o.success({ confirm: true }), alert() {} });
  pg.onLoad({}); await flush(); await flush();
  ok(pg.data.canEdit === true && pg.data.batches.length === 2, '公司领导进页：能记一笔，两批在（' + pg.data.batches.length + '）');
  const B1 = pg.data.batches[0].id, B2 = pg.data.batches[1].id;
  const go = async () => { pg.addBatch(); if (pg.data.fbCf) pg.fbConfirmSave(); await flush(); await flush(); };   // 2026-10-10 Pa 路 P039：保存先出确认半屏，确认后才发
  const kind = k => pg.setFbKind({ currentTarget: { dataset: { k } } });
  const pick = async (f, id) => { pg.openPick({ currentTarget: { dataset: { f } } }); const list = pg.data.pickList.map(x => x.id); pg.onPick({ currentTarget: { dataset: { id } } }); return list; };

  // ① 冲减没选类型
  pg.setFbDir({ currentTarget: { dataset: { dir: 'sub' } } });
  pg.onFbAmount({ detail: { value: '50000' } });
  await go();
  ok(sent.length === 0, '★ 冲减没选类型 → 不发（发出 ' + sent.length + ' 次）');
  const wxml = fs.readFileSync(path.join(MP, 'pages/climit/index.wxml'), 'utf8');
  ok(/fbDir === 'sub' && !fbKind\) \? 'off'/.test(wxml) && />更正<\/view>/.test(wxml) && />退款<\/view>/.test(wxml) && />调批次<\/view>/.test(wxml), '冲减下类型三选一（更正／退款／调批次），没选类型按钮置灰');

  // ② 更正：缺原批、缺原因不发；带齐后发出负数 + of + reason，服务端记上
  kind('reverse');
  await go();
  ok(sent.length === 0 && toasts.pop() === '选原批', '更正没选原批 → 不发');
  const ofList = await pick('of', B1);
  ok(ofList.length === 2 && pg.data.fbOfText === '第 1 批', '选原批半屏列全部批次（用完的也在），选中显示「第 1 批」');
  await go();
  ok(sent.length === 0 && toasts.pop() === '填原因', '更正没写原因 → 不发');
  pg.onFbReason({ detail: { value: 'FAKE_录错' } });
  await go();
  let p = sent[sent.length - 1] || {};
  ok(sent.length === 1 && p.kind === 'reverse' && p.amount === -50000 && p.of === B1 && p.reason === 'FAKE_录错' && !!p.date,
    '★ 更正发出 kind reverse、金额 −50000、of 原批、reason（' + JSON.stringify({ kind: p.kind, amount: p.amount, of: p.of, reason: p.reason }) + '）');
  ok(res[0] && res[0].ok, '更正服务端记上（' + (res[0] && (res[0].ok ? 'ok' : res[0].msg)) + '）');
  ok(pg.data.fbOf === '' && pg.data.fbReason === '' && pg.data.fbAmount === '', '记上后清掉原批、原因、金额');

  // ③ 退款：缺退款凭证号不发；带齐后负数 + refNo + reason
  kind('refund');
  pg.onFbAmount({ detail: { value: '20000' } });
  pg.onFbReason({ detail: { value: 'FAKE_退回' } });
  await go();
  ok(sent.length === 1 && toasts.pop() === '填退款凭证号', '退款没填退款凭证号 → 不发');
  pg.onFbRef({ detail: { value: 'FAKE_TK001' } });
  await go();
  p = sent[sent.length - 1] || {};
  ok(sent.length === 2 && p.kind === 'refund' && p.amount === -20000 && p.refNo === 'FAKE_TK001' && p.reason === 'FAKE_退回',
    '★ 退款发出 kind refund、金额 −20000、refNo、reason（' + JSON.stringify({ kind: p.kind, amount: p.amount, refNo: p.refNo }) + '）');
  ok(res[1] && res[1].ok, '退款服务端记上（' + (res[1] && (res[1].ok ? 'ok' : res[1].msg)) + '）');
  ok(/<text class="fk">退款凭证号<\/text>/.test(wxml), '退款那一行叫「退款凭证号」');

  // ④ 调批次：「到」不出已选作「从」的那批；正数 + from + to + reason
  kind('reclass');
  pg.onFbAmount({ detail: { value: '30000' } });
  pg.onFbReason({ detail: { value: 'FAKE_挪' } });
  await go();
  ok(sent.length === 2 && toasts.pop() === '选批次', '调批次没选两批 → 不发');
  await pick('from', B2);
  const toList = await pick('to', B1);
  ok(toList.indexOf(B2) < 0 && toList.indexOf(B1) >= 0, '「到」的半屏不出已选作「从」的那批');
  pg.addBatch();   // 2026-10-10 Pa 路 P039：串句预览撤掉，改看确认半屏数格
  const cf = pg.data.fbCf || {};
  ok(cf.known && cf.before === cf.after, '调批次确认半屏总额度前后不变（' + cf.before + ' / ' + cf.after + '）');
  pg.fbConfirmSave(); await flush(); await flush();
  p = sent[sent.length - 1] || {};
  ok(sent.length === 3 && p.kind === 'reclass' && p.amount === 30000 && p.from === B2 && p.to === B1 && p.reason === 'FAKE_挪',
    '★ 调批次发出 kind reclass、金额 +30000、from、to、reason（' + JSON.stringify({ kind: p.kind, amount: p.amount, from: p.from, to: p.to }) + '）');
  ok(res[2] && res[2].ok, '调批次服务端记上（' + (res[2] && (res[2].ok ? 'ok' : res[2].msg)) + '）');

  // ⑤ 增加：kind pay
  pg.setFbDir({ currentTarget: { dataset: { dir: 'add' } } });
  pg.onFbAmount({ detail: { value: '10000' } });
  await go();
  p = sent[sent.length - 1] || {};
  ok(sent.length === 4 && p.kind === 'pay' && p.amount === 10000 && p.reason === undefined, '★ 增加发出 kind pay、正数 10000');
  ok(res[3] && res[3].ok, '增加服务端记上');

  // 全部发出的负数都带类型
  ok(sent.every(x => !(x.amount < 0) || ['reverse', 'refund'].indexOf(x.kind) >= 0), '★ 发出的负数全部带类型（' + sent.map(x => x.kind + ':' + x.amount).join('、') + '）');
  const fb = S.millstock[0].fundBatches;
  ok(fb.length === 2 + 1 + 1 + 2 + 1 && fb.every(b => !(b.amount < 0) || b.kind), '服务端库里新增五行（更正 1、退款 1、调批次一对、打款 1），没有无类型负数');
  console.log(bad ? '❌ d950 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d950 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
