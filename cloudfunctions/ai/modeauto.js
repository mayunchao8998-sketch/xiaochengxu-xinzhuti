// -*- coding: utf-8 -*-
// 问088 L342：不让用户先选「查数／研判／导出」，系统按问句自己判。判错有补救入口：modeAlts 给出「换成……」可选项，
// 前端以后带 asMode 重发，这里按 asMode 强制。只管后端判定与留痕；入口按钮的界面交审核出预览。
'use strict';
const MODES = ['查数', '研判', '导出'];
function classify(q, asMode, deps) {
  if (MODES.indexOf(asMode) >= 0) return { mode: asMode, forced: true };
  const s = String(q == null ? '' : q);
  const exportRe = (deps && deps.exportRe) || /导出|导成|表格|下载|[Ee]xcel|发我文件/;
  const slowRe = (deps && deps.slowRe) || /对比|比较|相比|为什么|为何|原因|怎么(会|回事)|分析|研判|复核/;
  if (exportRe.test(s)) return { mode: '导出', forced: false };
  if (slowRe.test(s)) return { mode: '研判', forced: false };
  return { mode: '查数', forced: false };
}
// 补救入口：当前判成什么，就给另外两种「换成……」
// 问168：带问句 q 时产出统一选项（点后按指定类型重答；opt.mode 随签名下发给服务端，不信客户端的 asMode）；不带 q 沿用旧签名（文字）
// 2026-10-31 问339：不再无条件附「另外两种」。带问句时按 info（{rows 最大表行数, text 回答正文, refused}）至多给一个、且有用才给：
//   导出＝回答确有多行明细（rows>=2）；研判＝回答里有两个以上可比的数且用户没问为什么。
//   打招呼、拒答、「暂不可算／看不了」、单个数的回答一律不给；问句已命中导出词或研判词（mode 非查数）不给反向。
//   返回形状不变（数组，元素同前，0 或 1 个）；调用方不再按「凑满 3 个」补。没传 info 当作无明细、不给。
const NOGO = /暂不可算|暂时不可算|看不了|查不了|没有权限|无权|读不全|还不能|不能查/;
const GREET = /^\s*(你好|您好|在吗|嗨|hi|hello|谢谢|好的|早上好|晚上好|下午好)[!！。.\s]*$/i;
function modeAlts(mode, q, info) {
  if (q == null) return MODES.filter(m => m !== mode).map(m => '换成' + m);   // 旧签名（文字），不带问句时保持原样
  const s = String(q).trim();
  if (!s || mode !== '查数' || !info || info.refused || GREET.test(s)) return [];
  const text = String(info.text || '');
  if (!text || NOGO.test(text)) return [];
  const mk = m => [{ t: '改成' + m, send: s, act: 'send', tone: 'mute', mode: m }];
  if ((info.rows | 0) >= 2) return mk('导出');
  const nums = (text.match(/\d+(?:\.\d+)?/g) || []).filter((x, i, a) => a.indexOf(x) === i);
  if (nums.length >= 2) return mk('研判');
  return [];
}
module.exports = { MODES, classify, modeAlts };
