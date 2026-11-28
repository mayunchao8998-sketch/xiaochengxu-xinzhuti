// 演练 d2622 · 问085-z 甲：①aiask 的 .eic／快捷图标底由实心 #FEFEFC 改青瓷染色半透明玻璃（d2586 红的修）；
// ②aiask/snap 的「出处 ›」左右内边距补到 24rpx，不贴边不切字（d2488 红的修）。每项带撤修反证；判据均未放宽。
const { rd, ok, done } = require('./d2590_lib');
const css = rd('pages/aiask/index.wxss'), snap = rd('pages/aiask/snap/index.wxss');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
t('.eic 底＝半透明青瓷染色＋backdrop-filter（不再实心 #FEFEFC）', s => /\.eic\{ background-color:rgba\(236,246,246,\.66\); -webkit-backdrop-filter:var\(--kbd\); backdrop-filter:var\(--kbd\);/.test(s) && !/\.eic\{[^}]*background-color:#FEFEFC/.test(s), css, s => s.replace('.eic{ background-color:rgba(236,246,246,.66);', '.eic{ background-color:#FEFEFC;'));
// 问205-69（41a5a60b7）起图标快捷钮 .quick .qp .qi 已整块删掉：钉「CSS 里不再有这块、也没有实心 #FEFEFC 的 .qi」，反证＝把旧块加回来必须红
t('.quick .qp .qi 图标快捷钮已删（问205），不留实心底', s => !/\.quick \.qp \.qi\{/.test(s) && !/\.qi\{[^}]*background-color:#FEFEFC/.test(s), css, s => s + '\n.quick .qp .qi{ background-color:#FEFEFC; }');
t('lite 帧：.eic 去模糊、浅色实底', s => /\.page\.v8\.lite \.eic\{[^}]*background-color:#EAF2F2;[^}]*backdrop-filter:none/.test(s), css, s => s.replace(/\.page\.v8\.lite \.eic\{[^}]*\}/, ''));
t('snap 「出处 ›」左右内边距 24rpx（8 的倍数、不贴边），热区仍 ≥88', s => /\.src\{[^}]*padding:0 24rpx; height:48rpx/.test(s) && /\.src::after\{[^}]*left:-8rpx; right:-8rpx; top:-20rpx; bottom:-20rpx/.test(s), snap, s => s.replace('padding:0 24rpx; height:48rpx', 'padding:0 16rpx; height:48rpx'));
done('d2622');
