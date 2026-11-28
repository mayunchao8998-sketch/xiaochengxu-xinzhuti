// -*- coding: utf-8 -*-
// d7967 · 问871 撤半屏：隐私保护指引没同意时用原生 wx.showModal →「去设置」→ wx.openSetting；问AI 页（外观 11-13 冻结）不再有隐私半屏。
//   反证：MUT=1 回调改回不弹窗；MUT=2 确认后不开设置；MUT=3 aiask wxml 又挂回 pvShow 半屏
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = Number(process.env.MUT || 0);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
const need = (s, a, b) => { if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } return s.replace(a, b); };
let src = fs.readFileSync(path.join(MP, 'utils/micguard.js'), 'utf8');
if (MUT === 1) src = need(src, "wx.showModal({ title: '需先同意隐私保护指引'", "(() => 0)({ title: '需先同意隐私保护指引'");
if (MUT === 2) src = need(src, "if (r && r.confirm && wx.openSetting) wx.openSetting(); } });\n  });", "} });\n  });");
const modals = [], settings = []; let cb = null, resolved = null;
global.wx = { onNeedPrivacyAuthorization: f => { cb = f; }, showModal: o => { modals.push(o); o.success && o.success({ confirm: true }); }, openSetting: () => settings.push(1), showToast() {} };
const m = new Module('micguard'); m._compile(src, path.join(MP, 'utils/micguard.js'));
console.log('\n【d7967】问871 隐私指引原生弹窗' + (MUT ? '（反证 M' + MUT + '）' : ''));
m.exports.watchPrivacy(); m.exports.watchPrivacy();
ok(typeof cb === 'function', '登记了 onNeedPrivacyAuthorization 回调（只登一次）');
cb(r => { resolved = r; });
ok(resolved && resolved.event === 'disagree', '回调按不同意放回，不挂住');
ok(modals.length === 1 && /隐私保护指引/.test(modals[0].title) && modals[0].confirmText === '去设置', '弹原生 wx.showModal，按钮「去设置」　实际：' + JSON.stringify(modals.map(x => x.title)));
ok(settings.length === 1, '点「去设置」→ wx.openSetting');
const wxml = fs.readFileSync(path.join(MP, 'pages/aiask/index.wxml'), 'utf8') + (MUT === 3 ? '<sheet show="{{pvShow}}"></sheet>' : '');
ok(!/pvShow|agreePrivacyAuthorization/.test(wxml), '问AI 页没有隐私半屏（外观冻结）');
const js = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8');
ok(!/pvShow|pvAgree|_pvResolve/.test(js), '问AI 页 js 没有半屏的状态和方法');
console.log(bad ? `❌ d7967 有 ${bad} 处不对（共 ${n} 项）` : `✅ d7967 全部通过：${n} 项`); process.exit(bad ? 1 : 0);
