// d410 · 2026-09-27 代码：第 73 条（规格-73 §二，审核 5er / 5ew）——settle 留痕写 oplogs、写失败看得见
// ① 动作办成：oplogs 多一条（t / ymd / by 姓名 / byRole / act），api 人员统计读得到；② oplogs 写失败：主结果照回、带 auditMiss，auditMiss 集合落一条、
// 运维待办出「审计没写上」；③ 全仓库不再写单数 oplog；④ 前端共用层：settle 结果带 auditMiss 弹三段式一句
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
let seq = 0;
const shipRow = (tk, truck) => ({ ticketNo: tk, date: '2026-08-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__addThrowOn = null; S.__newGate = 'on';
  S.users = [U('a', 'admin', { name: '运维甲' }), U('p', 'purchase', { name: '物采员', orgUnit: '贸易分公司' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'prices', 'auditMiss', 'reqVerify'].forEach(c => { S[c] = []; });
}
const ship = () => { const k = ++seq; as('o-p'); return settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [shipRow('FH-D410-' + k, '晋A' + k)], reqId: rid(), _fv: 2 }); };
(async () => {
  console.log('\n【d410】73 settle 留痕写 oplogs、写失败看得见');

  base();
  let r = await ship();
  const lg = (S.oplogs || []).filter(x => x.act === '导入建龙发货表');
  ok(r.ok && lg.length === 1 && lg[0].t && lg[0].ymd && lg[0].by === '物采员' && lg[0].byRole === 'purchase' && !r.auditMiss, '★ 73-1 导入发货表办成：oplogs 多一条（t / ymd / 姓名 / 岗位 / act），回话不带 auditMiss');

  base(); S.__addThrowOn = { oplogs: 'database request timeout' };
  r = await ship();
  S.__addThrowOn = null;
  const miss = S.auditMiss || [];
  ok(r.ok && r.auditMiss === true && (S.orders || []).some(o => /^FH-D410-/.test(String(o.ticketNo || ''))), '★ 73-2 oplogs 写失败：主结果照回（入库单建上了）、回话带 auditMiss');
  ok(miss.length === 1 && miss[0].act === '导入建龙发货表' && /入账 1 车/.test(miss[0].note) && miss[0].by === '物采员', '★ 73-3 auditMiss 集合落一条（动作、摘要、谁）');
  as('o-a'); const td = await api.main({ action: 'qTodo', _fv: 2 });
  ok(td.ok && JSON.stringify(td.data).indexOf('审计没写上') >= 0, '★ 73-4 运维待办出「审计没写上」');
  base(); S.__addThrowOn = { oplogs: 'database request timeout', auditMiss: 'database request timeout' };
  r = await ship();
  S.__addThrowOn = null;
  ok(r.ok && r.auditMiss === true, '73-5 auditMiss 也写不上：主结果照回、回话照带 auditMiss（只剩云日志）');

  // 全仓库不再写单数 oplog
  const CF = path.join(__dirname, '..', 'cloudfunctions');
  const hits = [];
  for (const d of fs.readdirSync(CF)) {
    const dir = path.join(CF, d); if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) if (/\.js$/.test(f) && /collection\(['"]oplog['"]\)/.test(fs.readFileSync(path.join(dir, f), 'utf8'))) hits.push(d + '/' + f);
  }
  ok(!hits.length, '★ 73-6 全仓库 collection(\'oplog\') = 0（' + (hits.join('、') || '一处没有') + '）');

  // 前端共用层：settle 结果带 auditMiss 弹三段式
  require('./mpload');
  const modals = [];
  global.wx.cloud.callFunction = async o => ({ result: { ok: true, list: [{}, {}], auditMiss: true } });
  global.wx.showModal = o => { modals.push(o); if (o.success) o.success({ confirm: true }); };
  global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = i; o.success({ randomValues: b.buffer }); };
  global.getCurrentPages = () => [];
  const SF = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'submitFlow.js'));
  await SF.submitFlow('shipImport', { __fn: 'settle', rows: [] });
  ok(modals.some(m => /已导入 2 车｜留痕没写上｜等运维补记/.test(m.content || '')), '★ 73-7 前端：结果已成、留痕没写上——弹「已导入 2 车｜留痕没写上｜等运维补记」');

  console.log(bad ? '❌ d410 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d410 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
