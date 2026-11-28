// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// d5191 · 落地C 组② aiask（行95／96／97／183／218）：文稿面板操作移到底部、全屏大标题左对齐、全屏简报也有导出、重新回答菜单落在动作行下方
const W = rd('pages/aiask/index.wxml'), C = rd('pages/aiask/index.wxss');
const hdr = t => { const a = t.indexOf('<view class="ph2">'); return t.slice(a, t.indexOf('<view class="psub"', a)); };
anti('95 半屏头部不再放复制／导出／展开图标（全屏头部按问286 例3 可放复制／下载）', t => (hdr(t).match(/<view class="ic[^>]*i-(?:copy|dl|expand)[^>]*>/g) || []).every(e => /wx:if="\{\{panel\.full/.test(e)) && /i-close/.test(hdr(t)), W, t => t.replace('<view class="ic i-close phi" bindtap="closePanel"', '<view class="ic i-expand" bindtap="togglePanel"></view><view class="ic i-close phi" bindtap="closePanel"'));
anti('95 半屏底部条：复制／导出／展开', t => /class="pbar pbh" wx:if="\{\{!panel\.full\}\}"[^\n]*copyPanel[^\n]*panel\.ex \|\| panel\.br[^\n]*openExport[^\n]*togglePanel[^\n]*展开/.test(t), W, t => t.replace('class="pbar pbh"', 'class="pbar"').replace('>展开<', '>放大<'));
anti('96 全屏简报（无表签名）也有导出钮', t => /wx:if="\{\{panel\.br && !panel\.ex\}\}" bindtap="openExport">导出/.test(t), W, t => t.replace('panel.br && !panel.ex', 'false'));
anti('97 全屏大标题左对齐', t => /\.panel\.full \.pt\{ text-align:left; font-size:40rpx/.test(t) && !/\.panel\.full \.pt\{ text-align:center/.test(t), C, t => t.replace('.panel.full .pt{ text-align:left;', '.panel.full .pt{ text-align:center;'));
anti('183／218 重新回答菜单在动作行下方', t => /\.rtm\{[^}]*top:100%/.test(t) && !/\.rtm\{[^}]*bottom:88rpx/.test(t), C, t => t.replace('right:0; top:100%; margin-top:8rpx;', 'right:0; bottom:88rpx;'));
done('d5191');
