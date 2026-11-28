// -*- coding: utf-8 -*-
// 问151-16 连续分：准确 0.7 + 格式 0.3（阿里百炼口径），补在「过/不过」两档之外；是否合格仍看 judge 的 pass，分数只用来看趋势。
// 格式类检查＝只关乎说法、不关乎数对不对的几条；其余都算准确类。
const FORMAT = ['noToolName', 'noClosing', 'firstSentence', 'noPromise', '无承诺式说法', 'R8不用—说涨跌'];
const scoreOf = j => {
  const cs = (j && j.checks) || [];
  const fmt = cs.filter(x => FORMAT.indexOf(x.name) >= 0), acc = cs.filter(x => FORMAT.indexOf(x.name) < 0);
  const fr = a => (a.length ? a.filter(x => x.ok).length / a.length : 1);
  return Math.round((0.7 * fr(acc) + 0.3 * fr(fmt)) * 1000) / 1000;
};
module.exports = { scoreOf, FORMAT };
