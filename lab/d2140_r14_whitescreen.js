// d2140 R14 白屏重载修复：静默刷新机制、离页暂停动画、去 backdrop-filter、标签栏扫光、内存告警降级
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const mp = path.join(__dirname, '..', 'miniprogram');
const rd = (f) => fs.readFileSync(path.join(mp, f), 'utf8');
let bad = 0, n = 0;
function ok(name, cond) { n++; if (!cond) { console.log('✗ ' + name); bad++; } }
function rule(css, sel) { // 取以 sel 开头的非 lite 规则体
  const out = []; const re = /(^|\n)([^\n{]*)\{([^}]*)\}/g; let m;
  while ((m = re.exec(css))) { const s = m[2].trim(); if (s === sel) out.push(m[3]); }
  return out.join('\n');
}
const checks = {
  liveApi: (s) => /FRESH_MS\s*=\s*15000/.test(s.live) && /module\.exports\s*=\s*\{[^}]*\bfresh\b[^}]*\bquiet\b/.test(s.live) && /silent:\s*true/.test(s.live),
  invSilent: (s) => /if\s*\(\s*!live\.quiet\(this,\s*opts\)\s*\)\s*this\.setData\(\{\s*loading:\s*true/.test(s.inv.replace(/\s+/g, ' ')) && /live\.fresh\(this\)/.test(s.inv),
  stockPaused: (s) => /_visible === false \? 'paused'/.test(s.stockjs) && /\.page\.paused \.gpulse\{[^}]*animation-play-state:paused[^}]*filter:none/.test(s.stockcss),
  cardsNoBackdrop: (s) => ['.rtcard', '.fcd'].every((k) => !/backdrop-filter/.test(rule(s.aicss, k))) && /* 审核 10-19：34edc317（问085-z K 青瓷染色玻璃，d2601 d2622 钉住）让快捷图标底带 backdrop-filter，但只许是 var(--kbd)（lite 帧里 --kbd:none），不许再写死 blur */
    !/backdrop-filter:\s*(?!var\(--kbd\))/.test(rule(s.aicss, '.quick .qp .qi').replace(/-webkit-backdrop-filter/g, 'x')) && /\.lite\{[^}]*--kbd:none/.test(s.appcss) && !/backdrop-filter:blur/.test(rule(s.minecss, '.tgi .mic:not(.gai),.uscard .mic,.setcard .mic')),
  qiBlur: (s) => checks.cardsNoBackdrop(s),
  tabbar: (s) => !/saturate|brightness/.test(s.tab) && !/kcsheen/.test(s.tab) && /backdrop-filter:\s*blur\(16px\)/.test(s.tab),
  memwarn: (s) => /wx\.onMemoryWarning/.test(s.app) && /GUARD\.goLite/.test(s.app) && /setData\(\{\s*lite:\s*true/.test(s.app),
};
const src = { live: rd('utils/live.js'), inv: rd('pages/inventory/index.js'), stockjs: rd('pages/stock/index.js'), stockcss: rd('pages/stock/index.wxss'), aicss: rd('pages/aiask/index.wxss'), minecss: rd('pages/mine/index.wxss'), tab: rd('custom-tab-bar/index.wxss'), app: rd('app.js'), appcss: rd('app.wxss') };
for (const k of Object.keys(checks)) ok('现状 ' + k, checks[k](src));
// 反证：把修复还原，对应检查必须变红
const rev = {
  liveApi: (s) => ({ ...s, live: s.live.rg('FRESH_MS = 15000', 'FRESH_MS = 0') }),
  invSilent: (s) => ({ ...s, inv: s.inv.rg(/live\.quiet\(this,\s*opts\)/g, 'false') }),
  stockPaused: (s) => ({ ...s, stockjs: s.stockjs.rg("'paused'", "''") }),
  cardsNoBackdrop: (s) => ({ ...s, aicss: s.aicss.rg('.fcd{ margin-top:16rpx;', '.fcd{ backdrop-filter:blur(16px); margin-top:16rpx;') }),
  qiBlur: (s) => ({ ...s, aicss: s.aicss + '\n.quick .qp .qi{ backdrop-filter:blur(14px); border:1rpx solid rgba(255,255,255,.9); }\n' }),   // 问207：快捷图标钮已从 aiask 删净，旧靶句不存在；改为「若有人把 .qi 规则加回并写死 blur」须变红
  tabbar: (s) => ({ ...s, tab: s.tab + '\n.kc .pillg::after { animation: kcsheen 4.2s infinite; }' }),
  memwarn: (s) => ({ ...s, app: s.app.split('wx.onMemoryWarning').join('wx.noop') }),
};
for (const k of Object.keys(rev)) ok('反证 ' + k + ' 还原后应变红', !checks[k](rev[k](src)));
// 各轮询页都接了统一机制（ok 记成功时刻，fresh/quiet 用于 onShow 与静默刷新）
const PAGES = ['list', 'inventory', 'detail', 'mine', 'planapprove', 'myplan', 'planexport', 'plan', 'settle', 'profit', 'salesplan', 'stock'];
for (const p of PAGES) {
  const t = rd('pages/' + p + '/index.js');
  const use = (x) => /live\.(ok|fresh|quiet)\(/.test(x);
  if (!/live\.start\(/.test(t)) continue;   // 不轮询的不查
  ok('页面接入统一静默机制 ' + p, use(t));
  ok('反证 ' + p + ' 去掉后应变红', !use(t.rg(/live\.(ok|fresh|quiet)\(/g, 'live.x(')));
}
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
