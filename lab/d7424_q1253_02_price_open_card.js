// -*- coding: utf-8 -*-
// d7424 · 问1253-02 指导价页热点／政策行点开同一张大卡片（复用 components/newscard），不再直开公众号原文；观点、分析层不动。
// 反证：D7424_MUT=1 把整条绑定、复制不冒泡、查看详情交接三处改坏，演练必须红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MUT = !!process.env.D7424_MUT;
let n = 0, bad = 0; const t = (m, c) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
let wxml = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/prices/index.wxml'), 'utf8');
let js = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/prices/index.js'), 'utf8');
const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/pages/prices/index.json'), 'utf8'));
if (MUT) {
  wxml = wxml.split('bindtap="mbNc"').join('bindtap="mbOpen"').split('catchtap="mbCopy"').join('bindtap="mbCopy"');
  js = js.replace("go('navigateTo', '/pages/prices/news'", "go('navigateTo', '/pages/prices/x'");
}
console.log('\n【d7424】问1253-02 指导价页新闻行开大卡片');
t('热点、政策整条绑 mbNc，带类别和序', (wxml.match(/data-c="(hot|pol)" data-i="\{\{index\}\}" bindtap="mbNc"/g) || []).length === 2);
t('不再整条绑 mbOpen（公众号直开）', !/wx:key="k"[^>]*bindtap="mbOpen"/.test(wxml));
t('行内复制链接 catchtap，不冒泡成开卡', (wxml.match(/nw-cp"[^>]*catchtap="mbCopy"/g) || []).length === 2);
t('页内挂 newscard 组件（同一个组件，不另画）并登记 usingComponents', /<newscard wx:if="\{\{nc\}\}" item="\{\{nc\}\}" bind:close="onNcClose" bind:more="onNcMore"/.test(wxml) && json.usingComponents.newscard === '/components/newscard/index');
t('观点、分析层的绑定不动（mbMore／mbLy 仍在）', /bindtap="mbMore"/.test(wxml) && /bindtap="mbLy"/.test(wxml));
// 行为：取页面选项跑 handler
const src = js.match(/mbNc\(e\) \{[\s\S]*?\n  onNcMore\(\) \{[\s\S]*?\n  \},/);
t('mbNc／onNcClose／onNcMore 三个方法都在', !!src);
if (src) {
  const body = '({' + src[0].replace(/,\s*$/, '') + '})';
  let navArgs = null; const g = { globalData: {} };
  const go = (...a) => { navArgs = a; };
  const P = new Function('go', 'getApp', 'return ' + body)(go, () => g);
  const mb = { hot: [{ k: 0, title: 'A', src: '建龙', url: 'https://mp.weixin.qq.com/s/a', oa: true }, { k: 1, title: 'B' }], pol: [{ k: 0, title: 'P0', no: '晋发改〔2026〕1号' }] };
  const self = { data: { mb, nc: null }, setData(o) { Object.assign(this.data, o); } };
  P.mbNc.call(self, { currentTarget: { dataset: { c: 'hot', i: '1' } } });
  t('点热点第 2 条：开卡，类别＝热点，内容是那一条', self.data.nc && self.data.nc.cat === '热点' && self.data.nc.title === 'B');
  P.onNcMore.call(self);
  t('查看详情：同类（热点）全部条目交详情页，序＝当前条，跳新闻详情', g.globalData.newsDet && g.globalData.newsDet.list.length === 2 && g.globalData.newsDet.i === 1 && g.globalData.newsDet.list.every(x => x.cat === '热点') && navArgs && navArgs[1] === '/pages/prices/news' && self.data.nc === null);
  P.mbNc.call(self, { currentTarget: { dataset: { c: 'pol', i: '0' } } });
  t('点政策条：类别＝政策，文号照带', self.data.nc && self.data.nc.cat === '政策' && self.data.nc.no === '晋发改〔2026〕1号');
  P.onNcClose.call(self);
  t('关卡：nc 清空', self.data.nc === null);
  P.mbNc.call(self, { currentTarget: { dataset: { c: 'hot', i: '9' } } });
  t('序越界：不开卡、不报错', self.data.nc === null);
}
console.log(bad ? 'd7424 失败 ' + bad + ' 项' : 'd7424 全过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
