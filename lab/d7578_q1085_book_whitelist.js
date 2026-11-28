'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// -*- coding: utf-8 -*-
// d7578 · 问1085-01/02/10、问1082-04：分公司只认三家——账本闸白名单、REG_UNITS 守卫、海南山晋归一、导出口同判
//   api keeperBookDenied、export inDocOwnerOk 从源码里原样摘出来执行，不抄一份。
//   反证 MUT=1：api 末行改回「return false」（旧口径）→ 必红；MUT=2：canonUnit 不归一海南山晋 → 必红。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const D = require('./d7300_q1004_wu_common'); D.seedAll();
const MUT = process.env.MUT || '';
const OU = require(ROOT + '/cloudfunctions/api/orgunits.js');
if (MUT === '2') OU.canonUnit = u => String(u || '');
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('找不到 ' + name); let d = 0; const k = src.indexOf('{', i); for (let j = k; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (d === 0) return src.slice(i, j + 1); } } throw new Error('括号不配 ' + name); };
const apiSrc = fs.readFileSync(ROOT + '/cloudfunctions/api/index.js', 'utf8');
let kb = grab(apiSrc, 'keeperBookDenied');
if (MUT === '1') kb = kb.replace("return OU.isConsignUnit(so);", 'return false;');
const api = new Function('OU', kb + '\nreturn keeperBookDenied;')(OU);
const expSrc = fs.readFileSync(ROOT + '/cloudfunctions/export/index.js', 'utf8');
const inDoc = new Function('require', grab(expSrc, 'inDocOwnerOk') + '\nreturn inDocOwnerOk;')(p => p === './orgunits.js' ? OU : require(ROOT + '/cloudfunctions/export/' + p.replace('./', '')));
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log('  ❌ ' + m); } };
const BOOKS = [['自营', ''], ['集采', '集采分公司'], ['本部', '物资贸易总部']];
// 期望表：注册单位 → [自营, 集采, 本部] 能否碰
const EXP = {
  '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1],
  '仓储物流分公司': [1, 0, 0], '电商分公司': [1, 0, 0], '山西建投智慧物联科技有限公司': [1, 0, 0],
  '山晋国际贸易（海南）有限公司': [1, 0, 1], '海南山晋': [1, 0, 1]
};
for (const ou of Object.keys(EXP)) BOOKS.forEach(([nm, b], i) => {
  const me = { role: 'keeper', orgUnit: ou };
  ok(!api.call(null, me, { stockOwner: b }) === !!EXP[ou][i], 'api 库管「' + (ou || '空') + '」碰' + nm + '账：期望' + EXP[ou][i]);
  ok(!api.call(null, me, { stockOwner: b }, true) === !!EXP[ou][i], 'api 写口 库管「' + (ou || '空') + '」碰' + nm + '账：期望' + EXP[ou][i]);
  ok(inDoc({ stockOwner: b }, 'keeper', '', false, me) === !!EXP[ou][i] || (ou === '集采分公司' || ou === '物资贸易总部'), '导出 inDocOwnerOk 库管「' + (ou || '空') + '」碰' + nm + '账与 api 一致：期望' + EXP[ou][i]);
});
// 导出口对非寄存单位库管（寄存单位走 csu 参数）逐格同 api
for (const ou of ['', '贸易分公司', '仓储物流分公司', '电商分公司', '山西建投智慧物联科技有限公司', '海南山晋', '山晋国际贸易（海南）有限公司']) BOOKS.forEach(([nm, b]) => {
  const me = { role: 'keeper', orgUnit: ou };
  ok(inDoc({ stockOwner: b }, 'keeper', '', false, me) === !api(me, { stockOwner: b }), '导出与读口逐格：库管「' + (ou || '空') + '」' + nm + '账');
});
// 守卫：REG_UNITS 恰为五项；已撤单位含仓储物流、智慧物联；海南山晋既不在已撤也不在注册单列
const REG = OU.REG_UNITS.slice().sort().join('|'), WANT = ['物资贸易总部', '贸易分公司', '集采分公司', '公司领导', '建投物贸用户'].sort().join('|');
ok(OU.REG_UNITS.length === 5 && REG === WANT, 'REG_UNITS 恰为五项：' + OU.REG_UNITS.join('、'));
// 问1085-03：去掉公司领导、建投物贸用户两个身份项后，注册可选的分公司恰为三家
ok(OU.REG_UNITS.filter(u => u !== '公司领导' && u !== '建投物贸用户').sort().join('|') === ['物资贸易总部', '贸易分公司', '集采分公司'].sort().join('|'), 'REG_UNITS 里的分公司恰为集采、贸易、本部三家');
['仓储物流分公司', '山西建投智慧物联科技有限公司', '电商分公司'].forEach(u => ok(OU.ORG_CANCELLED.indexOf(u) >= 0 && OU.isCancelledUnit(u) && OU.REG_UNITS.indexOf(u) < 0, u + ' 应在已撤单位、不在注册可选'));
['山晋国际贸易（海南）有限公司', '海南山晋'].forEach(u => ok(OU.ORG_CANCELLED.indexOf(u) < 0 && OU.REG_UNITS.indexOf(u) < 0 && OU.canonUnit(u) === '贸易分公司', u + ' 应是贸易分公司别名：不进已撤、不在注册单列、canonUnit 归一'));
ok(OU.ORG_UNITS.indexOf('仓储物流分公司') >= 0 && OU.ORG_UNITS.indexOf('山晋国际贸易（海南）有限公司') >= 0, 'ORG_UNITS 只增不删：旧名仍在表里');
ok(OU.canonUnit('集采分公司') === '集采分公司' && OU.canonUnit('') === '' && OU.canonUnit(undefined) === '', 'canonUnit 对正常名、空值原样');
// 镜像七份逐字一致（preflight 十二同判）
const MIR = ['miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/ai', 'cloudfunctions/settle', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail'];
const body = p => fs.readFileSync(path.join(ROOT, p, 'orgunits.js'), 'utf8');
MIR.forEach(p => ok(body(p) === body(MIR[0]), p + '/orgunits.js 与正本不一致'));
ok(body('cloudfunctions/aitrade/runtime').split('\n').slice(1).join('\n') === body(MIR[0]), 'aitrade/runtime/orgunits.js 与正本不一致');
console.log(fail ? '\n❌ d7578 共 ' + n + ' 项：不过 ' + fail : '\n✅ d7578 全部通过：' + n + ' 项' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
process.exit(fail ? 1 : 0);
