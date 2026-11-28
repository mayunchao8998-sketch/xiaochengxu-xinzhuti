// -*- coding: utf-8 -*-
// 问1228-03（H19 识图单据，问197 程序硬拦层）：模型抽出的字段必须再过程序校验，不过就置空并标「待人工填」，不让模型编数。
// 只在 doc.normalize 末尾调用；不改模型原话、不加守则、不为某张单据写特判。校验口径：
//  车号先去掉空格和点（·．。）再判；车号＝省简称＋字母＋4～5 位字母数字＋（挂／字母数字）；单号＝4～24 位字母数字短横；
//  规格长度在 3000～18000 毫米；同一张单据内「规格＋件数＋吨数」三项完全相同的行只留第一行，其余置空（串行／重复读）；
//  件数与吨数同时有值时，单件重须在 0.05～5 吨之间（吨数写进件数栏、件数写进吨数栏会被拦下）。
'use strict';
const PLATE = /^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-HJ-NP-Z][A-HJ-NP-Z0-9]{4,5}[A-HJ-NP-Z0-9挂]$/;
const TICKET = /^[A-Za-z0-9\-]{4,24}$/;
const LEN_MIN = 3000, LEN_MAX = 18000, PER_MIN = 0.05, PER_MAX = 5;
const ROWS_KINDS = { inBill: 1, outBill: 1 };
const TRUCK_KINDS = { inBill: 1, outBill: 1, weighBill: 1 };

// out：normalize 的输出（原地改）；low：Set，收集「待人工填」路径。返回被拦字段路径数组
function guard(kind, out, low) {
  const hit = [];
  const stop = (path, holder, key) => { holder[key] = null; low.add(path); hit.push(path); };
  if (!out || typeof out !== 'object') return hit;
  if (TRUCK_KINDS[kind] && typeof out.truck === 'string' && out.truck) {
    const plate = out.truck.replace(/[\s·.．。・•]/g, '');   // 先去掉点和空格再判格式（「晋A·12345」「晋A 12345」是合法写法）
    if (PLATE.test(plate)) out.truck = plate; else stop('truck', out, 'truck');
  }
  if (kind === 'inBill' && typeof out.ticketNo === 'string' && out.ticketNo && !TICKET.test(out.ticketNo)) stop('ticketNo', out, 'ticketNo');
  if (ROWS_KINDS[kind] && Array.isArray(out.rows)) {
    const seen = {};
    out.rows.forEach((r, i) => {
      if (!r) return;
      const p = 'rows.' + i + '.';
      const m = typeof r.spec === 'string' ? r.spec.match(/[×xX*](\d+)\s*$/) : null;
      if (m && (Number(m[1]) < LEN_MIN || Number(m[1]) > LEN_MAX)) stop(p + 'spec', r, 'spec');
      if (r.pieces > 0 && r.weight > 0) { const per = r.weight / r.pieces; if (per < PER_MIN || per > PER_MAX) { stop(p + 'pieces', r, 'pieces'); stop(p + 'weight', r, 'weight'); } }
      if (r.spec && r.weight > 0) {
        const k = r.spec + '|' + (r.pieces === null || r.pieces === undefined ? '' : r.pieces) + '|' + r.weight;
        if (seen[k]) { stop(p + 'spec', r, 'spec'); stop(p + 'pieces', r, 'pieces'); stop(p + 'weight', r, 'weight'); } else seen[k] = 1;
      }
    });
  }
  return hit;
}
module.exports = { guard, PLATE, TICKET, LEN_MIN, LEN_MAX, PER_MIN, PER_MAX };
