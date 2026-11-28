// -*- coding: utf-8 -*-
// d8107 · 问1305-06（反证结论：不成立为越权／泄漏，钉死已有闸）：report、settle 导出内容由前端传入——
//   ① 岗位闸：report 仅 boss／admin，settle 仅 purchase／admin／贸易或公司级 boss，其余一律拒；
//   ② 服务端不往里掺任何库里的数：库里埋一串暗记（订单、价格），伪造的前端内容导出后表里只有前端给的字，没有暗记（无跨账泄漏）；
//   ③ 单位领导带来的额度节（fund）、批次节被服务端丢掉（已有裁节）。
//   反证 D8107_MUT=1 把 report 岗位闸放开给 sales，必须红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = '1';
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const MUT = process.env.D8107_MUT === '1';
const GATE = "if (_role !== 'boss' && _role !== 'admin') return { ok: false, msg: '经营报告仅领导可导出' };";
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d8107】问1305-06 前端传入内容的闸' + (MUT ? '（反证）' : ''));
  const mod = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean), replace: MUT ? [{ from: GATE, to: '' }] : [] });
  const run = async (oid, ev) => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('a', 'admin', ''), U('bc', 'boss', ''), U('bb', 'boss', '贸易分公司'), U('bj', 'boss', '集采分公司'), U('s', 'sales', '贸易分公司'), U('k', 'keeper', ''), U('p', 'purchase', '贸易分公司')];
    S.orders = [{ _id: 'X1', code: 'SECRET暗记订单', mode: 'out', party: 'SECRET暗记客户', date: '2026-11-10', voided: false, items: [] }]; S.prices = [{ _id: 'P1', note: 'SECRET暗记价' }];
    as(oid); return mod.main(ev);
  };
  const rep = { title: '伪造抬头ABC', sub: '别家公司', sections: [{ key: 'sum', h: '一、概况', lines: ['伪造行XYZ'] }, { key: 'fund', h: '额度', lines: ['额度行'] }] };
  for (const [oid, nm] of [['o-s', '业务经理'], ['o-k', '库管'], ['o-p', '物采']]) { const r = await run(oid, { type: 'report', report: rep }); ok(r && r.ok === false && /仅领导|无权限|不存在/.test(r.msg || ''), 'report ' + nm + ' 拒　' + ((r && r.msg) || 'ok')); }
  for (const [oid, nm] of [['o-s', '业务经理'], ['o-k', '库管'], ['o-bj', '集采领导']]) { const r = await run(oid, { type: 'settle', data: { result: [] } }); ok(r && r.ok === false, 'settle ' + nm + ' 拒　' + ((r && r.msg) || 'ok')); }
  const rs = await run('o-p', { type: 'settle', data: { result: [{ status: 'ok', code: 'FRONT_ONLY_123', row: { truck: '前端车', qty: 1 }, ourQty: 1 }] } });
  const fid = rs && rs.fileID && String(rs.fileID).replace('cloud://lab/', '');
  const wb = fid && files[fid] ? XLSX.read(files[fid], { type: 'buffer' }) : null;
  const txt = wb ? wb.SheetNames.map(s => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1 }))).join('') : '';
  ok(rs && rs.ok === true && txt.indexOf('FRONT_ONLY_123') >= 0, 'settle 物采导出：只有前端给的内容');
  ok(txt.indexOf('SECRET暗记') < 0, 'settle 导出里没有库里的暗记（服务端不掺别的账）');
  const rr = await run('o-bb', { type: 'report', report: rep });
  ok(rr && rr.ok === true, 'report 贸易分公司领导可导（本人档）');
  console.log('\n' + (bad ? '❌ d8107 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '✅ d8107 全部通过（' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
