// d1900～d1909 共用（2026-10-16 E01 问 AI 一句话导出、E05 表格卡导出）。
// 在 d1870_common（api + export 已装、造数、读 xlsx）之上：①把 callFunction 桩扩成既能路由 api 也能路由 export（OPENID 沿用当前账号，同线上）；
// ②每次按需用 load({replace}) 装一份 ai 云函数，撤修反证就是换一段原文再装一份、套件必须变红。
const C = require('./d1870_common');
const L = require('./load');
const { load, stub, S, as } = L;
const { U, seed: seed0, sh, today, exFn, api } = C;
let badC = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) badC++; };
const done = (name) => { console.log(badC ? (name + ' ❌ ' + badC + ' 项不过') : (name + ' ✅ 全过')); process.exit(badC ? 1 : 0); };
// 贸易分公司领导（有单位范围的 boss）；贸易分公司业务丙名下再有一张已结算出库单 TH-G4
U.u = { _id: 'u', _openid: 'o-u', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' };
let exCur = exFn;
stub.callFunction = async (o) => {
  if (o && o.name === 'api') return { result: await api.main(o.data) };
  if (o && o.name === 'export') { const r = await exCur.main(o.data); return { result: r }; }
  return { result: {} };
};
const store = {};
const up0 = stub.uploadFile;
stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
const calls = [];                                    // export 被调的记录（演练里数「没调」用）
const rawStub = stub.callFunction;
stub.callFunction = async (o) => { if (o && o.name === 'export') calls.push(JSON.parse(JSON.stringify(o.data || {}))); return rawStub(o); };
function seed() {
  seed0();
  const d = (id, p) => Object.assign(S.orders.find(o => o._id === id), p);
  d('o1', { saleSettleStatus: 'settled' }); d('o2', { saleSettleStatus: 'settled' }); d('o3', { saleSettleStatus: 'settled' });
  S.users.push(Object.assign({}, U.u));
  S.orders.push({ _id: 'o4', code: 'TH-G4', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户丁', customerName: '客户丁', truck: '晋D44440', salesOpenid: 'o-e', salesManager: '业务丙', orgUnit: '贸易分公司',
    createTime: new Date(), totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', saleSettleStatus: 'settled', totalSale: 3300, items: [{ spec: C.SPEC, weight: 1, pieces: 7, salePrice: 3300, saleAmount: 3300, truck: '晋D44440' }], wenxiBills: [], logs: [] });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs'].forEach(c => { S[c] = []; });
  calls.length = 0;
}
// 装一份 ai 云函数；replace 是撤修用的 [{from,to}]
const mkAi = (replace) => load('cloudfunctions/ai/index.js', replace ? { replace } : undefined);
const mkAsst = (replace) => load('cloudfunctions/ai/assistant.js', replace ? { replace } : undefined);
const mkX = (replace) => load('cloudfunctions/ai/exportx.js', replace ? { replace } : undefined);
const setExport = (replace) => { exCur = replace ? load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace }) : exFn; };
const setExportReal = (replace) => { exCur = load('cloudfunctions/export/index.js', replace ? { replace } : undefined); };   // 不去掉正式报告开关那一行：测开关关着 / 开着
const XLSX = require('xlsx-js-style');
const exCall = async (data) => { try { return await exCur.main(data); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
const readFileSafe = (id) => { try { return readFile(id); } catch (e) { return ['读不出', String(e.message)]; } };
const badN = () => badC, resetBad = (b0) => { badC = b0; };
const readFile = (fileID) => { const wb = XLSX.read(store[String(fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };
module.exports = Object.assign({}, C, { ok, done, exCall, readFileSafe, badN, resetBad, readFile, store, seed, mkAi, mkAsst, mkX, setExport, setExportReal, calls, as, S, load, L });
