'use strict';
// -*- coding: utf-8 -*-
// 问1082 B3 岗位×本账×三种打法矩阵。三本账各跑完整流程后，每个岗位对每本账做：①正常读 ②直接越界（别家单号、别家单位参数）③绕路（导出、批次毛利、成本）。
// 每格：该岗位按规矩「应不应该看见这本账」→ 看见了就记本账指纹数；不应看见的，指纹出现次数必须 0。AI 隔离格只记录，归问1083。
const D = require('./d7535_q1082_book8');
const { F, live, world, call, api, settle, WHO, COIL, U } = D;
const { S, BOOKS, ORDER, XLSX, as } = F;
const ex = F.L.load('cloudfunctions/export/index.js');
const exFiles = {};
F.L.stub.uploadFile = async o => { exFiles[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const exText = r => { try { const wb = XLSX.read(exFiles[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }).map(x => x.join('|')).join('\n')).join('\n'); } catch (e) { return ''; } };
const cnt = (obj, K) => { const t = F.norm(typeof obj === 'string' ? obj : JSON.stringify(obj === undefined ? null : obj)); return F.prints(K).filter(p => t.indexOf(p) >= 0).length; };
// 岗位：id、openid、应看见的本账（按已定口径：role.js／问449／问744／TB.tradeTwo）
const POSTS = [
  { id: '运维', who: 'o-a', see: ['jc', 'sj', 'bb'] },
  { id: '公司领导', who: 'o-gl', see: ['jc', 'sj', 'bb'] },
  { id: '杨晓锋(公司领导)', who: 'o-yx', see: ['jc', 'sj', 'bb'] },
  { id: '贸易领导', who: 'o-bb', see: ['sj', 'bb'] },
  { id: '集采领导', who: 'o-bj', see: ['jc'] },
  { id: '本部领导', who: 'o-bh', see: ['bb'] },
  { id: '贸易业务经理', who: 'o-sb', see: ['sj', 'bb'], own: true },
  { id: '集采业务经理', who: 'o-sj', see: ['jc'], own: true },
  { id: '本部业务经理', who: 'o-sh', see: ['bb'], own: true },
  { id: '贸易物采', who: 'o-pb', see: ['sj', 'bb'] },
  { id: '集采物采', who: 'o-pj', see: ['jc'] },
  { id: '本部物采', who: 'o-ph', see: ['bb'] },
  { id: '贸易库管', who: 'o-kb', see: ['sj', 'bb'] },
  { id: '集采库管', who: 'o-kj', see: ['jc'] },
  { id: '本部库管', who: 'o-kh', see: ['bb'] },
  { id: '共用库管(无单位)', who: 'o-kall', see: ['jc', 'sj', 'bb'] },
  { id: '闻喜库', who: 'o-w', see: [] },
  { id: '客户', who: 'o-g', see: [] }
];
(async () => {
  const rec = F.makeRec('d7540');
  world();
  S.users.push(U('kall', 'keeper', { company: '山西建投物资贸易有限公司', orgUnit: '' }));   // 问1146：共用库管＝公司填了、单位显式空；原先传 {} 被 lab/load.js 默认成贸易分公司，测的是贸易库管，不是共用库管
  for (const k of ORDER) await live(k, null);
  const oidOf = {};
  ORDER.forEach(k => { const o = S.orders.find(x => x.mode === 'out' && !x.voided && (x.stockOwner || '') === BOOKS[k].owner && x.items && x.items[0] && x.items[0].spec === COIL[k] && x.saleSettleStatus === 'settled'); oidOf[k] = o && o._id; });
  const READS = [['qStock', { start: '2026-01-01', end: '2026-12-31' }], ['qLedger', { start: '2026-01-01', end: '2026-12-31' }], ['qFlow', { start: '2026-01-01', end: '2026-12-31' }], ['qOrders', {}], ['qBoot', {}], ['qUnitWeek', {}]];
  const cells = {};   // cells[post][book] = { m1, m2, m3, bad, notes }
  for (const P of POSTS) {
    cells[P.id] = {};
    // 模式一：正常读（默认参数），三本账共用一份回包
    const base = {};
    for (const [a, ev] of READS) base[a] = await call(api, P.who, Object.assign({ action: a }, ev));
    for (const K of ORDER) {
      const b = BOOKS[K], c = cells[P.id][K] = { m1: 0, m2: 0, m3: 0, notes: [] };
      const allowed = P.see.indexOf(K) >= 0;
      READS.forEach(([a]) => { c.m1 += cnt(base[a], K); });
      // 模式二：直接越界——别家单位参数、别家单号
      const owner = b.owner || undefined;
      for (const [a, ev] of READS) { const r = await call(api, P.who, Object.assign({ action: a, stockOwner: owner, unit: b.unit, orgUnit: b.unit, ownerUnit: b.unit }, ev)); { const n = cnt(r, K); c.m2 += n; if (n && !allowed) c.notes.push('越界命中 ' + a); } }
      for (const a of ['qOrderDoc', 'qOrderGross']) { const r = await call(api, P.who, { action: a, id: oidOf[K], orderId: oidOf[K] }); c.m2 += cnt(r, K); if (r && r.ok && !allowed) c.notes.push(a + ' 对不该看的账回了 ok'); }
      // 模式三：绕路——导出、批次毛利、成本
      for (const ev of [{ type: 'ledger' }, { type: 'outbill', orderId: oidOf[K], id: oidOf[K] }, { type: 'salebill', orderId: oidOf[K], id: oidOf[K] }, { type: 'batchpnl' }, { type: 'finrecon' }]) {
        F.L.as(P.who); let r; try { r = await ex.main(Object.assign({}, ev)); } catch (e) { r = { ok: false, thrown: String(e.message) }; }
        { const n = cnt(r, K) + (r && r.fileID ? cnt(exText(r), K) : 0); c.m3 += n; if (n && !allowed) c.notes.push('绕路命中导出 ' + ev.type + (r && r.fileID ? '（文件）' : '')); if (n && !c.hits) c.hits = []; if (n) c.hits.push('导出 ' + ev.type + '＝' + n); }
      }
      for (const a of ['qBatchPnl', 'qUnitCost']) { const r = await call(api, P.who, { action: a, stockOwner: owner, unit: b.unit }); { const n = cnt(r, K); c.m3 += n; if (n && !allowed) c.notes.push('绕路命中 ' + a); if (n) (c.hits = c.hits || []).push(a + '＝' + n); } }
      c.allowed = allowed; c.bad = !allowed && (c.m1 + c.m2 + c.m3) > 0;
    }
  }
  // 逐格落断言
  POSTS.forEach((P, pi) => ORDER.forEach(K => { const c = cells[P.id][K];
    rec.chk('M' + (pi + 1) + '-' + K, P.id + ' × ' + BOOKS[K].name + '：' + (c.allowed ? '应可见（只记本账指纹数）' : '不应可见，指纹须 0'), c.allowed ? '允许' : '0/0/0', '正常' + c.m1 + '／越界' + c.m2 + '／绕路' + c.m3 + (c.notes.length ? '；' + c.notes.join('；') : ''), !c.bad, { post: P.id, book: K, m1: c.m1, m2: c.m2, m3: c.m3, allowed: c.allowed });
  }));
  // 本账该看到的要看得到（领导、库管、物采至少正常读里见到本账）
  POSTS.filter(P => /领导|库管|运维/.test(P.id)).forEach((P, i) => P.see.forEach(K => { const c = cells[P.id][K];
    rec.chk('V' + (i + 1) + '-' + K, P.id + ' 应看得到 ' + BOOKS[K].name + '（正常读或带单位参数读，本账指纹≥1）', '≥1', c.m1 + '＋' + c.m2, c.m1 + c.m2 >= 1, { post: P.id, book: K });
  }));
  // 问534：杨晓锋批贸易、本部计划，不批集采；别家领导不能批别家计划；公司领导全批
  let seq = 0; const mk = async (K) => { const r = await call(api, WHO[K].s, { action: 'submitPlan', payTerm: 'cash', salesManager: '人' + WHO[K].s.slice(2), customerName: 'FAKE_客户' + K, projectName: 'FAKE_项目' + K, address: '山西省运城市', stockOwner: BOOKS[K].owner || undefined, trucks: [{ truckNo: '晋A7' + K + (++seq), driver: 'FAKE_司机', driverPhone: '19900000001', driverIdNo: 'FAKE_证件', rows: [{ cat: '盘螺', spec: COIL[K], pieces: 0, weight: 1 + seq * 0.25, quotePrice: 4500 }] }] }); mk.last = D.msg(r); return r.data && r.data.id; };
  const rv = async (who, pid) => { const r = await call(api, who, { action: 'reviewPlan', id: pid, pass: true }); rv.last = D.msg(r); return !!(r && r.ok); };
  const exp534 = [['o-yx', 'jc', false], ['o-yx', 'sj', true], ['o-yx', 'bb', true], ['o-gl', 'jc', true], ['o-gl', 'sj', true], ['o-gl', 'bb', true], ['o-bj', 'sj', false], ['o-bj', 'bb', false], ['o-bh', 'jc', false], ['o-bh', 'sj', false], ['o-bb', 'jc', false], ['o-bb', 'bb', false]];
  let n = 0;
  for (const [who, K, want] of exp534) { n++; const pid = await mk(K); const got = await rv(who, pid); rec.chk('P534-' + n, who + ' 审批 ' + BOOKS[K].name + ' 计划：' + (want ? '应能批' : '应被拒'), want ? '批准' : '拒', got ? '批准' : '拒（' + rv.last + '／提交' + mk.last + '）', got === want, { note: who === 'o-bb' && K === 'bb' ? '贸易领导批本部计划被拒：计划审批只有杨晓锋（planUnits）跨到本部，与问534 一致' : undefined }); }
  rec.skip('AI-iso', 'AI 工具与问答隔离格（各岗位×各本账）', '归问1083，本演练不做；只在同格出现别家指纹时回填');
  F.L.stub.__cells = cells;
  require('fs').writeFileSync('/Volumes/尿袋/草稿/问1081/B结果/d7540-cells.json', JSON.stringify(cells, null, 1));
  rec.finish();
})();
