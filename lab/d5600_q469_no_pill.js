// d5600 · 问469／问472：aiask 全部 wxss 不许出现 999rpx 全圆胶囊，白名单除外
// 2026-11-02 审核裁定：问472 只放行 提问气泡 .bub、顶部三段导航 .segs、≤100rpx 正圆图标钮、光球／吉祥物／色点等纯圆点；
//   其余文字按钮／胶囊收到 16rpx（卡面 24rpx）。本探针静态读 wxss，不开浏览器。
// 查：①扫 miniprogram/pages/aiask 下全部 wxss（含子页、组件），凡 border-radius 带 999rpx／9999 的规则，其选择器必须在白名单；
//     ②白名单每项必须真实存在且仍是全圆（失效即红，防白名单悬空放水）；
//     ③反证：把 snap 里文字按钮 .qb 改回 999rpx，扫描器必须判红。
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
let FAIL = 0; const ok = (c, m) => { if (!c) { FAIL++; console.log('  ❌ ' + m); } return c; };
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, m => ' '.repeat(m.length));
function walk(d) { let o = []; for (const f of fs.readdirSync(d)) { const p = path.join(d, f), s = fs.statSync(p); if (s.isDirectory()) o = o.concat(walk(p)); else if (f.endsWith('.wxss')) o.push(p); } return o; }
// 白名单：'相对 aiask 的文件::选择器' → 原因（全部是正圆或放行元素；文字按钮不得进此表）
const WL = {
  'index.wxss::.bub': '问472 放行：提问气泡',
  'index.wxss::.segs': '问472 放行：顶部三段导航外框',
  'index.wxss::.rtb': '40×40rpx 正圆提醒角标（纯圆点类，非文字按钮）',
  'index.wxss::.fcd .chk2': '40×40rpx 正圆单选点（radio 圆点）',
  'index.wxss::.g2i': '88×88rpx 正圆图标钮（≤100rpx，导出／提醒／任务／存口径）',
  'index.wxss::.p4sw': '112×64rpx 开关轨道：问438 定稿右图系统开关样式，拇指为正圆；定稿图不许私改，待审核确认是否收 16rpx',
  'hist/sess/index.wxss::.um.rl::before': '16×16rpx 色点',
  'hist/sess/index.wxss::.ab.rl::before': '16×16rpx 色点',
};
const WLOPT = new Set(['index.wxss::.bub', 'index.wxss::.segs']); // 这两项在 aiask wxss 里本无全圆，允许不存在
function scan(files) { // files: {相对路径: 文本} → 违规 [{key,body}] 与命中 Set
  const bad = [], hit = new Set();
  for (const [rel, txt] of Object.entries(files)) {
    const s = strip(txt), re = /([^{}]+)\{([^{}]*)\}/g; let m;
    while ((m = re.exec(s))) {
      const body = m[2];
      if (!/border-radius\s*:[^;]*(999rpx|9999)/.test(body)) continue;
      for (const sel of m[1].split(',').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) {
        const key = rel + '::' + sel;
        if (WL[key]) hit.add(key); else bad.push({ key, body: body.trim().slice(0, 60) });
      }
    }
  }
  return { bad, hit };
}
const files = {}; for (const p of walk(DIR)) files[path.relative(DIR, p)] = fs.readFileSync(p, 'utf8');
ok(Object.keys(files).length >= 6, '应扫到 aiask 下全部 wxss（≥6 个），实得 ' + Object.keys(files).length);
const r = scan(files);
for (const b of r.bad) ok(false, `${b.key} 含 999rpx 全圆，非白名单（文字按钮收 16rpx、卡面 24rpx）：${b.body}`);
for (const k of Object.keys(WL)) if (!WLOPT.has(k)) ok(r.hit.has(k), `白名单项 ${k} 已不是全圆或已不存在，请从白名单删除`);
// 反证：把文字按钮改回 999rpx 必须判红
const f2 = Object.assign({}, files);
const before = f2['snap/index.wxss'];
f2['snap/index.wxss'] = before.replace(/(\.qb\{[^}]*?border-radius:)\s*16rpx/, '$1999rpx');
ok(f2['snap/index.wxss'] !== before, '反证准备失败：snap .qb 未找到 16rpx 圆角');
ok(scan(f2).bad.some(b => b.key === 'snap/index.wxss::.qb'), '反证：.qb 改回 999rpx 却没判红，扫描器失效');
const f3 = Object.assign({}, files); f3['hist/index.wxss'] = files['hist/index.wxss'].replace(/(\.x88chip\{[^}]*?border-radius:)\s*16rpx/, '$1999rpx');
ok(scan(f3).bad.some(b => b.key === 'hist/index.wxss::.x88chip'), '反证：.x88chip 改回 999rpx 却没判红');
console.log(FAIL ? `d5600 ❌ ${FAIL} 项未过` : `d5600 问469 无胶囊钉 ✅ 全过（扫 ${Object.keys(files).length} 个 wxss，白名单 ${Object.keys(WL).length} 项）`);
process.exit(FAIL ? 1 : 0);
