'use strict';
// -*- coding: utf-8 -*-
// 问1082 方案B 共用夹具（不单独跑；d7531～d7533 三本账八步、d7540 岗位矩阵引用）
//   指纹：集采 3111／31.110＋31.120／40.001；山晋国贸（自营）3222／32.220＋32.230／40.002；本部 3333／33.330＋33.340／40.003
//   每条断言记 {id,label,expect,actual,pass,line}，落 /Volumes/尿袋/草稿/问1081/B结果/<演练名>.json，供报告用。
//   只用本地桩，不写线上库；不改任何云函数；容差只用 0.0005 吨、0 分。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.TCB_ENV = process.env.TCB_ENV || 'labenv';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
const Q = require('./q452_fixture');
const { L, S, as, H, J } = Q;
const XLSX = require('xlsx-js-style');
const OUTDIR = '/Volumes/尿袋/草稿/问1081/B结果';
const BOOKS = {
  jc: { key: 'jc', name: '集采', owner: J, unit: J, price: 3111, ins: [31.110, 31.120], out: 40.001, spec: 'Φ25×12000', own: '集采分公司' },
  sj: { key: 'sj', name: '山晋国贸', owner: '', unit: '贸易分公司', price: 3222, ins: [32.220, 32.230], out: 40.002, spec: 'Φ22×12000', own: '' },
  bb: { key: 'bb', name: '本部', owner: H, unit: H, price: 3333, ins: [33.330, 33.340], out: 40.003, spec: 'Φ28×12000', own: H }
};
const ORDER = ['jc', 'sj', 'bb'];
// 别家指纹串：别家单价、别家入出库吨（去千分位后做子串）
const prints = k => { const b = BOOKS[k]; return [String(b.price), b.ins[0].toFixed(3), b.ins[1].toFixed(3), b.out.toFixed(3), b.spec]; };
const norm = t => String(t).replace(/(\d),(?=\d{3}\b)/g, '$1');
function foreignCount(obj, mine) {
  const t = norm(typeof obj === 'string' ? obj : JSON.stringify(obj === undefined ? null : obj));
  let n = 0; ORDER.forEach(k => { if (k === mine) return; prints(k).forEach(p => { if (t.indexOf(p) >= 0) n++; }); }); return n;
}
function foreignList(obj, mine) {
  const t = norm(typeof obj === 'string' ? obj : JSON.stringify(obj === undefined ? null : obj)); const out = [];
  ORDER.forEach(k => { if (k === mine) return; prints(k).forEach(p => { if (t.indexOf(p) >= 0) out.push(BOOKS[k].name + ':' + p); }); }); return out;
}
function mineCount(obj, mine) { const t = norm(JSON.stringify(obj === undefined ? null : obj)); return prints(mine).filter(p => t.indexOf(p) >= 0).length; }
// ── 记录器 ──
function makeRec(name) {
  const rows = [];
  const lineOf = () => { const fr = new Error().stack.split('\n').slice(3).map(x => /([^/\\]+\.js):(\d+):\d+\)?$/.exec(x)).filter(Boolean)[0]; return fr ? fr[1] + ':' + fr[2] : '?'; };
  const chk = (id, label, expect, actual, pass, extra) => {
    const r = Object.assign({ id, label, expect: String(expect), actual: String(actual), pass: !!pass, line: lineOf() }, extra || {});
    rows.push(r); console.log((r.pass ? '  ✅ ' : '  ❌ ') + id + ' ' + label + (r.pass ? '' : '　期望 ' + r.expect + '　实测 ' + r.actual));
    return r.pass;
  };
  const skip = (id, label, why) => { rows.push({ id, label, expect: '', actual: why, pass: null, line: lineOf() }); console.log('  ⚪ ' + id + ' ' + label + '　没验：' + why); };
  const finish = () => {
    fs.mkdirSync(OUTDIR, { recursive: true });
    fs.writeFileSync(path.join(OUTDIR, name + '.json'), JSON.stringify(rows, null, 1));
    const bad = rows.filter(r => r.pass === false).length, sk = rows.filter(r => r.pass === null).length;
    console.log('\n' + name + ' 共 ' + rows.length + ' 项：过 ' + rows.filter(r => r.pass).length + '、不过 ' + bad + '、没验 ' + sk);
    process.exit(0);
  };
  return { rows, chk, skip, finish };
}
const near3 = (a, b) => Math.abs(Number(a) - Number(b)) <= 0.0005 + 1e-9;
module.exports = { Q, L, S, as, H, J, XLSX, BOOKS, ORDER, prints, foreignCount, foreignList, mineCount, makeRec, near3, norm, OUTDIR };
