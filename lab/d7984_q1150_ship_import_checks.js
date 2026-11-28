'use strict';
// -*- coding: utf-8 -*-
// d7984 · 问1150：发货表导入三处
//   01 体检只查数据行：表头区（标题、制表行、列头行，合并单元格铺满的文字）不再被报「缺吨位」；真缺吨位的数据行照报。
//   02 集采／本部预览与 shipImport 同一判据：别账已入的磅单，预览标「这车已在别的账入过」、不可覆盖、不回显别账单号。
//   03 原样再导一遍（规格＋吨数都没变）＝重复跳过，不是「可覆盖」；吨数变了才是可覆盖。
//   反证：MUT=<名> 撤掉对应修，正例必红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7984_q1150_ship_import_checks.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const LB = require('./lib_d313x');
const MUTS = {
  hdr_all: ['cloudfunctions/settle/checkup.js', "if (!r || i <= hdr) return;", "if (!r) return;"],
  other_book: ['cloudfunctions/settle/index.js', "const other = !dup[t] && !!dupAll[t];", "const other = false;"],
  same_skip: ['cloudfunctions/settle/x088_overwrite.js', "else if (sameAs(o, keys[t], by[t])) out.same.push", "else if (false) out.same.push"]
};
LB.mutate(MUTS);
const F = require('./q452_fixture');
const { L, S, as, H, J } = F;
const XLSX = require('xlsx');
const stub = require('./stubs/wx-server-sdk.js');
const settle = L.load('cloudfunctions/settle/index.js', {});
const CK = require('../cloudfunctions/settle/checkup.js');
const OVR = require('../cloudfunctions/settle/x088_overwrite.js');
const ok = LB.ok;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const xl = aoa => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
let SHEET = null;
stub.downloadFile = async () => ({ fileContent: SHEET });
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
const pad = () => new Array(16).fill('');
const data = (tk, w) => { const r = pad(); r[1] = 'C1'; r[2] = '螺纹钢'; r[3] = 'HRB400E'; r[4] = '2026-11-12'; r[8] = 'Φ25×12000'; r[9] = '晋A00001'; r[12] = 10; r[13] = tk; r[14] = w; return r; };
const hdrRows = () => {
  const t = pad(); for (let i = 0; i < 16; i++) t[i] = '山西建龙钢铁有限公司产品销售综合报表';   // 合并单元格铺满：磅单号列、吨位列都有标题文字
  const c = pad(); c[8] = '规格'; c[13] = '发货通知单号'; c[14] = '结算重量';
  const e = pad(); e[13] = 'NO.'; e[14] = 'Weight';   // 纯字母的列头行：只靠「表头行以内不扫」挡住，不靠中文判断
  return [t, t.slice(), e, c];
};
const SHN = { contract: 1, category: 2, grade: 3, date: 4, time: 5, spec: 8, truck: 9, handler: 10, pieces: 12, ticket: 13, weight: 14, recvAddr: 15 };
(async () => {
  console.log('\n【d7984】问1150 发货表导入三处' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  // 01
  const ctx = { SH: SHN, shipSpec: settle.shipSpec || (s => s), num: settle.num || (v => Number(v) || 0) };
  const good = hdrRows().concat([data('SGFN1', 34.5)]);
  const s1 = CK.scan(good, ctx);
  ok(s1.miss.length === 0 && s1.total === 1, '01 表头区 4 行（含纯字母列头）不报缺吨位，只数 1 行数据（miss ' + s1.miss.length + '，total ' + s1.total + '）');
  const bad = hdrRows().concat([data('SGFN2', '')]);
  const s2 = CK.scan(bad, ctx);
  ok(s2.miss.length === 1 && s2.miss[0].row === 5 && /吨位/.test(JSON.stringify(s2.miss[0])), '01 真缺吨位的数据行（第 5 行）照报：' + JSON.stringify(s2.miss));
  // 03
  const exist = { T1: { code: 'RK1', totalWeight: 20, items: [{ spec: 'Φ25×12000', weight: 20 }] } };
  const same = OVR.classify([{ ticketNo: 'T1', spec: 'Φ25×12000', weight: 20 }], exist);
  ok(same.same.length === 1 && same.overwrite.length === 0, '03 规格＋吨数都没变：重复跳过，不是可覆盖（same ' + same.same.length + '，overwrite ' + same.overwrite.length + '）');
  const chg = OVR.classify([{ ticketNo: 'T1', spec: 'Φ25×12000', weight: 19 }], exist);
  ok(chg.overwrite.length === 1 && chg.same.length === 0, '03 吨数变了：可覆盖');
  // 02：本部已入、集采预览同一车
  F.reset();
  S.users = S.users.concat([U('pj', 'purchase', { orgUnit: J }), U('ph', 'purchase', { orgUnit: H })]);
  S.oplogs = []; S.switches = []; S.__newGate = 'on';
  S.orders = [{ _id: 'inH', mode: 'in', voided: false, code: 'RKH9', ticketNo: 'SGFN-OTHER', date: '2026-11-12', party: 'SUP', stockOwner: H, orgUnit: H, invoiceStatus: 'none', logs: [], totalWeight: 20, items: [{ spec: 'Φ25×12000', weight: 20 }] }];
  SHEET = xl([['发货明细'], data('SGFN-OTHER', 20), data('SGFN-NEW', 20)]);
  const pj = await call('o-pj', { action: 'shipParse', fileID: 'cloud://cloud-test.bucket/ship/x.xlsx' });
  const rows = (pj && pj.rows) || [];
  const rO = rows.find(r => r.ticketNo === 'SGFN-OTHER') || {}, rN = rows.find(r => r.ticketNo === 'SGFN-NEW') || {};
  ok(pj.ok && rO.otherBook === true && rO.dupMsg === '这车已在别的账入过' && rO.canOvr === false, '02 集采预览：别账已入→「这车已在别的账入过」、不可覆盖：' + JSON.stringify({ d: rO.dupCode, m: rO.dupMsg, o: rO.canOvr, ob: rO.otherBook, msg: pj.msg }));
  ok(JSON.stringify(pj).indexOf('RKH9') < 0, '02 不回显别账的入库单号');
  ok(pj.ok && rN.otherBook === false && !rN.dupCode, '02 全新磅单照旧是新增，不误标');
  LB.done(__filename, MUTS);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
