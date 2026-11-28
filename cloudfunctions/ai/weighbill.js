// -*- coding: utf-8 -*-
// 问088 L090：磅单类单据（车牌、毛重、皮重、净重、时间），校验「毛重 − 皮重 ＝ 净重」。
// 只做后端（识别结构、校正、校验）；拍照入口与确认层的界面由审核另出预览。闻喜库不接 AI，pages/wxtask 不碰。
// 重量一律吨、三位小数；磅单若印的是公斤，模型按提示换算成吨再填（程序不猜单位，数量超范围置空进「没把握」）。
'use strict';
const KIND = {
  roles: ['keeper', 'purchase', 'admin'],
  title: '过磅单（磅单）',
  schema: '{"truck":"车牌","gross":毛重吨数,"tare":皮重吨数,"netWt":净重吨数,"time":"YYYY-MM-DD HH:mm"}'
};
// 追加到系统提示后的规则：重量单位、不许自己算净重
const RULE = '\n6. 磅单上重量单位若是公斤(kg)，换算成吨（除以 1000）；毛重、皮重、净重都只抄单据上印出来的数，净重不要自己用毛重减皮重算，没印填 null。';

const num = v => (v === null || v === undefined || v === '') ? null : (isFinite(Number(String(v).replace(/,/g, ''))) ? Number(String(v).replace(/,/g, '')) : null);
const kg = v => Math.round(v * 1000);   // 吨→公斤（整数比较，不受浮点尾巴影响）
const pad = n => ('0' + n).slice(-2);
// 时间：要真实存在的日期；带时分按 YYYY-MM-DD HH:mm，只有日期就只留日期（并由调用方标低置信）
function timeN(v) {
  const m = String(v || '').match(/(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})(?:\D{0,3}(\d{1,2})\s*[:：时]\s*(\d{1,2}))?/);
  if (!m) return { v: null, hasTime: false };
  const d = m[1] + '-' + pad(m[2]) + '-' + pad(m[3]), dt = new Date(d + 'T00:00:00Z');
  if (isNaN(dt) || dt.toISOString().slice(0, 10) !== d) return { v: null, hasTime: false };
  if (m[4] === undefined) return { v: d, hasTime: false };
  const hh = Number(m[4]), mi = Number(m[5]);
  if (hh > 23 || mi > 59) return { v: d, hasTime: false };
  return { v: d + ' ' + pad(hh) + ':' + pad(mi), hasTime: true };
}
const tonOk = x => x !== null && x > 0 && x < 100;   // 一车不会过 100 吨；超范围多半是单位印成了公斤

// 校正：o 为模型原始 JSON，mark(path, v) 把 null 记入低置信。返回固定结构
function normalize(o, mark) {
  o = o || {};
  const g = num(o.gross), t = num(o.tare), n = num(o.netWt);
  const tm = timeN(o.time);
  const out = {
    truck: mark('truck', o.truck ? String(o.truck).replace(/\s/g, '').toUpperCase() : null),
    gross: mark('gross', tonOk(g) ? Number(g.toFixed(3)) : null),
    tare: mark('tare', tonOk(t) ? Number(t.toFixed(3)) : null),
    netWt: mark('netWt', tonOk(n) ? Number(n.toFixed(3)) : null),
    time: mark('time', tm.v)
  };
  if (tm.v && !tm.hasTime) out.timeNoClock = true;   // 只有日期、没读到时分
  return out;
}
// 毛重−皮重＝净重（按公斤整数比，必须逐位相等）。三个数缺一个＝没法核，不算通过：noCheck；对不上＝netOk:false 且三格都标低置信。
// 净重必须大于 0（tonOk），所以毛重小于皮重的单据净重读不出来、进 noCheck。结果就地补到 out，并返回要并入 low 的路径
function check(out) {
  const low = [];
  if (!out) return low;
  const has = out.gross !== null && out.tare !== null && out.netWt !== null;
  out.noCheck = !has;
  out.netOk = has ? kg(out.gross) - kg(out.tare) === kg(out.netWt) : null;
  if (has && !out.netOk) {
    out.diffKg = kg(out.gross) - kg(out.tare) - kg(out.netWt);   // 差多少公斤（正＝按毛皮算比印的净重大）
    low.push('gross', 'tare', 'netWt');
  }
  return low;
}
module.exports = { KIND, RULE, normalize, check, timeN, tonOk };
