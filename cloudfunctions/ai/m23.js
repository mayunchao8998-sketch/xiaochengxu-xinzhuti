// -*- coding: utf-8 -*-
// 问088 10-23 批（记忆与上下文、查数模板、长稿）共用开关。来源 aiconfig/CONFIG.m23，整体不设就全关。
// remind 长对话硬规则提醒（L169）／clearTools 清旧工具结果（L170、L171）／keepTurns 压缩保留最近几轮（L184，2～8，不设用原值）
// rules 按问题类型加载规则段（L183）／shots 动态挑示范（L193）／qtpl 查数模板（L135、L139、L107）
// prefix 工具定义键序固定（L181）
// wide 开放问题先看全貌再聚焦（L107，被拦的问句多一步往返）
// draft2 长稿成文后评估一次（L114，多 1 次混元）／draft3 长稿草稿＋自查＋改写（L142，约 3 倍）／proof 交付附核对证据（L115）／checklist 周报取数清单（L113）
const KEYS = ['remind', 'clearTools', 'rules', 'shots', 'qtpl', 'draft2', 'draft3', 'proof', 'checklist', 'prefix', 'wide'];
function normalize(c) {
  const o = c && typeof c === 'object' ? c : {};
  const r = {};
  KEYS.forEach(k => { r[k] = o[k] === true; });
  const kt = Math.round(Number(o.keepTurns));
  r.keepTurns = kt >= 2 && kt <= 8 ? kt : 0;
  return r;
}
const on = (m23, k) => !!(m23 && m23[k] === true);
module.exports = { normalize, on, KEYS };
