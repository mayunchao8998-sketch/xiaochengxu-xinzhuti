// d7455 问1083-12（Z271079）：变化类工具的方向词由程序按符号出，全站一套词（涨／跌／持平），数写绝对值（不出「跌 −5」）；
//   updownFix 认同一套词；回答说的方向与来源相反的小句删；来源两个方向都有、或有持平的不拦。只更严。
//   反证：撤 dirT3 的符号判断、撤零＝持平、撤相反方向拦，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  sign: ['cloudfunctions/ai/insight.js', "(v > 0 ? '涨 ' : '跌 ')", "(v < 0 ? '涨 ' : '跌 ')"],
  zero: ['cloudfunctions/ai/insight.js', "Math.abs(v) < 0.0005 ? '持平'", "Math.abs(v) < -1 ? '持平'"],
  opp: ['cloudfunctions/ai/postfix.js', "if (sUp && !sDn && !sEq && DN_RE.test(tt))", "if (false && sUp && !sDn && !sEq && DN_RE.test(tt))"],
  opp2: ['cloudfunctions/ai/postfix.js', "if (sDn && !sUp && !sEq && UP_RE.test(tt))", "if (false && sDn && !sUp && !sEq && UP_RE.test(tt))"]
});
require('./load');
const IN = require('../cloudfunctions/ai/insight.js'), PF = require('../cloudfunctions/ai/postfix.js');
L.ok(IN.dirT3(36.25) === '涨 36.250 吨' && IN.dirT3(-5) === '跌 5.000 吨' && IN.dirT3(0) === '持平' && IN.dirT3(0.0001) === '持平', '1 方向词按符号出：正涨、负跌、零持平；数取绝对值');
L.ok(!/跌 [-−]|[-−]\d/.test(IN.dirT3(-5)), '2 不出「跌 −5」');
const src = '热卷：上期 10.000 吨，本期 15.000 吨，涨 5.000 吨（50.0%）。';
L.ok(/涨了 5 吨/.test(PF.updownFix('热卷涨了 5 吨。', src)), '3 方向相同：保留');
L.ok(!/跌了/.test(PF.updownFix('热卷出货跌了 5 吨，备货要小心。', src)), '4 来源只涨、回答说跌：该小句删');
L.ok(!/涨了/.test(PF.updownFix('螺纹涨了 3 吨，别的不变。', '螺纹：本期 5.000 吨，跌 3.000 吨（-37.5%）。')), '5 来源只跌、回答说涨：该小句删');
L.ok(/跌了/.test(PF.updownFix('螺纹跌了 3 吨。', '螺纹：跌 3.000 吨。热卷：涨 5.000 吨。')), '6 来源两个方向都有：不拦');
L.ok(/涨了/.test(PF.updownFix('热卷涨了 5 吨。', '热卷：持平，涨 0.000 吨；盘螺：跌 1.000 吨。')), '7 来源有持平、有两个方向：不拦');
L.ok(!/涨了/.test(PF.updownFix('热卷出货涨了 5 吨，本期 15.000 吨。', '热卷：上期 10.000 吨，本期 15.000 吨，变化 +5.000 吨。')), '8 来源没有方向词：照旧删（原硬拦不放宽）');
const ss = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/shipshift.js'), 'utf8');
L.ok(/IN\.dirT3\(x\.d\)/.test(ss) && !/x\.d > 0 \? '涨' : '跌'/.test(ss), '9 shipshift 变化句走程序出的方向词，不再手写 涨/跌 三元（零不再被写成跌）');
const ps = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/pricesim.js'), 'utf8');
L.ok(!/'降'/.test(ps), '10 pricesim 不再用「降」，全站只用涨／跌');
L.done(__filename, { sign: 1, zero: 1, opp: 1, opp2: 1 });
