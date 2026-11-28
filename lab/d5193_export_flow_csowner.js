// d5193 · 2026-11-01 两审越权②：export 的 flow 对集采、本部四岗只取 stockOwner＝本单位的行（同 api ownedByCsu）
//   样本：集采寄存出库／入库、自营出入库、天津出库、本部寄存出库。库管、物采、领导导出都不得出现自营、天津、本部的行，本单位寄存行仍在。
//   反证：--bug 把过滤换回旧的「只排除寄存」→ 必须有断言变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5193_export_flow_csowner.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0;
let n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const BUG = process.argv.indexOf('--bug') >= 0;
const NEW = "orders = orders.filter(function (o) { return csOwner ? !!o && o.stockOwner === csOwner : !(o && o.stockOwner); });";
const OLD = "orders = orders.filter(function (o) { return !(o && o.stockOwner); });";
const CS = '集采分公司', SPEC = 'Φ20×12000', Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-03-02';
const mk = (id, mode, x) => Object.assign({ _id: id, code: id, mode, date: D, voided: false, party: '甲方', createTime: new Date(), photos: [], payStatus: 'unpaid', totalWeight: 5, items: [{ spec: SPEC, weight: 5, pieces: 0, settled: true, costPrice: 3000, costAmount: 15000 }] }, x);
const seed = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'k', _openid: 'o-k', name: 'k', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: CS }, { _id: 'p', _openid: 'o-p', name: 'p', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: CS },
    { _id: 'b', _openid: 'o-b', name: 'b', role: 'boss', status: 'active', phoneVerified: true, orgUnit: CS }];
  S.orders = [mk('CS_OUT', 'out', { stockOwner: CS, orgUnit: '', wxStatus: 'done', party: '集采客户丙' }), mk('CS_IN', 'in', { stockOwner: CS, orgUnit: CS, party: '集采供应商' }),
    mk('SELF_OUT', 'out', { orgUnit: '公司领导', party: '自营秘密客户甲' }), mk('SELF_IN', 'in', { orgUnit: '公司领导', party: '自营供应商丁' }), mk('TJ_OUT', 'out', { orgUnit: '天津分公司', party: '天津客户乙' }),
    mk('HD_OUT', 'out', { stockOwner: '物资贸易总部', orgUnit: '', wxStatus: 'done', party: '别家寄存客户' })];
  S.prices = []; S.plans = []; S.diff_cases = []; S.exports = []; S.oplogs = []; S.counters = []; S.millstock = []; };
(async () => {
  console.log('\n【d5193】导出流水：集采四岗只取本单位寄存单' + (BUG ? '（--bug 撤修）' : ''));
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, BUG ? { replace: [{ from: NEW, to: OLD }, { from: 'if (unitScope && !csOwner) orders', to: 'if (unitScope) orders' }] } : {}));
  for (const who of [['o-k', '库管'], ['o-p', '物采'], ['o-b', '领导']]) {
    seed(); as(who[0]);
    const r = await mod.main({ type: 'flow', start: Y + '-03-01', end: D });
    if (!r || !r.ok) { ok(false, who[1] + ' 出表失败：' + ((r && r.msg) || '')); continue; }
    const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
    const txt = JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }));
    ok(!/自营秘密客户甲|自营供应商丁|天津客户乙|别家寄存客户/.test(txt), who[1] + ' 表里没有自营、别家单位、别的寄存单位的行');
    ok(who[0] === 'o-p' ? /集采供应商/.test(txt) : /集采客户丙|集采供应商/.test(txt), who[1] + ' 表里仍有本单位寄存单的行');
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
