// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// d4023 · 问285-02 流水页导出胶囊：补定稿的线形分享小图标（伪元素，不动 wxml 结构）
const C = rd('pages/list/index.wxss'), W = rd('pages/list/index.wxml');
anti('导出胶囊带线形分享图标', t => /\.sumex::before\{[^}]*width:32rpx[^}]*height:32rpx[^}]*data:image\/svg\+xml;base64,/.test(t), C, t => t.replace('.sumex::before{', '.sumex::after{'));
const b64 = (C.match(/\.sumex::before\{[^}]*base64,([A-Za-z0-9+\/=]+)/) || [])[1] || '';
const svg = Buffer.from(b64, 'base64').toString('utf8');
ok(/<path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7"\/>/.test(svg) && /fill="none"/.test(svg), '图标为线形（托盘＋上箭头），不填实心');
ok(/class="sumex" bindtap="exportMenu">(?:<text class="zl gi"><\/text>)?导出</.test(W), '导出入口文字与点击不变（图标已改字体图标 zl gi，问1044）');
ok(/class="sumex" bindtap="exportMenu"><text class="zl gi"><\/text>导出</.test(W) && /\.sumex::before\{display:none;\}/.test(C), '现行：字体图标 zl gi 在入口内，旧 ::before 图标显式关掉不双出');
done('d4023');
