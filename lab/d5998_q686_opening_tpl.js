'use strict';
// -*- coding: utf-8 -*-
// d5998 · 问686-B：集采期初库存导入模板，必须能被系统真实的解析函数读对
//   ① 模板文件（草稿区）与生成器 tools/gen_opening_tpl.js 逐格一致；第一张表是数据表，另有「填写说明」
//   ② sniff 认出是发货明细；shipParse 读出两行示例，号、规格、重量、车牌、件数、日期、装车时间逐项对
//   ③ 示例行 A 列带「示例（导入前删除）」；删掉示例行后表无数据 → 明确拒绝
//   ④ 少一列：删任意一列（收货地址除外）→ 拒绝，且不读出任何行；删「发货通知单号」列头 → 认不出表
//   ⑤ 盘螺示例按 盘螺Φ8 归一、件数 0
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5998_q686_opening_tpl.js
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const { load, S, as, stub } = require('./load');
const XLSX = require('xlsx');
const G = require('../tools/gen_opening_tpl.js');
const settle = load('cloudfunctions/settle/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TPLFILE = process.env.D5998_TPL || '/Volumes/尿袋/草稿/集采期初库存导入模板-20261107.xlsx';
const FILES = {};
stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: FILES[fileID] }; };
const put = (buf) => { const id = 'cloud://lab/tpl-' + Object.keys(FILES).length + '.xlsx'; FILES[id] = buf; return id; };
const toBuf = wb => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
const base = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test'; S.__uploads = [];
  S.users = [{ _id: 'u-p', _openid: 'o-p', uid: 'o-p', name: '集采物采', role: 'purchase', orgUnit: '集采分公司', status: 'active', phoneVerified: true }];
};
const aoaOf = wb => XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
const wbOfAoa = aoa => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '期初库存'); return wb; };
const say = r => r ? (r.ok ? 'ok' : '拒「' + (r.msg || '') + '」') : '无返回';

(async () => {
  base();
  // ① 文件与生成器一致
  ok(fs.existsSync(TPLFILE), '① 模板文件存在：' + TPLFILE);
  const fileWb = XLSX.read(fs.readFileSync(TPLFILE), { type: 'buffer' });
  const gen = G.build();
  ok(fileWb.SheetNames[0] === '期初库存' && fileWb.SheetNames[1] === '填写说明' && fileWb.SheetNames.length === 2, '① 第一张是「期初库存」（系统只读第一张），第二张是「填写说明」');
  const fa = aoaOf(fileWb), ga = aoaOf(gen.wb);
  ok(JSON.stringify(fa) === JSON.stringify(ga), '① 文件内容与生成器逐格一致');
  ok(fa[3].join('|') === G.HEAD.join('|') && G.HEAD.length === 16 && G.HEAD[13] === '发货通知单号', '① 第 4 行是 16 列列头，第 14 列是「发货通知单号」');
  const notes = XLSX.utils.sheet_to_json(fileWb.Sheets['填写说明'], { header: 1, defval: '' });
  const nt = notes.map(r => r.join(' ')).join('\n');
  ok(/必填/.test(nt) && /吨/.test(nt) && /3 位小数/.test(nt) && /整数/.test(nt) && /年月日/.test(nt), '① 填写说明含必填、单位、数字格式、日期格式');
  ok(!/[😀-🙏]/u.test(nt) && !/·/.test(nt), '① 填写说明无表情符号、无「·」串字');

  // ② 真解析
  const id = put(toBuf(fileWb));
  const sn = await call('o-p', { action: 'sniff', fileID: id });
  ok(sn && sn.ok && sn.kind === 'shipment', '② sniff 认出是发货明细：' + (sn && sn.kind));
  const r = await call('o-p', { action: 'shipParse', fileID: id });
  ok(r && r.ok && r.rows.length === 2, '② shipParse 读出 2 行示例：' + say(r));
  const a = (r.rows || [])[0] || {}, b = (r.rows || [])[1] || {};
  ok(a.ticketNo === 'SFN-示例-0001' && a.weight === 30.123 && a.pieces === 60 && a.truck && a.truck.indexOf('12345') >= 0 && a.date === '2026-11-01' && a.shipTime === '08:30', '② 螺纹钢示例：单号、重量 30.123、件数 60、车牌、日期、装车时间 08:30 逐项对 ' + JSON.stringify([a.ticketNo, a.weight, a.pieces, a.truck, a.date, a.shipTime]));
  ok(/Φ25/.test(a.spec || '') && a.grade === 'HRB400E' && a.category === '螺纹钢' && a.handler === '张三' && a.recvAddr === '闻喜承岳库', '② 螺纹钢示例：规格 ' + a.spec + '、牌号、品类、经办人、收货地址');
  ok(b.ticketNo === 'SFN-示例-0002' && b.weight === 28.5 && b.pieces === 0 && /盘螺/.test(b.spec || '') && /8/.test(b.spec || ''), '⑤ 盘螺示例：规格 ' + b.spec + '、件数 0、重量 28.5');
  ok(r.stat && r.stat.total === 2 && r.stat.lines === 2 && r.stat.allWeight === 58.623, '② 统计：2 车 2 行 合计 58.623 吨 ' + JSON.stringify(r.stat && [r.stat.total, r.stat.lines, r.stat.allWeight]));

  // ③ 示例标记 + 删示例后无数据
  ok(fa[4][0] === G.MARK && fa[5][0] === G.MARK && G.MARK === '示例（导入前删除）', '③ 两行示例 A 列都标「示例（导入前删除）」');
  const noRows = await call('o-p', { action: 'shipParse', fileID: put(toBuf(wbOfAoa(fa.slice(0, 4)))) });
  ok(noRows && noRows.ok === false && /没读出数据行/.test(noRows.msg || ''), '③ 删掉示例行后无数据：' + say(noRows));

  // ④ 少一列
  for (let c = 0; c < 16; c++) {
    const aoa = fa.map(row => row.filter((_, i) => i !== c));
    const sk = await call('o-p', { action: 'sniff', fileID: put(toBuf(wbOfAoa(aoa))) });
    const pr = await call('o-p', { action: 'shipParse', fileID: put(toBuf(wbOfAoa(aoa))) });
    if (c === 15) {
      ok(pr && pr.ok && pr.rows.length === 2 && pr.rows[0].recvAddr === '', '④ 删最后一列（收货地址，选填）仍可导入，地址为空');
    } else if (c === 13) {
      ok(sk && !(sk.ok && sk.kind === 'shipment'), '④ 删「发货通知单号」列 → sniff 不再认成发货明细：' + (sk && (sk.kind || sk.msg)));
      ok(!(pr && pr.ok), '④ 删「发货通知单号」列 → shipParse 不通过：' + say(pr));
    } else {
      ok(pr && pr.ok === false && /没读出数据行/.test(pr.msg || ''), '④ 删第 ' + (c + 1) + ' 列「' + G.HEAD[c] + '」→ 拒绝：' + say(pr));
    }
  }
  // 单号留空、重量为 0 → 该行不读（缺必填）
  const miss = fa.map((row, i) => (i === 4 ? row.map((v, j) => (j === 13 ? '' : v)) : (i === 5 ? row.map((v, j) => (j === 14 ? 0 : v)) : row)));
  const mr = await call('o-p', { action: 'shipParse', fileID: put(toBuf(wbOfAoa(miss))) });
  ok(mr && mr.ok === false && /没读出数据行/.test(mr.msg || ''), '④ 单号空 + 重量 0 的行不读，两行都缺必填 → 拒绝：' + say(mr));

  // 角色：非物采调 shipParse 被拦（模板只给物采用）
  S.users.push({ _id: 'u-s', _openid: 'o-s', uid: 'o-s', name: '业务', role: 'sales', orgUnit: '集采分公司', status: 'active', phoneVerified: true });
  const rs = await call('o-s', { action: 'shipParse', fileID: id });
  ok(rs && rs.ok === false, '② 业务岗不能用此入口（只物采）：' + say(rs));

  console.log(bad ? '❌ d5998 有 ' + bad + ' 项不过' : '✅ d5998 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d5998 异常', e && e.stack || e); process.exit(2); });
