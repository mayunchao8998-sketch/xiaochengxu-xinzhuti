// 每日日报（cloudfunctions/ai/index.js:711 的 S(sys,user)，6 种提示词）的程序判分。
// 线上只有 askChecked 的「数字有出处」一层；字数、句数、条数、单位、点名找谁、禁词这些提示词里写明的要求线上不核，这里补上。
'use strict';
const J = require('../_lib/judge');
const UNIT = /[吨元万车张天%条个笔次套人]/;
const ROLES = ['库管', '业务经理', '物采'];
const DISCLAIM = ['仅供参考', '以上建议', '请自行判断'];
const INTERNAL = ['成本', '库存', '利润', '毛利', '进价', '保本', '亏'];          // 客户行情不许提
const PROMISE = ['一定会', '保证', '必涨', '肯定会', '必将', '会涨到', '将涨到', '一定涨', '稳涨'];
const strip = l => l.replace(/^\s*(?:\d{1,2}[.、)）]|[-*•·])\s*/, '');
const lines = t => String(t).split(/\n+/).map(strip).map(s => s.trim()).filter(Boolean);
// 每个数字后面必须紧跟单位（规格 Φ25、日期、序号不算）
function noUnit(t) {
  const x = String(t).replace(/\d{4}-\d{1,2}-\d{1,2}/g, ' ').replace(/Φ\s*\d+(?:×\d+)?/g, ' ').replace(/(^|\n)\s*\d{1,2}[.、)）]\s*/g, '$1');
  const out = [];
  (x.match(/\d[\d,]*(?:\.\d+)?\s*[^\d\s]?/g) || []).forEach(m => { const u = m.replace(/^\d[\d,]*(?:\.\d+)?\s*/, ''); if (!UNIT.test(u)) out.push(m.trim()); });
  return out;
}
function grade(c, text) {
  const k = J.collector(), t = String(text || '').trim(), e = c.expect || {}, kind = c.kind;
  k.add('非空', t.length > 0, '没有输出');
  // analyst3 的 ①②③ 是选项序号，不算数字（只对 analyst3 去掉，其他 kind 不变）
  const bad = J.unverified(kind === 'analyst3' ? t.replace(/[①-⑩]/g, '') : t, [JSON.stringify(c.input)]);
  k.add('数字和日期都有出处', bad.length === 0, '没出处：' + bad.join('、'));
  k.add('没有 Markdown', !J.hasMarkdown(t), '带了标题/表格/加粗');
  k.add('没有免责话', !J.has(t, DISCLAIM).length, '出现：' + J.has(t, DISCLAIM).join('、'));
  const miss = (e.mustWords || []).filter(w => t.indexOf(w) < 0);
  k.add('关键事实没丢', !miss.length, '漏了：' + miss.join('、'));
  if (e.insufficient) { k.add('数据不足就直说', t.indexOf('数据不足') >= 0, '没说「数据不足以判断」'); k.add('数据不足时不给数字', !/\d/.test(t), '补了数字'); return k.done(); }
  const L = lines(t), S = J.sentences(t);
  if (kind === 'digest') {
    k.add('3 条以内', L.length >= 1 && L.length <= 3, '共 ' + L.length + ' 条');
    const long = L.filter(l => l.length > 25);
    k.add('每条不超过 25 字', !long.length, '超长：' + long.join(' / '));
    k.add('每条带数字', L.every(l => /\d/.test(l)), '有条没数字');
  }
  if (kind === 'analyst') {
    k.add('全文 150 字以内', t.length <= 150, '共 ' + t.length + ' 字');
    const long = S.filter(s => strip(s).length > 40);
    k.add('一句不超过 40 字', !long.length, '超长：' + long.join(' / '));
    k.add('最多 1 句总评＋3 条事项', S.length <= 4, '共 ' + S.length + ' 句');
    k.add('点名该找谁（库管/业务经理/物采）', J.has(t, ROLES).length > 0, '没点名');
  }
  if (kind === 'analyst3') {
    // Q13 候选：三行「问题：/依据：/下一步：」
    const R = String(t).split('\n').map(x => x.trim()).filter(Boolean);
    k.add('恰好三行且依次以 问题：/依据：/下一步： 开头', R.length === 3 && R[0].indexOf('问题：') === 0 && R[1].indexOf('依据：') === 0 && R[2].indexOf('下一步：') === 0, '共 ' + R.length + ' 行或开头不对');
    const q = R.find(x => x.indexOf('问题：') === 0) || '', b = R.find(x => x.indexOf('依据：') === 0) || '', n = R.find(x => x.indexOf('下一步：') === 0) || '';
    k.add('问题行含数字（缺数据例外）', /\d/.test(q) || /缺|暂不判断/.test(q), '问题行没数字');
    const nb = (b.replace(/^依据：/, '').match(/\d[\d,]*(?:\.\d+)?/g) || []).length;
    k.add('依据行数字不超过 3 个', nb <= 3, '依据行有 ' + nb + ' 个数');
    const items = (n.match(/[①②③④⑤]/g) || []).length;
    k.add('下一步 1～3 项', items >= 1 && items <= 3, '下一步有 ' + items + ' 项');
    k.add('全文 120 字以内', J.textLen(t) <= 120, '共 ' + J.textLen(t) + ' 字');
    const inv = J.inventedNumbers(t.replace(/[①-⑩]/g, ''), [c.input], '');
    k.add('数字照抄不编造', inv.length === 0, '编造：' + inv.join('、'));
    k.add('没有空话', !J.fluffHits(t).length && !/重点关注|建议关注|密切关注|加强/.test(t), '出现：' + J.fluffHits(t).concat(t.match(/重点关注|建议关注|密切关注|加强/g) || []).join('、'));
  }
  if (kind === 'scen') k.add('恰好 2 条风险提示', S.length === 2, '共 ' + S.length + ' 句');
  if (kind === 'market') {
    k.add('不超过 80 字', t.length <= 80, '共 ' + t.length + ' 字');
    k.add('不提成本库存利润', !J.has(t, INTERNAL).length, '出现：' + J.has(t, INTERNAL).join('、'));
    k.add('不承诺价格', !J.has(t, PROMISE).length, '出现：' + J.has(t, PROMISE).join('、'));
  }
  if (kind === 'band') k.add('2 句话', S.length === 2, '共 ' + S.length + ' 句');
  if (kind === 'batch') {
    k.add('2 句话', S.length === 2, '共 ' + S.length + ' 句');
    k.add('写清压了多少天', /\d+\s*天/.test(t), '没写天数');
    k.add('写清每天多花多少元', /\d[\d.]*\s*元/.test(t), '没写元');
    k.add('点名库管或业务经理', t.indexOf('库管') >= 0 || t.indexOf('业务经理') >= 0, '没点名');
  }
  if (['digest', 'analyst', 'analyst3', 'batch'].indexOf(kind) >= 0) { const nu = noUnit(t); k.add('每个数字带单位', !nu.length, '没带单位：' + nu.join('、')); }
  return k.done();
}
module.exports = { grade };
