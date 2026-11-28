// -*- coding: utf-8 -*-
// 问1093-14（问916）：「山晋智能体」名称里的「山晋」两字染彩色渐变，全站名称出现点一致；渐变取问700 落地值，无发光无描边；原生导航栏标题不改。
// 反证 MUT=1：去掉一处染色／换渐变色，应变红。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram') + '/';
const MUT = process.env.MUT === '1';
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
console.log('【d7935】问1093-14 「山晋」彩色字全站' + (MUT ? '（反证）' : ''));
const rd = f => { let s = fs.readFileSync(R + f, 'utf8'); if (MUT && /\.wxml$/.test(f) && f.indexOf('detail') >= 0) s = s.split('<text class="gbr">山晋</text>').join('山晋'); if (MUT && /\.wxss$/.test(f) && f.indexOf('list') >= 0) s = s.replace('#F0647A', '#33AAAA'); return s; };
const GR = 'linear-gradient(90deg,#F0647A 0%,#F59A57 32%,#C86BD6 66%,#5B6CF0 100%)';
const wx = ['components/ai-entry/index', 'pages/approve/aisug/index', 'pages/aitrade/list', 'pages/aitrade/detail', 'pages/aitrade/settings', 'pages/mine/index'];
for (const b of wx) {
  const s = rd(b + '.wxss'), w = rd(b + '.wxml');
  const g = (/\.gbr\{[^}]*\}/.exec(s) || [''])[0];
  ok(g.indexOf(GR) >= 0 && /background-clip:text/.test(g) && /text-fill-color:transparent/.test(g) && !/text-shadow|box-shadow|-webkit-text-stroke|filter/.test(g), b + '：.gbr 用问700 渐变、clip 文字、无发光无描边');
  ok(/class="gbr"/.test(w), b + '：名称里有「山晋」染色');
  ok(!/[^>]山晋智能体/.test(w.replace(/<!--[\s\S]*?-->/g, '')) || /class="gbr"/.test(w), b + '：不留未染色的「山晋智能体」');
}
const names = { 'components/ai-entry/index.wxml': '<text class="gbr">山晋</text>智能体建议', 'pages/approve/aisug/index.wxml': '<text class="gbr">山晋</text>智能体', 'pages/aitrade/list.wxml': '<text class="gbr">山晋</text>智能体建议', 'pages/aitrade/detail.wxml': '<text class="gbr">山晋</text>智能体建议', 'pages/aitrade/settings.wxml': '<text class="gbr">山晋</text>智能体建议暂未开放' };
for (const f of Object.keys(names)) ok(rd(f).indexOf(names[f]) >= 0, f + ' 只染「山晋」两字，「智能体…」保持墨黑');
ok(/<text class="gbr">\{\{aiHead\}\}<\/text>\{\{aiTail\}\}/.test(rd('pages/mine/index.wxml')) && /aiHead: '山晋', aiTail: '智能体建议'/.test(rd('pages/mine/index.js')), '我的页工具格：aiHead 染色、aiTail 墨黑');
for (const j of ['list', 'detail', 'settings']) ok(!/gbr|<text/.test(fs.readFileSync(R + 'pages/aitrade/' + j + '.json', 'utf8')), 'aitrade/' + j + '.json 原生导航栏标题不改');
console.log(bad ? '\n❌ d7935 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7935 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
