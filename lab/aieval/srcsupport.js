// -*- coding: utf-8 -*-
// 问088 L054 出处支持度（只更严，不放宽现有判分）：回答里每个带出处的数格，其数值必须出现在它挂的出处行附近的工具原文里。
// 约定：run.raw.cells＝[{k, v, unit?}]，run.raw.csrc＝{ 格名: [{code, line, ...}] }，run.toolOut＝工具原文 JSON 字符串数组。
// 取证：在每个出处单号在工具原文里出现处，前后各 200 字内找这个数（吨／元原样，万元还原成元，去千分位，容差 0.0005）。
'use strict';
const R = require('../../cloudfunctions/ai/ragsrc.js');
const WIN = 200;
function windowsOf(code, outs) {
  const ws = [];
  (outs || []).forEach(t => {
    const s = String(t || ''); let at = s.indexOf(code);
    while (at >= 0) { ws.push(s.slice(Math.max(0, at - WIN), at + code.length + WIN)); at = s.indexOf(code, at + 1); }
  });
  return ws;
}
// 返回 { checked, bad:[{k, value, why}] }
function check(raw, toolOut) {
  const cells = (raw && raw.cells) || [], csrc = (raw && raw.csrc) || {};
  const bad = []; let checked = 0;
  cells.forEach(c => {
    const srcs = csrc[c.k];
    if (!Array.isArray(srcs) || !srcs.length) return;
    checked++;
    const unit = c.unit || (/万元/.test(c.k) ? '万元' : '');
    const texts = [].concat.apply([], srcs.map(s => windowsOf(String(s.code), toolOut)));
    if (!texts.length) { bad.push({ k: c.k, value: c.v, why: '出处单号在工具原文里找不到' }); return; }
    // 汇总格（sum／count）的数是多行合计，单行里没有：合计格改查「每个出处单号都在原文里」，上面已查；单值格才逐数核
    if (c.chk === 'sum' || c.chk === 'count') return;
    if (!R.supports({ value: c.v, unit: unit }, texts)) bad.push({ k: c.k, value: c.v, why: '数 ' + c.v + ' 不在它挂的出处行里' });
  });
  return { checked: checked, bad: bad };
}
module.exports = { check, windowsOf, WIN };
