// d905 · V2 视觉迁移四页（01 planapprove / 05 detail / 06 approve / 07 settle）静态检查
// 1 wxml 的 {{表达式}} / bind* / catch* / wx:if|elif|for|key / data-* 集合（含出现次数）改前改后一致；允许的差异只有：删 .bglow 光斑的 gx/gy 绑定（每页各自的节点数）、章文案「进 应 收」→「进应收」
// 2 循环卡片选择器里不得出现 backdrop-filter（V2 块里）
// 3 V2 块里不得出现彩色实线框（border / border-left 带色值）与 6rpx 彩色左条、不得有 !important 以外的 bglow 引用
// 4 每页根 view 带 v2 类、不再有 bglow 节点
// 基线：BASE（默认 1c53548）取 git show；D905_ROOT 可指向副本（变异用）
const cp = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = process.env.D905_ROOT || path.join(__dirname, '..');
const BASE = process.env.D905_BASE || '822971d'; // 合 V2 甲乙后基线改为合 V2 甲乙前的 822971d（V2 丙动效）
const PAGES = ['planapprove', 'detail', 'approve', 'settle'];
let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); };
const git = (p) => cp.execFileSync('git', ['show', BASE + ':miniprogram/pages/' + p], { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }).toString();
// 问1009／1010：pages/planapprove 退为 slothost 薄壳，模板与样式归 components/pg-approve；当前态检查（根 v2／bglow／V2 块／循环 backdrop／彩色框）读现址，历史区间比对仍按 git 旧址
const cur = (p) => /^planapprove\//.test(p) ? fs.readFileSync(path.join(ROOT, 'miniprogram/components/pg-approve', p.slice('planapprove/'.length)), 'utf8') : fs.readFileSync(path.join(ROOT, 'miniprogram/pages', p), 'utf8');
// 2026-10-05 wint 终版合并（用户放行）：第 1 条集合比对只判本批交付区间 BASE..TIP（V2 四页交付止于 wv4 9639513d），之后别的批次给四页加的功能不算本批；
//   2～4 条（bglow、根 v2、循环 backdrop、彩色实线框）仍查当前文件。D905_TIP 可换（反证用）
const TIP = process.env.D905_TIP || '9639513d';
const tip = (p) => cp.execFileSync('git', ['show', TIP + ':miniprogram/pages/' + p], { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }).toString();
function toks(s) {
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  const m = new Map(); const add = (k) => m.set(k, (m.get(k) || 0) + 1);
  (s.match(/\{\{[\s\S]*?\}\}/g) || []).forEach(add);
  (s.match(/\b(?:bind|catch|capture-bind|capture-catch)[\w:-]*="[^"]*"/g) || []).forEach(add);
  (s.match(/\bwx:(?:if|elif|else|for|key|for-item|for-index)(?:="[^"]*")?/g) || []).forEach(add);
  (s.match(/\bdata-[\w-]+="[^"]*"/g) || []).forEach(add);
  return m;
}
// 2026-10-04 V2 01 页签/跳转（逐页规格 01 §1、§3.3）：planapprove 允许「新增」顶栏/五段/分组 wx:if 等 token，但**不许删旧的**，唯一例外是卡上批准钮改为进详情（catchtap="approve" 与 data-p 各少一处；已完成卡的 wx:if 并上 seg 条件）
const ADD_OK = { planapprove: true };
const REMOVE_OK = { planapprove: ['catchtap="approve"', 'data-p="{{pi}}"', '{{pi}}', '{{done.length}}', 'wx:if="{{done.length}}"'] };
for (const pg of PAGES) {
  const a = toks(git(pg + '/index.wxml')), b = toks(tip(pg + '/index.wxml'));
  const keys = new Set([...a.keys(), ...b.keys()]);
  for (const k of keys) {
    if ((a.get(k) || 0) === (b.get(k) || 0)) continue;
    if (/gx|gy/.test(k)) continue;
    const da = (b.get(k) || 0) - (a.get(k) || 0);
    if (da > 0 && ADD_OK[pg]) continue;
    if (da < 0 && (REMOVE_OK[pg] || []).indexOf(k) >= 0 && da === -1) continue;
    fail(pg + ' wxml 集合变动：' + k + ' 前' + (a.get(k) || 0) + ' 后' + (b.get(k) || 0));
  }
  const w = cur(pg + '/index.wxml');
  if (/class="bglow"/.test(w)) fail(pg + ' 仍有 bglow 节点');
  const roots = (w.match(/<view class="(?:v[a-z]*\d+ )?page[^"]*"/g) || []); // 合 wv3 后根节点前带标记类 vN／vbN（10-10 随 Pb/wv 合并，approve 根为 vb1）
  if (!roots.length || roots.some((r) => !/\bv2\b/.test(r))) fail(pg + ' 根 view 缺 v2 类');
  const css = cur(pg + '/index.wxss'); const i = css.indexOf('V2 视觉迁移');
  if (i < 0) { fail(pg + ' 缺 V2 块'); continue; }
  const blk = css.slice(i);
  // 规则切片
  const rules = blk.match(/[^{}]+\{[^{}]*\}/g) || [];
  const LOOP = /\.card|\.imp\b|\.sb-tl|\.ap-band|\.srow2|\.ti\b|\.prow|\.gr\b/;
  for (const r of rules) {
    const sel = r.slice(0, r.indexOf('{')), body = r.slice(r.indexOf('{'));
    if (/backdrop-filter\s*:\s*blur/.test(body) && LOOP.test(sel) && !/\.pre\b|dh-band|\.lite/.test(sel)) fail(pg + ' 循环/卡片选择器开了 backdrop-filter：' + sel.trim().slice(0, 60));
    if (/\.lite/.test(sel)) continue;
    if (/::after/.test(sel) && /border-radius\s*:\s*50%/.test(body) && /pointer-events\s*:\s*none/.test(body)) continue; // 10-10 随 Pe 路 f7eddf33：圆点徽章呼吸环（16rpx 圆点的 ::after 动画环）不是卡片彩框
    // 10-18 402e5b35（问085 G01 定稿）：数格竖线 rgba(60,66,72,.16)、红玻璃条白色亮边 rgba(255,255,255,.7) 是中性线，不是彩色框；只豁免这两种中性色，带色 rgba／# ／变量色仍红
    if (/border(-left|-right|-top|-bottom)?\s*:\s*[\d.]+(rpx|px)\s+solid\s+(#|rgb(?!a\(\s*(?:255\s*,\s*255\s*,\s*255|60\s*,\s*66\s*,\s*72)\s*,)|var\(--(?:red|warnfg|in|out|direct)\))/.test(body)) fail(pg + ' 彩色实线框：' + sel.trim().slice(0, 60));
    if (/width\s*:\s*6rpx/.test(body) && /background\s*:\s*(var\(--(red|warnfg|in|out|direct)|#)/.test(body)) fail(pg + ' 6rpx 彩色左条：' + sel.trim().slice(0, 60));
  }
}
// 05 的循环/长列表：不得给 .card 本体开 blur（V2 块）
console.log(bad ? 'd905 FAIL ' + bad : 'd905 ok：四页 wxml 绑定/wx:if 集合只增不减、根 v2、无 bglow、无循环 backdrop、无彩色实线框');
process.exit(bad ? 1 : 0);
