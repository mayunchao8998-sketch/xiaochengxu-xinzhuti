// -*- coding: utf-8 -*-
// d6320 问808 库存页：库龄分档标签缩短且单位进组标题、额度只留一处、出处去「加权」、浮亏卡只浮亏上色、合计口径不变。
// 每项带撤修反证：把改动的原文换回旧样，同一判据必须变红。只用演示数。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const W = rd('miniprogram/pages/inventory/index.wxml'), J = rd('miniprogram/pages/inventory/index.js'), SW = rd('miniprogram/pages/stock/index.wxml');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
// 判据（输入原文，返回逐项布尔）
const chk = (w, j, sw) => {
  const x = strip(w);
  const age = x.slice(x.indexOf('class="n19card"'), x.indexOf('class="shortblk"'));
  const cap = x.slice(x.indexOf('<block wx:if="{{!kw && cap}}">'), x.indexOf('class="sortrow"'));
  return {
    ageTitle: age.indexOf('在库吨数（吨）') > 0 && age.indexOf('货值（万元）') > 0,
    ageShort: age.indexOf('{{item.k}}（吨）') < 0 && age.indexOf('货值（万元）</text>') < 0 && age.indexOf('{{item.k}}货值') < 0 && /<text class="agk cd cd-age\{\{index \+ 1\}\}">\{\{item\.k\}\}<\/text>/.test(age),
    ageNoLine: !/agrid2/.test(x),
    capUnit: x.indexOf('可用额度<text wx:if="{{!cap.unavailable}}">（万元）</text>') > 0 && cap.indexOf('存货占用（万元）') > 0 && cap.indexOf('直发未回款（万元）') > 0,
    capOnce: cap.indexOf('已预付') < 0 && cap.indexOf('cap.usedWan') < 0 && cap.indexOf('cap.limitWan') < 0 && (cap.match(/cap\.leftWan/g) || []).length === 1 && (cap.match(/已使用/g) || []).length === 1,
    noJiaquan: sw.indexOf('加权') < 0 && sw.indexOf('平均压（天）') > 0,
    totalReal: /tW \+= real;/.test(j) && /tPos > 0\.0005/.test(j),
    ageOnlyPos: /ageW\[bi\] \+= t;/.test(j) && /\(n19On && !n19P && tPos > 0\.0005\)/.test(j)
  };
};
const R = chk(W, J, SW);
Object.keys(R).forEach(k => ok(R[k] === true, '现状 ' + k));
// 反证：撤回修法（换回旧原文）后对应项必须变红
const rev = (name, w, j, sw) => ok(chk(w, j, sw)[name] === false, '反证 ' + name + '：撤修后变红');
rev('ageShort', W.replace('<text class="agk cd cd-age{{index + 1}}">{{item.k}}</text><text class="agv">{{item.w}}', '<text class="agk cd cd-age{{index + 1}}">{{item.k}}（吨）</text><text class="agv">{{item.w}}'), J, SW);
rev('ageTitle', W.replace('在库吨数（吨）', '在库吨数'), J, SW);
rev('capOnce', W.replace('<view class="cgc" wx:if="{{cap.hasDirect}}">', '<view class="cgc"><text class="cgk">已预付</text></view><view class="cgc" wx:if="{{cap.hasDirect}}">'), J, SW);
rev('capUnit', W.replace('存货占用（万元）', '存货占用'), J, SW);
rev('noJiaquan', W, J, SW.replace('平均压（天）', '加权压（天）'));
rev('totalReal', W, J.replace('tW += real;', 'tW += bal;'), SW);
rev('ageOnlyPos', W, J.replace('ageW[bi] += t;', 'ageW[bi] += t + 0;/*x*/ ageW[0] += 0;').replace('tPos > 0.0005) ? AGE_K', 'tW > 0.0005) ? AGE_K').replace('(n19On && !n19P && tPos > 0.0005)', '(n19On && !n19P && tW > 0.0005)'), SW);
// 出处与浮亏卡：真跑 qLeadStrip
const C = require('./q141_lead_common');
(async () => {
  const api = C.load('cloudfunctions/api/index.js');
  C.seed([C.IN('RK-A', C.ago(30), 10, 3600), C.IN('RK-B', C.ago(29), 10, 3800)], [C.PRICE(C.ago(1), 103, 3400)]);
  const r = await C.strips(api, 'o-b', 'inventory'), s = C.strip(r, '141-06');
  const neg = s ? s.cells.filter(c => c.cls === 'neg').map(c => c.l).join('|') : '';
  ok(!!s && s.cells[0].cls === '' && s.cells[1].cls === '' && neg === '每吨浮亏（元）|合计浮亏（元）', '浮亏卡：挂牌、成本墨色，只两个浮亏数格上色：' + neg);
  ok(!!s && s.label.indexOf('加权') < 0 && /先进先出/.test(s.label), '浮亏卡出处无「加权」：' + (s && s.label));
  const lsM = C.load('cloudfunctions/api/leadstrip.js', { replace: [{ from: "'，先进先出')", to: "'，先进先出加权')" }] });
  ok(lsM.below({ specs: [{ specKey: 'k', markFen: 300000, layers: [{ leftMilli: 1000, leftFen: 350000, code: 'A' }] }] }, {})[0].label.indexOf('加权') >= 0, '反证：出处加回「加权」则判据变红');
  console.log(bad ? '\n❌ d6320 有 ' + bad + ' 项红（共 ' + n + ' 条断言）' : '\n✅ d6320 全绿（共 ' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
