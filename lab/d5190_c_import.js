// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// d5190 · 落地C 组① import（行266／267）：「导出到货通知单 · 发闻喜库」的「·」因 d869 逐行守卫（改动行含闻喜即红）不改，请审核裁；体检页／完成页卡已平、数格不折行、第N行不是灰胶囊
const W = rd('pages/import/index.wxml'), C = rd('pages/import/index.wxss');
anti('卡在 v13 下平面细线', t => /\.v13\.v13 \.card[^{]*\{[^}]*border-radius:0[^}]*box-shadow:none/.test(t), C, t => t.replace('border-radius:0;box-shadow:none;', 'box-shadow:none;'));
anti('完成页数格同行不折行', t => /\.v13 \.dng\{flex-wrap:nowrap;\}/.test(t), C, t => t.replace('.v13 .dng{flex-wrap:nowrap;}', ''));
anti('第N行标签不是灰胶囊', t => /\.v13 \.sa-t,\.v13 \.ck-pass,\.ck-tag\{background:transparent/.test(t), C, t => t.replace('.ck-tag{background:transparent', '.ck-tag{background:#ddd'));
done('d5190');
