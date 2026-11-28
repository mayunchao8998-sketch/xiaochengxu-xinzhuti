// -*- coding: utf-8 -*-
// d7966 · 问1124：样式隔离的自定义组件里，wxml 用到的类若只在 app.wxss／styles 里定义、组件自己的 wxss（含其 @import）里没有 → 真机无样式（关闭钮透明、图标不显）。
//   静态扫：对每个隔离组件，取 wxml 里的静态类名，凡「全局有定义、组件内无定义」且不在豁免名单的 → 红。豁免名单只许删不许加。
//   反证：MUT=1 把 sheet 的 @import 与 .sheet-x 数拿掉 → 红；MUT=2 把 ai-confirm 的 sxb 整套拿掉 → 红
'use strict';
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = Number(process.env.MUT || 0);
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
function wxssAll(file, seen, text) {   // 含 @import 展开；text 给了就用它当本文件内容（反证改写用）
  seen = seen || new Set(); if (seen.has(file)) return ''; seen.add(file);
  let s = text != null ? text : rd(file), out = s;
  s.replace(/@import\s+["']([^"']+)["']/g, (m, p) => { const t = p.startsWith('/') ? path.join(MP, p) : path.join(path.dirname(file), p); out += '\n' + wxssAll(t, seen); });
  return out.replace(/\/\*[\s\S]*?\*\//g, '');
}
const clsOf = css => { const set = new Set(); css.replace(/\.(-?[A-Za-z_][\w-]*)/g, (m, c) => { set.add(c); }); return set; };
const GLOBAL = clsOf(wxssAll(path.join(MP, 'app.wxss')));
// 豁免：在全局有同名类、但组件里是普通状态词，本就不靠全局样式（只许删、不许加）
const EXEMPT = new Set(['on', 'off', 'in', 'lite', 'tight', 'low', 'neg', 'r', 'ck', 'rd', 'plain', 'red', 'act', 'dim', 'hide', 'sel', 'cur', 'open', 'full', 'ok']);
const bad = [];
for (const c of fs.readdirSync(path.join(MP, 'components'))) {
  const dir = path.join(MP, 'components', c); if (!fs.existsSync(path.join(dir, 'index.json'))) continue;
  const js = rd(path.join(dir, 'index.json')); if (/styleIsolation["']?\s*:\s*["'](apply-shared|shared)/.test(js)) continue;
  let wx = rd(path.join(dir, 'index.wxss'));
  if (MUT === 1 && c === 'sheet') wx = wx.replace(/@import[^\n]*\n/, '').replace(/^\.sheet-x[^\n]*\n/gm, '');
  if (MUT === 2 && c === 'ai-confirm') wx = wx.replace(/^\.sx[^\n]*\n/gm, '');
  const own = clsOf(wxssAll(path.join(dir, 'index.wxss'), null, wx));
  const ml = rd(path.join(dir, 'index.wxml')).replace(/<!--[\s\S]*?-->/g, '');
  const used = new Set(); ml.replace(/\bclass="([^"]*)"/g, (m, v) => { v.replace(/\{\{[\s\S]*?\}\}/g, ' ').split(/\s+/).forEach(k => { if (/^-?[A-Za-z_][\w-]*$/.test(k)) used.add(k); }); });
  for (const k of used) if (GLOBAL.has(k) && !own.has(k) && !EXEMPT.has(k)) bad.push(c + ' 用了 .' + k);
}
console.log('\n【d7966】问1124 隔离组件样式' + (MUT ? '（反证 M' + MUT + '）' : ''));
bad.forEach(b => console.log('  ❌ ' + b));
if (bad.length) { console.log('❌ d7966 有 ' + bad.length + ' 处不对'); process.exit(1); }
console.log('✅ d7966 全部通过：隔离组件用到的全局类都在组件内有定义'); 
