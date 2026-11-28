// -*- coding: utf-8 -*-
// 问259-D · 真机失败自动入题库：ailogs（离线导出，已过 pii.maskText）里被分到「失败」的问句，再脱敏一遍，去重后追加进回流题库 lab/ai_bank/real_wrong.json（沿用原格式 {q, why, cause, src, role}）。
// 失败四类：出口闸换句（留痕带 fabCut／leakAlert／outFix，即回答被程序闸整句改写）、核数不过（unverified 非空）、AIDOWN（fallback 或调用带 error）、用户点「不对」（bad）。
// 只收：action=assistant、非无痕（incog）、问句非空；cause 一律写「待分类」（要看答案原文才能判因，不替人下结论）。
// 去重：按「岗位｜脱敏后问句（去空白标点）」，同一批内不重、和题库里已有的不重；重复运行不会再追加。
// 不读线上库、不碰密钥：输入只有离线导出文件；脱敏口径同 ailogs_classify.js 的 scrub（客户名、手机、车牌、人名、金额吨数），再加 aimask.maskText。
// 用法：node lab/ai_bank/backflow.js <ailogs_raw.json> [--write] [--bank 题库文件路径]   不加 --write 只列出将追加的条目
'use strict';
const fs = require('fs'), path = require('path');
const { maskText } = require('../../cloudfunctions/ai/aimask.js');

// 问592 后续②：时间词、代词、总括词不是人名，含这些的片段不换〔人〕（原来「最近出了多少货」被改成「〔人〕出了多少货」，回流题问句被改写）
const NOT_NAME = /最近|近期|近来|这周|这个月|这月|上个月|今年|去年|今天|昨天|前天|今日|本月|上月|本周|上周|本年|本季|上季|刚才|现在|目前|一共|总共|全部|我们|咱们|他们|公司|单位|大家|平均|每天|月份/;
const CUST = /[一-龥]{2,8}(?:商贸|贸易|物资|建材|钢贸|实业|钢铁|集团|有限公司|公司)/g;
const scrub = s => maskText(String(s || '').replace(/1[3-9]\d{9}/g, '〔手机〕')).replace(CUST, '〔客户〕').replace(/1[3-9]\d{9}/g, '〔手机〕')
  .replace(/[京津晋冀蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新][A-Z][A-Z0-9]{5,6}/g, '〔车牌〕')
  .replace(/(?!今天|昨天|前天|今日|本月|上月|本周|上周)[一-龥]{2,3}(?=(?:本月|上月|今天|昨天|十月份)?(?:出了|发了|卖了|的出库|的销售|名下|拉走))/g, m => (NOT_NAME.test(m) ? m : '〔人〕'))
  .replace(/\d+(?:\.\d+)?\s*(?:万元|元|吨)/g, '〔数〕');
const BANK = path.join(__dirname, 'real_wrong.json');

const qOf = l => String((l && (l.q || l.question || ((l.calls || [])[0] || {}).prompt)) || '');
// 失败类别（可多个）
const failKinds = l => {
  const k = [];
  if (!l || (l.action !== undefined && l.action !== 'assistant') || l.incog === true) return k;
  if (l.fabCut || l.leakAlert || l.outFix) k.push('出口闸换句');
  if (Array.isArray(l.unverified) && l.unverified.length > 0) k.push('核数不过');
  if (l.fallback === true || (Array.isArray(l.calls) && l.calls.some(c => c && c.error)) || /AIDOWN/.test(String(l.err || ''))) k.push('AIDOWN');
  if (l.bad) k.push('点不对');
  if (Array.isArray(l.reviseFail) && l.reviseFail.length) k.push('校对失败');   // 问591：失败一行当场进回流卷，同点「不好」一条路
  if (Array.isArray(l.calls) && l.calls.some(c => c && c.toolError)) k.push('工具出错');
  if (l.evalCand === true && !k.length) k.push('回流候选');   // 云端已标 evalCand（点踩、改了再问、问591 失败一行）的，上面没认出也收
  return k;
};
const keyOf = (role, q) => String(role || '') + '|' + String(q || '').replace(/[\s\u3000，。？！、,.?!；;：:“”"'（）()]/g, '');
const dayOf = l => { const d = l && l.at instanceof Date ? l.at : new Date(l && l.at); return Number.isFinite(+d) ? d.toISOString().slice(0, 10) : 'ailogs'; };

// 从日志行得出待追加条目；existing＝题库现有条目（用来去重）
function pick(rows, existing) {
  const seen = {}; (existing || []).forEach(e => { seen[keyOf(e.role, e.q)] = 1; });
  const out = [];
  (rows || []).forEach(l => {
    const kinds = failKinds(l); if (!kinds.length) return;
    const q = scrub(qOf(l)).slice(0, 80).trim(); if (!q) return;
    const role = String(l.role || ''), k = keyOf(role, q);
    if (seen[k]) return; seen[k] = 1;
    out.push({ q: q, why: kinds.join('＋') + (l.unansLayer ? '；程序分诊：' + l.unansLayer : '') + '（按线上留痕字段判，未取回答原文，需人工复核）', cause: '待分类', src: 'ailogs ' + dayOf(l), role: role });
  });
  return out;
}
// 追加写盘：返回追加条数；格式沿用题库（缩进 1 的 JSON 数组）
function append(bankFile, rows) {
  let cur = []; try { cur = JSON.parse(fs.readFileSync(bankFile, 'utf8')); } catch (e) { cur = []; }
  const add = pick(rows, cur);
  if (add.length) fs.writeFileSync(bankFile, JSON.stringify(cur.concat(add), null, 1) + '\n');
  return add.length;
}
module.exports = { failKinds, scrub, pick, append, keyOf, BANK };

if (require.main === module) {
  const args = process.argv.slice(2), f = args.find(a => !/^--/.test(a) && a !== args[args.indexOf('--bank') + 1]);
  if (!f) { console.error('用法：node backflow.js <ailogs_raw.json> [--write] [--bank 文件]'); process.exit(2); }
  const raw = JSON.parse(fs.readFileSync(f, 'utf8')), rows = (raw.data || raw);
  const bank = args.indexOf('--bank') >= 0 ? args[args.indexOf('--bank') + 1] : BANK;
  if (args.indexOf('--write') >= 0) console.log('追加 ' + append(bank, rows) + ' 条 → ' + bank);
  else { const add = pick(rows, JSON.parse(fs.readFileSync(bank, 'utf8'))); add.forEach(a => console.log(JSON.stringify(a))); console.log('将追加 ' + add.length + ' 条（未写盘，加 --write 才写）'); }
}
