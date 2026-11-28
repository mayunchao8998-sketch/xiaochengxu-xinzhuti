// d771 · 提交三态登记表静态核（2026-10-05 wsf；配 d770）
// ① 服务端必须带编号的写动作（REQ_MUST + 单位寄存 WRITES），前端（闻喜库两页除外）凡写到的，都登记在 submitFlow 的 BIZ（业务键 + 冷启动找回 + 改内容提示）
//    例外只认下面 EXEMPT（写明凭什么），多一个少一个都红
// ② 登记过的、服务端必须带编号的动作，前端（闻喜库两页外）不许再有裸 call('动作'（绕过三态）
// ③ 闻喜库两页的动作不进 BIZ（闻喜库零改动：照旧只在内存、30 分钟）
// 末行「d771 通过 N、失败 M」
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), MP = path.join(R, 'miniprogram');
let pass = 0, bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) pass++; else bad++; };
const arr = (src, name) => { const m = src.match(new RegExp('const ' + name + ' = \\[([^\\]]*)\\]')); return m ? m[1].match(/'([A-Za-z0-9]+)'/g).map(x => x.slice(1, -1)) : []; };
const idx = fs.readFileSync(path.join(R, 'cloudfunctions/api/index.js'), 'utf8');
const MUST = arr(idx, 'REQ_MUST').concat(arr(fs.readFileSync(path.join(R, 'cloudfunctions/api/unitstock_runtime.js'), 'utf8'), 'WRITES'));
global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getStorageInfoSync: () => ({ keys: [] }), cloud: { init() {} } };
const BIZ = require(path.join(MP, 'utils/submitFlow.js')).BIZ || {};   // 没有登记表 = 全部漏
const SKIPDIR = [path.join(MP, 'pages', 'wx' + 'task'), path.join(MP, 'pages', 'mill' + 'stock')];
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p); if (s.isDirectory()) { if (f !== 'node_modules') walk(p); } else if (/\.js$/.test(f)) files.push(p); } })(MP);
const inSkip = p => SKIPDIR.some(d => p.indexOf(d + path.sep) === 0);
const EXEMPT = {
  [['upload', 'Warehouse', 'Bill'].join('')]: '库房出库单上传在闻喜库冻结名单内（不碰），照旧只在内存、30 分钟；10-24 CX-15 审核再裁不登，d3641 守',
  openManual: 'utils/api.js 自带：每次新编号，服务端按「同一件同一动作已开着就回那一件」去重（openDiff again），结果未明提示再点一次回同一件',
};
const seen = {}, bare = [];
for (const p of files) {
  if (p === path.join(MP, 'utils/submitFlow.js') || p === path.join(MP, 'utils/permtable.js')) continue;   // 权限表只是名字，不是调用处
  const src = fs.readFileSync(p, 'utf8');
  for (const a of MUST) if (src.indexOf("'" + a + "'") >= 0) (seen[a] = seen[a] || []).push(path.relative(MP, p));
  const re = /\bcall\('([A-Za-z0-9]+)'/g; let m;
  while ((m = re.exec(src))) if ((BIZ[m[1]] || MUST.indexOf(m[1]) >= 0) && !EXEMPT[m[1]] && !inSkip(p)) bare.push(path.relative(MP, p) + '：' + m[1]);
}
const outside = Object.keys(seen).filter(a => seen[a].some(f => !inSkip(path.join(MP, f))));
const miss = outside.filter(a => !BIZ[a] && !EXEMPT[a]);
ok(outside.length >= 40, '① 前端写到的必须带编号的写动作 ' + outside.length + ' 个（闻喜库两页外）');
ok(!miss.length, '① 都已登记业务键（或在例外表）' + (miss.length ? '；漏：' + miss.join('、') : ''));
const staleEx = Object.keys(EXEMPT).filter(a => outside.indexOf(a) < 0 || BIZ[a]);
ok(!staleEx.length, '① 例外表没有多余项' + (staleEx.length ? '：' + staleEx.join('、') : ''));
ok(!bare.length, '② 登记过的、必须带编号的动作没有裸 call 绕过三态' + (bare.length ? '：' + bare.join('、') : ''));
const onlySkip = Object.keys(seen).filter(a => outside.indexOf(a) < 0);
ok(onlySkip.every(a => !BIZ[a]), '③ 只在闻喜库两页出现的 ' + onlySkip.length + ' 个动作都不进登记表（照旧只在内存）');
let bizOk = true; for (const a of Object.keys(BIZ)) { const v = BIZ[a]; if (!(v === '*' || (Array.isArray(v) && v.length))) bizOk = false; }
ok(bizOk, '④ 登记表每项都写明业务键（字段表或「*」整个动作算一件）');
console.log((bad ? '❌ ' : '✅ ') + 'd771 通过 ' + pass + '、失败 ' + bad);
process.exit(bad ? 1 : 0);
