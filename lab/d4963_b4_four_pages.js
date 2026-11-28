// -*- coding: utf-8 -*-
// d4963 · 续合并4-6/7/8/9：aistats 额度五格标签不折行且按列对齐；aioutcome 建议结果四格 2×2 并排（毛利不再独占整行）；
// report 四卡差值静态涨红跌绿（问810 取代问304 流光）；planapprove 金额格不被挤、与右邻 ≥32rpx。每条带撤修反证。
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
let FAIL = 0; const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
const anti = (name, pred, txt, mut) => { ok(pred(txt), name + '：修后绿'); const t = mut(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const rule = (css, sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i) + 1); };
const AS = R('pages/aistats/index.wxss');
anti('6 aistats 标签不折行', t => /\.qsub \.nq\.qg3 \.nl\{[^}]*white-space:nowrap/.test(t), AS, t => t.replace('.qsub .nq.qg3 .nl{ white-space:nowrap; }', ''));
anti('6 aistats 列宽按内容（auto）而非 1fr 挤窄', t => /\.qsub \.nq\.qg3\{[^}]*grid-template-columns:auto auto auto/.test(t), AS, t => t.replace('grid-template-columns:auto auto auto', 'grid-template-columns:repeat(3,minmax(0,1fr))'));
const AO = R('pages/aioutcome/index.wxss');
anti('7 aioutcome 四格全是 50% 并排，没有末格占整行', t => /\.grid4 \.g1\{[^}]*flex:0 0 50%/.test(t) && !/\.grid4 \.g1:last-child\{[^}]*100%/.test(t), AO, t => t + '\n.grid4 .g1:last-child{ flex:0 0 100%; }');
anti('7 aioutcome 数值字号 fs-3', t => /\.grid3 \.gv,\.grid4 \.gv\{\s*font-size:var\(--fs-3\)/.test(t), AO, t => t.replace('.grid3 .gv,.grid4 .gv{', '.grid3 .gv{'));
const RP = R('pages/report/index.wxss');
// 8（问810 改令，取代 11-01 流光裁定）：结论句差值与四卡差值涨红跌绿、静态字色，无渐变无动画；「比上周同期」标签中性灰；无 lite／减弱动效分支
const kdv = css => (css.match(/\n\.kd\.dn \.kdv\{[^}]*\}/) || [''])[0];
anti('8 四卡跌差值静态绿、无流光无渐变无透明度', t => /color:var\(--down\)/.test(kdv(t)) && !/lgflow|gradient|animation|opacity|text-fill/.test(kdv(t)), RP, t => t.replace('.kd.dn .kdv{color:var(--down);}', '.kd.dn .kdv{ color:var(--down); animation:lgflow 6s linear infinite; }'));
anti('8 四卡涨差值静态红', t => /\n\.kd\.up \.kdv\{\s*color:var\(--up\);\s*\}/.test(t), RP, t => t.replace('.kd.up .kdv{color:var(--up);}', ''));
anti('8 「比上周同期」标签中性灰', t => /\.kd \.kdl\{\s*color:var\(--gray\);\s*\}/.test(t), RP, t => t.replace('.kd .kdl{color:var(--gray);}', ''));
anti('8 全文无 lgflow、无 lite 差值分支', t => !/lgflow/.test(t) && !/\.lite \.conl text\.dn|\.lite \.kd\.dn \.kdv/.test(t), RP, t => t + '\n.lite .kd.dn .kdv{ animation:none; }');
const PA = R('components/pg-approve/index.wxss');
anti('9 planapprove 金额格 flex 不收缩、右留 ≥32rpx', t => /\.ap-k:nth-child\(2\)\{\s*flex:1\.6 0 auto;\s*padding-right:32rpx;\s*\}/.test(t), PA, t => t.replace('flex:1.6 0 auto;padding-right:32rpx;', 'flex:1.6;'));
console.log(FAIL ? '\n❌ d4963 失败 ' + FAIL + ' 项' : '\n✅ d4963 全部通过');
process.exit(FAIL ? 1 : 0);
