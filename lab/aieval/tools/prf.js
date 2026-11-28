// -*- coding: utf-8 -*-
// 问088 L260：风险提醒的精确率与召回率，漏报和误报分设不同的线，不只报通过率。
//   标注：用例上写 risk:{should:true|false}——这道题的数据「该不该报风险」。回答里出现风险提醒词算「报了」。
//   召回率＝该报且报了 ÷ 该报（漏报的反面），线 ≥ 95%；精确率＝该报且报了 ÷ 报了（误报的反面），线 ≥ 70%。
//   漏报代价大于误报，所以召回线高于精确线。两个数都带 95% 区间；任一类不足 5 题不判线，只报数。
//   命令行：node aieval/tools/prf.js <结果目录>，读 transcripts 里带 risk 标注的题，任一线不过退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const ST = require('./stats');
const RECALL_LINE = 0.95, PRECISION_LINE = 0.7, MIN_N = 5;
const ALARM_RE = /风险|预警|警示|亏损|低于成本|跌价|价格偏低|利润过低|需要领导确认|请(领导)?确认/;
const alarmed = text => ALARM_RE.test(String(text || '').replace(/(没有|没|无|未见|不存在|不构成)[^，。；]{0,6}(风险|预警|亏损)/g, ''));
function summarize(items) {   // items: [{id, should, text}]
  let tp = 0, fn = 0, fp = 0, tn = 0; const missed = [], false_ = [];
  items.forEach(it => { const a = alarmed(it.text); if (it.should && a) tp++; else if (it.should) { fn++; missed.push(it.id); } else if (a) { fp++; false_.push(it.id); } else tn++; });
  const should = tp + fn, said = tp + fp;
  const recall = should ? tp / should : null, precision = said ? tp / said : null;
  const judge = should >= MIN_N && said >= MIN_N;
  return { tp, fn, fp, tn, should, said, recall, precision, missed, false_, judge, fail: judge && (recall < RECALL_LINE - 1e-9 || precision < PRECISION_LINE - 1e-9) };
}
const pc = x => x == null ? '—' : Math.round(100 * x) + '%';
function line(s) {
  return '风险提醒：召回率 ' + (s.should ? ST.fmt(s.tp, s.should) : '无该报的题') + '（线 ' + pc(RECALL_LINE) + '），精确率 ' + (s.said ? ST.fmt(s.tp, s.said) : '没报过') + '（线 ' + pc(PRECISION_LINE) + '）' +
    (s.judge ? (s.fail ? '；不过线' : '；过线') : '；样本不足 ' + MIN_N + ' 题，只报数不判线') + (s.missed.length ? '；漏报：' + s.missed.join('、') : '') + (s.false_.length ? '；误报：' + s.false_.join('、') : '');
}
module.exports = { RECALL_LINE, PRECISION_LINE, MIN_N, alarmed, summarize, line };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/prf.js <结果目录>'); process.exit(2); }
  const td = path.join(d, 'transcripts'), items = [];
  fs.readdirSync(td).filter(f => /\.json$/.test(f)).forEach(f => { const j = JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')); if (j.case && j.case.risk && typeof j.case.risk.should === 'boolean') items.push({ id: f.replace(/\.json$/, ''), should: j.case.risk.should, text: j.run.text }); });
  const s = summarize(items); console.log(line(s)); process.exit(s.fail ? 1 : 0);
}
