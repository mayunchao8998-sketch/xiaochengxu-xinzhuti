// 问327 手动录入入库单：纯函数（折吨、盘螺判断、入参拼装），半屏组件和演练共用一份。
// 件数折吨只调 utils/specs.js 的 pieceTons，不在这里另抄一份对照表；盘螺判断只调 utils/speckey.js 的 isCoil。
const { pieceTons } = require('../../../../utils/specs.js');
const { isCoil } = require('../../../../utils/speckey.js');

// 界面三个胶囊：label 是界面字，owner 是落库的单位名（「本部」＝物资贸易总部）
const BU = require('../../../../utils/bookunits.js');
const OWNERS = [
  { label: '贸易分公司', owner: '贸易分公司' },
  { label: BU.CS, owner: BU.CS },
  { label: '物贸本部', owner: BU.HQ }
];

// 问1025／问1026：货主胶囊按岗位＋单位给——运维、公司领导档三个；贸易分公司其他岗位只给「贸易分公司」「本部」；
// 集采分公司的人只给「集采分公司」，本部的人只给「本部」；其他单位只给「贸易分公司」（自营）；没单位的老账号照旧三个。前端兜底，服务端仍是硬闸。
function ownersFor(me) {
  const u = String((me && me.orgUnit) || '');
  if (u === BU.CS) return OWNERS.filter(o => o.owner === BU.CS);
  if (u === BU.HQ) return OWNERS.filter(o => o.owner === BU.HQ);
  const bs = BU.booksFor(me);
  if (bs.indexOf(BU.CS) >= 0 || !u) return OWNERS.slice();
  if (bs.indexOf(BU.HQ) >= 0) return OWNERS.filter(o => o.owner !== BU.CS);
  return OWNERS.filter(o => o.owner === '贸易分公司');
}

// 吨数输入只留数字和一个小数点、最多 3 位
function cleanTons(v) {
  let s = String(v === undefined || v === null ? '' : v).replace(/[^0-9.]/g, '');
  const i = s.indexOf('.');
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '').slice(0, 3);
  return s;
}
function cleanPieces(v) { return String(v === undefined || v === null ? '' : v).replace(/[^0-9]/g, '').slice(0, 6); }

// 螺纹：件数折吨（3 位）；盘螺或没填件数：空串，让吨数留给人填
function tonsFrom(spec, pieces) {
  if (isCoil(spec)) return '';
  const t = pieceTons(spec, Number(pieces) || 0);
  return t > 0 ? t.toFixed(3) : '';
}

// 能不能存：货主、规格、车牌、吨数>0 都有
function canSave(f) {
  if (!f) return false;
  if (!f.owner) return false;
  if (!f.spec || !String(f.truck || '').trim()) return false;
  return Number(f.tons) > 0;
}

// 确认页数格：规格｜吨（吨 3 位）
function confirmRows(f) { return [{ spec: f.spec, tons: (Number(f.tons) || 0).toFixed(3) }]; }

// 拼成 addOrder 的入参：不带任何金额字段；盘螺不带件数；manualIn 标记走服务端新口径
function toOrder(f) {
  const coil = isCoil(f.spec);
  const w = Number(Number(f.tons).toFixed(3));
  return {
    mode: 'in', manualIn: true,
    truck: String(f.truck || '').trim(),
    party: String(f.party || '').trim(),
    warehouse: String(f.warehouse || '').trim(),
    stockOwner: f.owner,
    date: f.date,
    source: 'field',
    items: [{ spec: f.spec, pieces: coil ? 0 : (Number(f.pieces) || 0), weight: w }]
  };
}

module.exports = { OWNERS, ownersFor, cleanTons, cleanPieces, tonsFrom, canSave, confirmRows, toOrder, isCoil };
