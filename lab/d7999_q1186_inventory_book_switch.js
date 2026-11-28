// -*- coding: utf-8 -*-
// d7999 · 问1186-01：库存页接全站三家切换条，在库合计／货值／明细只算所选那家；越权取别家账被服务端拒
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const js = rd('pages/inventory/index.js'), wx = rd('pages/inventory/index.wxml'), jn = rd('pages/inventory/index.json');
  const api = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  ok(/"bookbar":\s*"\/components\/bookbar\/index"/.test(jn) && /<bookbar bind:change="onBookChange" \/>/.test(wx), '库存页注册并摆出三家切换条（同问1192 接法）');
  ok(/onBookChange\(\) \{[^\n]*this\.load\(\); \},/.test(js), '切账后重取本页数据');
  ok(/call\('qBoot', Object\.assign\(\{ start: '', end: '', today: fmtToday\(\) \}, bk1186 !== 'self' \? \{ book: bk1186 \} : \{\}\)\)/.test(js), 'qBoot 带所选账 book（自营不带）——合计、货值、明细按本家取数');
  ok(/bk1186 !== 'self' \? Promise\.resolve\(\{ weight: 0 \}\) : call\('qCustHeld'\)/.test(js), '客户存货只在自营账出，切集采／本部不串');
  ok(/this\._bkLoaded === require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.get\(\)/.test(js), '回到本页所选账变了就重取，不拿旧账缓存顶');
  ok(/me = bookMe\(me, e\);\s*\/\/ 2026-10-30 问199-己3/.test(api) && /function bookMe\(me, e\)/.test(api), '服务端 qBoot 按 book 换账、复用 bookMe');
  ok(/function bookBossForeignDenied\(me, b\)/.test(api), '越权点名别家账服务端拒（bookBossForeignDenied）');
};
const rv = (name, from, to) => ({ name, fn: (f, s) => f === 'pages/inventory/index.js' ? s.split(from).join(to) : s });
run('d7999 问1186-01 库存页三家切换', chk, [
  rv('去掉 qBoot 的 book 过滤', "bk1186 !== 'self' ? { book: bk1186 } : {}", '{}'),
  rv('去掉切账重取', 'this.load(); },   // 问1186-01', '},   // 问1186-01'),
  rv('客户存货不分账', "bk1186 !== 'self' ? Promise.resolve({ weight: 0 }) : call('qCustHeld')", "call('qCustHeld')")
]);
