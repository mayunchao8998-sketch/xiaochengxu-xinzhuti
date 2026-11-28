// 问499 用户令改看板，审核 11-03 准重钉：冻结区哈希（_chk113lib.js 的 FROZEN_SHA）已重钉，原因见该文件；本文件判据不变
// 问113 审核补漏：app.wxss 里每个设计 token 的「值」逐个钉死（page{}、.lite、.v7…v33 作用域块三处）。
// 背景：旧演练把「钉值」放成「只认变量名」后，改 --sh-ring、--ts-dark、--sh-sheet、色值、alpha 都没人拦。
// 范围：--sand-N／--sand-aN、--white-aN、--red*、--amber-*、--grn-*、--cel-*、--ink、--ink2、--in、--warnfg、--gray*、--sh-glass、--sh-ring、--sh-float、--sh-sheet、--ts-*，另含 --fs-*。
// 钉值表：lab/chk_tokens_pins.json（键＝选择器 | 变量名，值＝声明值，逐字）；改值必须同步改钉值表并经审核，不许放宽。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('./_chk113lib.js');
const PINS = JSON.parse(fs.readFileSync(path.join(__dirname, 'chk_tokens_pins.json'), 'utf8'));
const NAME = /^--(sand-a?\d+|white-a\d+|red[\w-]*|amber[\w-]*|grn[\w-]*|cel-[\w-]*|ink|ink2|in|warnfg|gray\d*|sh-glass|sh-ring|sh-float|sh-sheet|sh-focus|sh-halo|sh-glow|sh-out|ts-[\w-]+|fs-[\w-]+)$/;
// 问807：app.wxss 顶部 @import 集中图标，不属选择器，解析时先去掉（钉值表与判据不变）
function extract(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+[^;]*;/g, ''); const out = {}; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim().replace(/\s+/g, ' ');
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':'); if (i < 0) continue; const n = d.slice(0, i).trim(); if (!NAME.test(n)) continue;
      const v = d.slice(i + 1).trim().replace(/\s+/g, ' ');
      const k = (sel.length > 60 ? sel.slice(0, 40) + '…#' + crypto.createHash('md5').update(sel).digest('hex').slice(0, 6) : sel) + ' | ' + n;
      out[k] = out[k] !== undefined ? out[k] + ' || ' + v : v;
    }
  }
  return out;
}
const body = (rd, ok, mut) => {
  const cur = extract(rd('app.wxss')); const diff = [];
  for (const k of Object.keys(PINS)) if (cur[k] !== PINS[k]) diff.push(k + '：钉 ' + PINS[k].slice(0, 40) + ' 得 ' + (cur[k] === undefined ? '(缺)' : cur[k].slice(0, 40)));
  for (const k of Object.keys(cur)) if (!(k in PINS)) diff.push(k + '：钉值表没有（新增）');
  ok(diff.length === 0, '① app.wxss ' + Object.keys(PINS).length + ' 个 token 声明的值与钉值表逐字相等' + (diff.length ? '：' + diff.slice(0, 4).join('；') : ''));
  const sc = new Set(Object.keys(PINS).map(k => k.split(' | ')[0]));
  ok(sc.has('page') && sc.has('.lite') && sc.size >= 3, '② 钉值覆盖 page{}、.lite、.v7…v33 作用域块（' + sc.size + ' 处）');
  const must = ['--sh-glass', '--sh-ring', '--sh-float', '--sh-sheet', '--ts-dark', '--ink', '--ink2', '--in', '--warnfg', '--gray', '--red-9', '--sand-a5', '--white-a9', '--cel-a8', '--amber-11', '--amber-12', '--fs-num-l', '--grn-11'];
  const miss = must.filter(n => !Object.keys(PINS).some(k => k.endsWith(' | ' + n)));
  ok(L.frozenOk(mut), '④ 冻结区哈希零差异（含 app.wxss 价格表块）');
  ok(miss.length === 0, '③ 关键 token 都在钉值表里' + (miss.length ? '：缺 ' + miss.join('、') : ''));
};
const sub = (a, b) => (t, f) => f === 'app.wxss' ? t.replace(a, b) : t;
L.suite('chk_tokens（问113 token 值钉死）', body, [
  { name: '颜色：--red-9 #e5484d 改一位', fn: sub('--red-9:#e5484d', '--red-9:#e5484e') },
  { name: '颜色：v 作用域 --in 改一位', fn: sub('--in:#3E5A4A', '--in:#3E5A4B') },
  { name: 'alpha：--sand-a5 0.129 改 0.13', fn: sub('--sand-a5:rgba(31,24,0,0.129)', '--sand-a5:rgba(31,24,0,0.13)') },
  { name: 'alpha：--white-a9 0.7 改 0.71', fn: sub('--white-a9:rgba(255,255,255,0.7)', '--white-a9:rgba(255,255,255,0.71)') },
  { name: '阴影：--sh-ring alpha .16 改 .17', fn: sub('--sh-ring:0 0 0 1rpx rgba(120,108,92,.16)', '--sh-ring:0 0 0 1rpx rgba(120,108,92,.17)') },
  { name: '阴影：--ts-dark 模糊 2rpx 改 3rpx', fn: sub('--ts-dark:0 1rpx 2rpx', '--ts-dark:0 1rpx 3rpx') },
  { name: '阴影：--sh-sheet 首项 .95 改 .94', fn: sub('--sh-sheet:0 -1rpx 0 rgba(255,255,255,.95)', '--sh-sheet:0 -1rpx 0 rgba(255,255,255,.94)') },
  { name: '阴影：--sh-float 20rpx 改 24rpx', fn: sub('--sh-float:0 6rpx 20rpx', '--sh-float:0 6rpx 24rpx') },
  { name: 'app.wxss 价格表块 .dpc1 字重 500→600（冻结哈希须红）', fn: sub('.dpc1{ flex:1.25; font-weight:500; }', '.dpc1{ flex:1.25; font-weight:600; }') },
  { name: '问1093-04 退回七：--fs-num-l 64rpx 缩成 56rpx', fn: sub('--fs-num-l:64rpx', '--fs-num-l:56rpx') },
  { name: '问1093-04 退回七：--amber-12 #7A5416 改一位', fn: sub('--amber-12:#7A5416', '--amber-12:#7A5417') },
  { name: '新增一个 token 不进钉值表', fn: sub(/(page\s*\{)/, '$1--sand-a10:rgba(0,0,0,.5);') },
]);
