'use strict';
// -*- coding: utf-8 -*-
// 问1004-39 d7351～d7354 共用（不单独跑）：三家哨兵数夹具、读文件钩子式反证、文件读回
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888 吨；三家合计 17777.776 也是哨兵
//   反证：MUTS={编号:[[源码相对路径, 原文, 替换],...]}，只在 lab 内改读入的源码文本（钩 fs.readFileSync），不落盘、不碰 cloudfunctions
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function installMut(MUTS, MUT) {
  if (!MUT) return;
  const list = MUTS[MUT]; if (!list) { console.log('没有这个反证编号 ' + MUT); process.exit(3); }
  const rfs = fs.readFileSync;
  const tgt = {}; list.forEach(p => { (tgt[path.join(ROOT, p[0])] = tgt[path.join(ROOT, p[0])] || []).push(p); });
  const hit = {};
  fs.readFileSync = function (f) {
    const r = rfs.apply(this, arguments);
    if (typeof f === 'string' && tgt[f] && typeof r === 'string') {
      let s = r; tgt[f].forEach(p => { if (s.indexOf(p[1]) < 0) { console.log('撤修锚点没找到：' + p[0] + ' ' + p[1].slice(0, 50)); process.exit(3); } s = s.split(p[1]).join(p[2]); hit[p[0] + p[1]] = 1; });
      return s;
    }
    return r;
  };
}
const Q = require('./q452_fixture');
const { L, S, as, H, J, TOK, SPEC, TRUCK } = Q;
const SENT = { '': '1111.111', [J]: '7777.777', [H]: '8888.888' }, TOTAL = '17777.776';
const NM = { '': '自营', [J]: '集采', [H]: '本部' };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const bjToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const monthStart = () => bjToday().slice(0, 7) + '-01';
const prevMid = () => { const d = new Date(monthStart() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 16); return d.toISOString().slice(0, 10); };
// 夹具：每家入库 i（吨＝哨兵，本月初）＋早一月的垫底入库 j（4 吨）＋出库 o（4 吨，先进先出吃 j）→ 在库恰为哨兵吨
function seed() {
  Q.reset();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('gl', 'boss', { orgUnit: '公司领导' }), U('e0', 'boss', { orgUnit: '' }), U('g', 'guest', { orgUnit: '' }));
  const base = [];
  S.orders.forEach(o => {
    const own = o.stockOwner || '', t = TOK[own];
    if (o.mode === 'in') {
      o.date = monthStart(); o.items[0].weight = Number(SENT[own]); o.totalWeight = Number(SENT[own]); o.items[0].costAmount = Number(SENT[own]) * 3111; o.items[0].settled = true;
      base.push(Object.assign(JSON.parse(JSON.stringify(o)), { _id: 'j' + t, code: 'RJ' + t, date: prevMid(), createTime: new Date(prevMid() + 'T08:00:00+08:00'), totalWeight: 4, items: [Object.assign({}, o.items[0], { weight: 4, costAmount: 4 * 3111 })] }));
    } else if (o.mode === 'out') {
      o.date = monthStart(); o.saleSettleStatus = 'settled'; o.saleCode = 'SC' + o.code; o.payStatus = 'unpaid';
      o.items.forEach(it => { it.salePrice = 3555; it.saleAmount = 3555 * it.weight; it.settled = true; it.costAmount = it.weight * 3111; });
    }
  });
  S.orders = S.orders.concat(base);
  S.exports = []; S.binder_marks = []; S.millstock = []; S.ar_entries = []; S.ar_follow = []; S.oplogs = []; S.exportLogs = []; S.__uploads = [];
  S.switches = [{ _id: 'formalReport', open: true }];
}
// 2026-11-16 问1081-45-24：全新克隆里 lab/node_modules 软链指向的目录可能没有 xlsx-js-style（lab/package.json 有声明、但共用的 node_modules 不一定装了），
//   此前直接崩（或在云函数侧退成空桩，导出 0 份、哨兵见[]）。依次找 lab、云函数 export 目录里的真包，都没有就当场抛明白话，不退空桩。
const XLSX = (() => {
  const tried = [];
  for (const p of ['xlsx-js-style', require('path').join(__dirname, '..', 'cloudfunctions', 'export', 'node_modules', 'xlsx-js-style'), require('path').join(__dirname, '..', 'cloudfunctions', 'api', 'node_modules', 'xlsx-js-style')]) {
    try { return require(p); } catch (e) { tried.push(p); }
  }
  throw new Error('找不到真的 xlsx-js-style（已试：' + tried.join('、') + '）；请在 lab 里 npm install，或让 lab/node_modules 软链含它');
})();
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
function xlsxStr(r) {
  const k = r && r.fileID ? String(r.fileID).replace('cloud://lab/', '') : ''; if (!k || !files[k]) return '';
  const wb = XLSX.read(files[k], { type: 'buffer' });
  return wb.SheetNames.map(n => n + JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n');
}
// 哨兵检测：去千分位逗号再找；哨兵数字串、家记号、规格、车牌都算
const norm = t => String(t).replace(/(\d),(?=\d{3}\b)/g, '$1');
function seen(t) {
  t = norm(t); const out = [];
  Object.keys(SENT).forEach(o => { if (t.indexOf(SENT[o]) >= 0 || t.indexOf(TOK[o]) >= 0 || t.indexOf(SPEC[o]) >= 0 || t.indexOf(TRUCK[o]) >= 0) out.push(NM[o]); });
  if (t.indexOf(TOTAL) >= 0) out.push('合计');
  return out;
}
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
function finish(n) { console.log(fail ? '❌ ' + n + ' 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ ' + n + ' 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0); }
module.exports = { installMut, Q, L, S, as, H, J, TOK, SPEC, TRUCK, SENT, TOTAL, NM, seed, xlsxStr, seen, norm, ok, finish, files, XLSX, bjToday, monthStart, get pass() { return pass; } };
