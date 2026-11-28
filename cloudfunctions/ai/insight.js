// 2026-10-19 问088 业务场景 L408／L412／L417 共用的只读小件（不读库、不调模型）：岗位闸、吨与万元的格式、出货行的取法
//   只陈述已发生的事实；外因由人补，不编。金额只出万元三位，吨只出三位。
'use strict';
const data = require('./data.js');
const { normSpec } = require('./specs.js');

const t3 = n => Number(n || 0).toFixed(3);
const w3 = n => (Number(n || 0) / 10000).toFixed(3);   // 元 → 万元三位
const pct1 = n => (Math.round(Number(n || 0) * 1000) / 10).toFixed(1) + '%';
const sg3 = n => (Number(n) > 0 ? '+' : '') + t3(n);
// 问1083-12 Z271079：方向词由程序按符号出，全站一套词（涨／跌／持平），数写绝对值，不出「跌 −5」；零＝持平，不写涨跌
const dirT3 = n => { const v = Number(n || 0); return Math.abs(v) < 0.0005 ? '持平' : (v > 0 ? '涨 ' : '跌 ') + t3(Math.abs(v)) + ' 吨'; };

// 岗位闸：只认名单里的岗位；领导里只认公司领导和贸易分公司领导（其余分公司、科室领导的口径要整周整月吸附，这类事实工具不给）
function gate(me, roles, label) {
  const ok = !!me && roles.indexOf(me.role) >= 0 && !(me.role === 'boss' && data.unitScope(me));
  return ok ? null : { text: '这一项（' + label + '）您看不了。', table: [], refused: true };
}

const isShip = o => !!o && o.voided !== true && !o.stockOwner && (o.mode === 'out' || o.mode === 'direct');
// 出库＋直发的明细行：更正单本身的吨数是负数，原样并入
function shipLines(os, a, b, specKeyOf) {
  const rows = [];
  (os || []).forEach(o => {
    if (!isShip(o)) return;
    const dt = String(o.date || '');
    if (dt < a || dt > b) return;
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0); if (!w) return;
      const sp = normSpec(it.spec);
      if (specKeyOf && !specKeyOf(sp)) return;
      rows.push({ o: o, date: dt, spec: sp, w: w, direct: o.mode === 'direct' });
    });
  });
  return rows;
}
function addMonths(ym, n) {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
  return yy + '-' + String(mm + 1).padStart(2, '0');
}
module.exports = { t3, w3, pct1, sg3, dirT3, gate, isShip, shipLines, addMonths };
