// -*- coding: utf-8 -*-
// 问229：把云端 ailogs 导出（JSON，离线读）按「业务对象 × 维度」格子分类，数每格不满意信号。导出文件放草稿区，不进 git。
// 提问原句在 calls[0].prompt（入库前已 pii.maskText）；答案在 calls[末].output（部分行为空）；工具与参数在 toolArgs。
// 用法：node lab/ai_bank/ailogs_classify.js <ailogs_raw.json> [--json]
'use strict';
const fs = require('fs');
const f = process.argv[2];
if (!f) { console.error('用法：node ailogs_classify.js <导出.json>'); process.exit(2); }
const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
const rows = (raw.data || raw).filter(r => r && r.action === 'assistant');
const CUST = /[一-龥]{2,8}(?:商贸|贸易|物资|建材|钢贸|实业|钢铁|集团|有限公司|公司)/g;
const scrub = s => String(s || '').replace(CUST, '〔客户〕').replace(/1[3-9]\d{9}/g, '〔手机〕').replace(/[京津晋冀蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新][A-Z][A-Z0-9]{5,6}/g, '〔车牌〕')
  .replace(/[一-龥]{2,3}(?=(?:本月|上月|今天|昨天|十月份)?(?:出了|发了|卖了|的出库|的销售|名下|拉走))/g, '〔人〕').replace(/\d+(?:\.\d+)?\s*(?:万元|元|吨)/g, '〔数〕');
// 对象与维度由问句关键词判，判不出记「未定」；一行可落多格
const OBJ = [['出库', /出库|出了|发了|发货|直发|拉走|几车|卖了|销量|出货/], ['入库', /入库|进了|到货|进货|到了|采购/], ['库存', /库存|在库|现货|库龄|撑几天|货值/], ['价格/指导价', /价|行情|涨|跌|指导/],
  ['毛利', /毛利|利润|赚|亏|保本/], ['计划', /计划|审批|待办|草稿|提货/], ['预付/额度', /额度|预付|现金/], ['寄存货(三本账)', /寄存|代管|单位库/], ['周报', /周报|日报|汇报|经营/]];
const DIMS = [['时间·区间', /今年|至今|累计|以来|全年|到现在|从.{1,8}到|最近|近.{0,3}[天周月]|\d{4}-\d{2}.{0,3}至/], ['时间·某月', /[一二三四五六七八九十]{1,2}月|上月|上个月|本月/], ['时间·单日', /今天|昨天|前天|今日/],
  ['按谁·人名', /〔人〕/], ['按谁·客户', /〔客户〕|客户/], ['物·规格', /[ΦΦφ]?\d{1,2}[×x*]\d|螺纹|盘螺|规格|HRB/], ['出·排名', /排名|最多|前[三五十\d]|第一/], ['出·对比', /对比|比上|同比|环比|相比/], ['出·明细', /明细|逐|列出|哪几/]];
const SIG = r => {
  const c = r.calls || [], last = c.length ? String(c[c.length - 1].output || '') : '', first = c.length ? String(c[0].prompt || '') : '';
  const ta = r.toolArgs || [];
  const s = [];
  if (c.some(x => x.retry === true)) s.push('重试');
  if (r.refused) s.push('拒答');
  if (/查不了|查不到|没查到|未提供|不支持|还不能|做不到/.test(last)) s.push('说查不了');
  if (/(^|[^\d.])0(\.0+)?\s*(吨|车|张|笔)/.test(last)) s.push('答零');
  if ((r.unverified || []).length) s.push('核数未过');
  if (r.err) s.push('出错');
  if (r.fallback) s.push('兜底');
  if (r.bad) s.push('点踩');
  // 工具参数与问句错位：区间问句落到只收单日的工具、同一工具连调 3 次以上
  if (ta.some(t => t && t.args && /至/.test(String(t.args.date || '')))) s.push('区间塞单日参数');
  if (ta.length >= 3 && ta.every(t => t.tool === ta[0].tool)) s.push('同工具连调');
  return { s, first, last };
};
const cells = {}, tot = { rows: rows.length, withPrompt: 0, bad: 0 };
const sigCount = {};
rows.forEach(r => {
  const g = SIG(r); if (!g.first) return; tot.withPrompt++;
  g.s.forEach(x => sigCount[x] = (sigCount[x] || 0) + 1);
  if (!g.s.length) return; tot.bad++;
  const q = scrub(g.first);
  let os = OBJ.filter(o => o[1].test(q)).map(o => o[0]); if (!os.length) os = ['未定对象'];
  let ds = DIMS.filter(d => d[1].test(q)).map(d => d[0]); if ((r.calls || []).length > 0 && q.length <= 8 && !ds.length) ds = ['追问省略句']; if (!ds.length) ds = ['整体'];
  if (g.s.indexOf('区间塞单日参数') >= 0 && ds.indexOf('时间·区间') < 0) ds.push('时间·区间');
  os.forEach(o => ds.forEach(d => { const k = o + ' × ' + d; (cells[k] = cells[k] || { n: 0, sig: {}, samples: [] }); const c = cells[k]; c.n++; g.s.forEach(x => c.sig[x] = (c.sig[x] || 0) + 1); if (c.samples.length < 3 && c.samples.indexOf(q) < 0) c.samples.push(q.slice(0, 40)); }));
});
const list = Object.keys(cells).map(k => Object.assign({ cell: k }, cells[k])).sort((a, b) => b.n - a.n);
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify({ tot, sigCount, list }, null, 1)); process.exit(0); }
console.log('读入 assistant 行 ' + tot.rows + '，带原问句 ' + tot.withPrompt + '，有不满意信号 ' + tot.bad);
console.log('信号计数：' + Object.keys(sigCount).map(k => k + ' ' + sigCount[k]).join('，'));
console.log('| 格子 | 次数 | 占信号行 | 信号 | 脱敏样例 |\n|---|---|---|---|---|');
list.forEach(c => console.log('| ' + c.cell + ' | ' + c.n + ' | ' + (c.n * 100 / (tot.bad || 1)).toFixed(1) + '% | ' + Object.keys(c.sig).map(k => k + c.sig[k]).join(' ') + ' | ' + c.samples.join('；') + ' |'));
console.log('ailogs_classify 结束：格子 ' + list.length);
