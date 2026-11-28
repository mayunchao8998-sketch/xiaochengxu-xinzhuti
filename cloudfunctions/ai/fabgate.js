// -*- coding: utf-8 -*-
// 问219-6／217-3：编造归因的程序硬拦。回答里把「查不到」归咎于入口没找对、系统升级、请联系管理员、权限问题，却没有任何工具结果为据 → 整句撤掉，换成程序查到的真原因。
// 与 claimcheck 同接线位置，纯程序、不调模型。有据＝工具结果里本来就有这类话（权限被拒的 refused、工具自己的「无权限」文本）。
'use strict';
const FAB = /入口(?:没|不|找不|选错|搞错|不对)[^，。；！？\n]{0,6}|(?:系统|服务|平台|数据)(?:正在|暂时|目前)?(?:升级|维护|故障|异常|不可用)[^，。；！？\n]{0,8}|请(?:您)?联系(?:一下)?(?:管理员|运维|技术|开发)[^，。；！？\n]{0,8}|(?:可能|应该|大概)是?权限(?:不足|问题|没开|未开)[^，。；！？\n]{0,8}/;
const SENT = /[^。！？!?；;\n]+[。！？!?；;]?/g;
const basisOf = outs => (outs || []).map(o => (o && o.result ? JSON.stringify(o.result) : '') + (o && o.denied ? 'DENIED' : '')).join('\n');
const grounded = (hit, basis) => {
  if (/权限/.test(hit)) return /无权限|refused|只能查自己|DENIED|不能查/.test(basis);
  return basis.indexOf(hit.replace(/[，。；！？].*$/, '').slice(0, 4)) >= 0;
};
// 真原因：优先用工具自己的话（含缺口说明、无此人、无权限），其次按「没查到」的事实说
function realCause(outs) {
  const rs = (outs || []).map(o => o && o.result).filter(r => r && typeof r.text === 'string' && r.text);
  const t = rs.length ? rs[rs.length - 1].text : '';
  return t ? t.replace(/\s+$/, '') : '这次没有查到可核对的数据，原因我没法确定，不乱猜。';
}
function retract(text, outs, q) {
  const t = String(text || '');
  if (!FAB.test(t)) return { text: t, n: 0, hit: [] };
  const basis = basisOf(outs), hit = [];
  const kept = (t.match(SENT) || []).filter(s => { const m = FAB.exec(s); if (!m) return true; if (grounded(m[0], basis)) return true; hit.push(m[0]); return false; });
  if (!hit.length) return { text: t, n: 0, hit: [] };
  const rest = kept.join('').trim();
  const cause = realCause(outs);
  return { text: rest && rest.indexOf(cause.slice(0, 12)) >= 0 ? rest : (rest ? rest + '\n' : '') + cause, n: hit.length, hit: hit };
}
module.exports = { retract, FAB, realCause };
