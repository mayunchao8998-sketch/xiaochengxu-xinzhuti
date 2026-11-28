// -*- coding: utf-8 -*-
// d4651 · 问088补 L094 出处锁定单据版本：服务端生成 vers（{code,v,latest,tag}，最多 3 条），旧回答重读时 latest 随单据更正上升而 v 不动。
// 判什么：①无版本记录＝v1；②单据重传到第 3 版＝v3；③提货计划不出版本；④同一单号只出一条、最多 3 条；⑤别人范围外的单（不在 docs 里）不出；
//   ⑥refresh：单据更正后 latest 升、v 不动（出处不被悄悄改）；⑦vers 形状被前端 x088b_ver.norm 完整接住；⑧index.js 在 decorate 之后生成并随回答交回。
// 先红后绿：MUT=flat 把 verOf 恒返回 1，②⑥必红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const L = require('./lib_d313x');
L.mutate({ flat: ['cloudfunctions/ai/docver.js', "  return m;\n}", "  return 1;\n}"] });
const fs = require('fs'), path = require('path');
const DV = require('../cloudfunctions/ai/docver.js');
const XV = require('../miniprogram/pages/aiask/x088b_ver.js');
const docs = [
  { _id: 'o1', code: 'JS-1012-03' },
  { _id: 'o2', code: 'CK-1013-01', docVer: 3 },
  { _id: 'o3', code: 'RK-1014-02' },
  { _id: 'o4', code: 'JS-1015-01' }, { _id: 'o5', code: 'JS-1016-01' }
];
const src = (id, code, kind) => ({ id, code, kind: kind || 'order', t: 1 });
const csrc = { 出库: [src('o1', 'JS-1012-03'), src('o2', 'CK-1013-01'), src('o1', 'JS-1012-03'), src('p1', 'TH-1011-01', 'plan'), src('zz', 'JS-9999-99')], 入库: [src('o3', 'RK-1014-02'), src('o4', 'JS-1015-01'), src('o5', 'JS-1016-01')] };
const vs = DV.versOf(csrc, docs);
L.ok(vs[0].code === 'JS-1012-03' && vs[0].v === 1 && vs[0].latest === 1 && vs[0].tag === 'v1', '1 没有版本记录的单据是 v1');
L.ok(vs[1].code === 'CK-1013-01' && vs[1].v === 3 && vs[1].tag === 'v3', '2 单据重传到第 3 版：引用 v3（读得到版本）');
L.ok(!vs.some(x => x.code === 'TH-1011-01'), '3 提货计划不出版本');
L.ok(vs.length === 3 && new Set(vs.map(x => x.code)).size === 3, '4 同一单号只出一条，最多 3 条（' + vs.length + '）');
L.ok(!DV.versOf({ a: [src('zz', 'JS-9999-99')] }, docs).length, '5 不在提问人范围（docs 里没有）的单不出版本');
const old = [{ code: 'CK-1013-01', v: 2, latest: 2, tag: 'v2' }];
const nw = DV.refresh(old, docs);
L.ok(nw[0].v === 2 && nw[0].latest === 3, '6 旧回答重读：引用版本不动，latest 随单据更正上升（v' + nw[0].v + ' → v' + nw[0].latest + '）');
const view = XV.view(nw);
L.ok(view && view.stale && view.stale.text === '单据已更正' && view.items[0].chip === '出处 CK-1013-01', '7 前端 x088b_ver 接住形状：出「单据已更正」和不带版本号的出处胶囊（问799）');
L.ok(XV.view(vs).stale === null && XV.view(vs).items.length === 3, '8 当次回答版本与最新一致：不出更正条');
const idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const wired = t => { const a = t.indexOf("require('./srcmeta.js').decorate(csrc"), b = t.indexOf("require('./docver.js')"), c = t.indexOf('vers: vers0,'); return a > 0 && b > a && c > b; };
L.ok(wired(idx), '9 index.js：decorate 之后生成 vers，并随回答交回');
L.ok(!wired(idx.replace('vers: vers0,', '')) && !wired(idx.replace("require('./docver.js')", "require('./x.js')")), '10 反证：去掉交回或生成，接线判据变红');
L.done(__filename, { flat: 1 });
