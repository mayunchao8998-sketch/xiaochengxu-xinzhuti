// -*- coding: utf-8 -*-
// 问1091-07：克隆清没清，由脚本核（不靠人说「清了」）。只读，不删任何东西。
//   ① Mac 侧：系统临时目录（TMPDIR、/var/folders/*/T、/tmp）和桌面 _tmp* 下，凡带 .git 且有 cloudfunctions 的目录＝演练克隆残留 → 逐个列出，有就退出码 1（问1090：Mac 上跑完当场删）
//   ② 尿袋侧：/Volumes/尿袋/克隆/工作区/m* 每个克隆，HEAD 是否已被候选（--cand 目录，默认取 m1114-hb4 或最新 hb）收进 → 已收＝可清、没收＝留着并列出分支和 HEAD；
//      在 --keep 名单里的（逗号分隔）不算残留。尿袋侧只报告，不判红（没合的克隆是活）。
//   末行固定：「克隆核：Mac 残留 N 个；尿袋已合可清 M 个、未合 K 个」。
// 用法：node lab/aieval/tools/cloneclean.js [--cand <候选克隆目录>] [--keep a,b] [--mac-extra 目录,目录]
'use strict';
require('./_tmpclean.js');   // 问1090-03：临时目录统一自清
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const KEEP = (arg('keep', '') || '').split(',').filter(Boolean);
const git = (d, a) => { try { return cp.execFileSync('git', ['-C', d].concat(a), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim(); } catch (e) { return null; } };
const isClone = d => { try { return fs.existsSync(path.join(d, '.git')) && fs.existsSync(path.join(d, 'cloudfunctions')); } catch (e) { return false; } };
const kids = d => { try { return fs.readdirSync(d).map(n => path.join(d, n)).filter(p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } }); } catch (e) { return []; } };
// ① Mac 侧
const roots = [os.tmpdir(), '/tmp', '/private/tmp', path.join(os.homedir(), 'Desktop')].concat((arg('mac-extra', '') || '').split(',').filter(Boolean));
if (process.env.TMPDIR) roots.push(path.join(process.env.TMPDIR, '..', 'T'));
const seen = new Set(), left = [];
roots.forEach(r => { kids(r).forEach(p1 => {
  const ok = path.basename(r) !== 'Desktop' || /^_tmp/.test(path.basename(p1));   // 桌面只看 _tmp* 开头的，别的是用户自己的文件夹
  if (!ok) return;
  [p1].concat(kids(p1)).forEach(p => { const rp = (() => { try { return fs.realpathSync(p); } catch (e) { return p; } })(); if (!seen.has(rp) && isClone(rp)) { seen.add(rp); left.push(rp); } });
}); });
left.forEach(p => console.log('Mac 残留克隆：' + p));
// ② 尿袋侧
const W = '/Volumes/尿袋/克隆/工作区';
let cand = arg('cand', ''); if (!cand) { const hb = kids(W).filter(p => /-hb\d*$/.test(path.basename(p))).sort(); cand = hb[hb.length - 1] || ''; }
let merged = 0, unmerged = 0;
if (cand && fs.existsSync(W)) {
  kids(W).filter(p => /\/m\d+/.test(p) && isClone(p) && p !== cand && KEEP.indexOf(path.basename(p)) < 0).forEach(p => {
    const h = git(p, ['rev-parse', 'HEAD']); if (!h) return;
    const merge = (() => { try { cp.execFileSync('git', ['-C', cand, 'merge-base', '--is-ancestor', h, 'HEAD'], { stdio: 'ignore', timeout: 30000 }); return true; } catch (e) { return false; } })();
    if (merge) { merged++; console.log('尿袋已合可清：' + path.basename(p) + ' ' + h.slice(0, 9)); }
    else { unmerged++; console.log('尿袋未合（留着）：' + path.basename(p) + ' ' + h.slice(0, 9) + ' ' + (git(p, ['rev-parse', '--abbrev-ref', 'HEAD']) || '')); }
  });
}
console.log('克隆核：Mac 残留 ' + left.length + ' 个；尿袋已合可清 ' + merged + ' 个、未合 ' + unmerged + ' 个');
process.exit(left.length ? 1 : 0);
