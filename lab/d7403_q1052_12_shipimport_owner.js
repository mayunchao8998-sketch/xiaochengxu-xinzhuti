// -*- coding: utf-8 -*-
// d7403 · 问1052-12：settle shipImport 货主归属矩阵（_csScope 对 shipImport 传空，归属全靠 shipOwnerAuth／okUnits）。
// 坐实：各岗位×单位×货主，该拒的一律在预检被拒（不占编号），该放的过预检；集采一律不给贸易人员，已注销单位、别单位一律拒。
// 反证：D7403_MUT=1 撤 okUnits 里贸易两账的「本部」；2 把 okUnits 误并入集采；3 撤已注销单位扣除。撤了必须红。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..'), MUT = Number(process.env.D7403_MUT || 0);
const FS = path.join(ROOT, 'cloudfunctions/settle/index.js'), BAK = fs.readFileSync(FS, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FS, BAK); });
function swap(a, b) { if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 50)); process.exit(2); } fs.writeFileSync(FS, BAK.replace(a, b)); }
if (MUT === 1) swap("(require('./twobooks.js').tradeTwo(meDoc) ? [require('./twobooks.js').HQ_UNIT] : [])", '([])');
if (MUT === 2) swap("(require('./twobooks.js').tradeTwo(meDoc) ? [require('./twobooks.js').HQ_UNIT] : [])", "(require('./twobooks.js').tradeTwo(meDoc) ? [require('./twobooks.js').HQ_UNIT, '集采分公司'] : [])");
if (MUT === 3) swap(" || require('./orgunits.js').ORG_CANCELLED.indexOf(wantOwner) >= 0) return { deny: true };", ") return { deny: true };");
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d7403】问1052-12 shipImport 货主归属矩阵' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const C = require('./v15chain'); const { S } = C;
  const stub = require('./stubs/wx-server-sdk.js');
  const settle = require('./load').load('cloudfunctions/settle/index.js'); const { as } = require('./load');
  const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
  const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test';
  S.users = [U('mt', 'purchase', { orgUnit: '贸易分公司' }), U('mtn', 'purchase', { orgUnit: '贸易分公司', unitStockSubmitUnits: ['集采分公司'] }), U('hq', 'purchase', { orgUnit: '物资贸易总部' }), U('cs', 'purchase', { orgUnit: '集采分公司' }),
    U('zl', 'purchase', { orgUnit: '仓储物流分公司' }), U('ad', 'admin', { orgUnit: '' }), U('dead', 'purchase', { orgUnit: '电商分公司' })];
  S.orders = []; S.oplogs = []; S.switches = []; S.reqResults = [];
  stub.downloadFile = async () => { throw new Error('桩：不读文件'); };
  const sc = (oid, ev) => { as(oid); return settle.main(Object.assign({ action: 'shipImport', fileID: 'cloud://cloud-test.bucket/settle/x.xlsx', _fv: 2, reqId: rid() }, ev)); };
  const REF = r => !!r && r.ok === false && /没有这个单位寄存货的导入权限|货源只能选本单位寄存/.test(String(r.msg || ''));
  // [岗位, 货主, 应拒?, 说明]
  const M = [
    ['o-mt', '', false, '贸易物采导自营'], ['o-mt', '贸易分公司', false, '贸易物采选贸易分公司＝自营'], ['o-mt', '物资贸易总部', false, '贸易物采导本部（问1025 两账）'],
    ['o-mt', '集采分公司', true, '贸易物采导集采（一律不给）'], ['o-mt', '仓储物流分公司', true, '贸易物采导别单位'], ['o-mt', '电商分公司', true, '贸易物采导已注销单位'],
    ['o-mtn', '集采分公司', false, '贸易物采被运维点名授权集采（对照）'],
    ['o-hq', '', true, '本部物采导自营'], ['o-hq', '集采分公司', true, '本部物采导集采'], ['o-hq', '物资贸易总部', false, '本部物采导本部'],
    ['o-cs', '', true, '集采物采导自营'], ['o-cs', '物资贸易总部', true, '集采物采导本部'], ['o-cs', '集采分公司', false, '集采物采导集采'],
    ['o-zl', '集采分公司', true, '别单位物采导集采'], ['o-zl', '物资贸易总部', true, '别单位物采导本部'], ['o-zl', '仓储物流分公司', true, '已撤单位（问1085）的物采导本单位寄存：一律拒'],
    ['o-ad', '集采分公司', false, '运维导集采'], ['o-ad', '电商分公司', true, '运维导已注销单位'],
    ['o-dead', '电商分公司', true, '已注销单位的人导本单位（单位已撤）']
  ];
  for (const [oid, own, want, tag] of M) {
    const before = (S.reqResults || []).length; const r = await sc(oid, { stockOwner: own });
    const ref = REF(r), noRec = (S.reqResults || []).length === before;
    ok(want ? (ref && noRec) : (!ref && !(r && r.ok === false && /权限/.test(String(r.msg || '')))), tag + '：' + (want ? '预检被拒且不占编号' : '过预检') + '（' + (r && (r.ok ? 'ok' : r.msg)) + '）');
  }
  console.log('\n结果：' + (bad ? '❌ 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '✅ 全部通过（' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
