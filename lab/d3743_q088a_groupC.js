// d3743 · 2026-10-25 问088补 C 组（L313 回到这里并回填、L326 提问上下跳转、L332 历史列表语音标、L319 今天先办先显缓存、L082 拍照时间日期差位置、L330 盯库存时限续盯、L331 任务中心读屏）
// 纯函数真跑＋源码静态守卫＋每号撤修反证（把修复从源文本撤掉，断言必须变红，红的原文打印留证）。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
let bad = 0, n = 0;
const P = {
  sj: 'aiask/hist/sess/index.js', sw: 'aiask/hist/sess/index.wxml', ss: 'aiask/hist/sess/index.wxss',
  hj: 'aiask/hist/index.js', hw: 'aiask/hist/index.wxml', hs: 'aiask/hist/index.wxss',
  ij: 'aiask/index.js', iw: 'aiask/index.wxml', is: 'aiask/index.wxss',
  nj: 'aiask/snap/index.js', nw: 'aiask/snap/index.wxml', ns: 'aiask/snap/index.wxss',
  wj: 'aitrade/watch.js', rw: 'aitrade/remind.wxml', rs: 'aitrade/remind.wxss',
  tj: 'taskcenter/index.js', tw: 'taskcenter/index.wxml'
};
const load = () => { const o = {}; Object.keys(P).forEach(k => { o[k] = rd(P[k]); }); return o; };
// 微信桩
const store = {};
global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, getLocation: o => o.success({ latitude: 37.87, longitude: 112.55 }) };
const BACK = require(path.join(MP, 'aiask/hist/x088c_back.js'));
const JUMP = require(path.join(MP, 'aiask/hist/x088c_jump.js'));
const CACHE = require(path.join(MP, 'aiask/x088c_cache.js'));
const META = require(path.join(MP, 'aiask/snap/x088c_meta.js'));
const WATCH = require(path.join(MP, 'aitrade/x088c_watch.js'));
const SR = require(path.join(MP, 'taskcenter/x088c_sr.js'));
function suite(S, quiet) {
  const fails = [];
  const ok = (c, m) => { if (!quiet) { n++; console.log((c ? '  ok ' : '  红 ') + m); if (!c) bad++; } if (!c) fails.push(m); };
  const has = (s, ...xs) => xs.every(x => s.indexOf(x) >= 0);
  // L313
  ok(BACK.backText([{ q: '盘螺 8 呢' }], 0) === '盘螺 8 呢' && BACK.backText([], 3) === '' && BACK.backText([{ q: 'a\u0001b' }], 0) === 'a b', 'L313 backText 回填原提问、越界为空、控制字符折空格');
  ok(has(S.sj, "x088c_back.js", "XB.backText(this._turns, h.rs)", "lbl: XB.BACK_LBL"), 'L313 页面：回到这里后把原提问放回输入栏、分隔线标「回到这里」');
  ok(has(S.sw, "{{rest.lbl || '已恢复到这一轮'}}"), 'L313 分隔线文案取 rest.lbl');
  // L326
  const items = [{ k: 'q', i: 0, id: 'q0' }, { k: 'a', i: 0, id: 'a0' }, { k: 'q', i: 1, id: 'q1' }, { k: 'q', i: -1, id: 'qx' }, { k: 'p', id: 'p0' }];
  ok(JUMP.qList(items).length === 2 && JUMP.step(2, -1, 8) === 1 && JUMP.step(1, -1, 8) === 1 && JUMP.step(8, 1, 8) === 8 && JUMP.step(0, -1, 8) === 7, 'L326 提问序列不含占位条；越界不动；0＝最后一条');
  const v1 = JUMP.view(1, 8), v0 = JUMP.view(3, 1);
  ok(v1 && v1.prevOff && !v1.nextOff && v0 === null, 'L326 第 1 条「‹」置灰；少于两条不出');
  ok(has(S.sw, 'bindtap="jumpGo"', 'id="{{item.id}}"', '共（条）', 'jmp.cur') && has(S.sj, 'jumpGo(e)', 'wx.pageScrollTo', 'jhl'), 'L326 页面：跳转条、锚点 id、jumpGo 同名方法、滚动并描边');
  ok(has(S.ss, '.qc-jmp', '.lite .qc-g2'), 'L326 wxss：qc- 跳转条与 .lite 降级');
  // L332
  ok(has(S.hj, 'voice: x.voice === true') && has(S.hw, 'wx:if="{{r.voice}}">语音</text>') && has(S.hs, '.qc-vo', '.lite .qc-vo'), 'L332 历史列表行尾「语音」标（含 .lite）');
  // L319
  store.k = null;
  CACHE.write('boss', 'idA', [{ go: 'plan', n: 2, items: [1, 2, 3, 4, 5] }], 1000);
  const hit = CACHE.read('boss', 'idA', 2000);
  ok(hit && hit.mine[0].items.length === 3 && CACHE.read('boss', 'idB', 2000) === null && CACHE.read('sales', 'idA', 2000) === null && CACHE.read('boss', 'idA', 1000 + CACHE.TTL + 1) === null, 'L319 缓存按岗位＋身份隔开、24 小时过期、条目封顶');
  ok(has(S.ij, 'XC.read(r, idk, Date.now())', 'tdRef: true', 'XC.write(r, idk, d.mine') && !/qc-ref/.test(S.iw + S.is), 'L319 页面：先显缓存、刷新成功写缓存（问469 去 .qc-ref 顶部细线：wxml／wxss 不得再有）');
  // 10-25 本机审查第 5 条：刷新失败一律走出错态（清掉缓存显示出的旧卡），有缓存没缓存表现一致；原钉「有缓存不报错」改为两条失败路径都置 tdErr，且不再有 hit ? { tdRef: false } 的分叉
  ok((S.ij.match(/this\._mine = null; this\.setData\(\{ tdErr: true, tdRef: false \}\); this\._tvSync\(\)/g) || []).length === 2 && !/hit \? \{ tdRef: false \}/.test(S.ij), 'L319 刷新失败：有缓存也走出错态并清掉旧卡（10-25 本机审查第 5 条）');
  // L082
  const shot = Date.UTC(2026, 9, 19, 1, 41);   // 北京 10-19 09:41
  const mv = META.view({ shotAt: shot, docDate: '2026-10-16', place: '太原市小店区' });
  ok(mv && mv.cells[0].v === '10-19 09:41' && mv.cells[1].v === '10-16' && mv.cells[2].v === '3' && mv.cells[2].warn === true && mv.cells[3].v === '太原市小店区', 'L082 四格：拍照时间、单据日期、日期差 3 天标黄、位置');
  ok(META.view({}) === null && META.view({ shotAt: shot, docDate: '2026-10-18' }).cells[2].warn === false && META.view({ shotAt: shot, docDate: '2026-10-18' }).cells[3].v === '未记录', 'L082 没数据不出；差 1 天不标黄；没位置显示未记录');
  META.remember(false); const m0 = META.memo(); META.remember(true);
  ok(m0 === 'n' && META.memo() === 'y', 'L082 授权记忆');
  ok(has(S.nj, 'this._pend = fp', "if (m === 'y') { XM.locate()", '{ loc: this._loc }', 'locChoose(e)', 'meta: XM.view(XM.pick(d))') && has(S.nw, 'locChoose', '允许记录拍摄位置', 'class="qc-meta"') && has(S.ns, '.sp.lite .qc-meta'), 'L082 页面：先问位置、允许才取坐标传 loc、不允许不传、结果数格');
  ok(!/wx\.getLocation/.test(S.nj), 'L082 页面不直接取位置（只经 locate，且仅 memo 为 y）');
  // L330
  const now = 1e12;
  const wv = WATCH.viewMap([{ specKey: 'a', expireAt: now + 46 * 3600000 }, { specKey: 'b', expireAt: now + 1.2 * 3600000 }, { specKey: 'c', ended: true }, { specKey: 'd' }, { specKey: 'e', expireAt: now - 1 }], now);
  ok(wv.a.left === '46' && !wv.a.soon && wv.b.left === '2' && wv.b.soon && wv.c.ended && !wv.d && wv.e.ended, 'L330 剩余小时向上取整、2 小时内标 soon、到期＝已结束、没字段不出');
  ok(has(S.wj, "T.write('tradeWatchRenew'", 'renewWatch', 'wvw: XW.viewMap') && has(S.rw, 'catchtap="renewWatch"', '剩余（小时）', '已结束', '重新盯') && has(S.rs, '.lite .qc-wg'), 'L330 页面：续盯动作、数格、已结束可重新盯、.lite');
  ok(/rules: \[\], wvw: \{\}/.test(S.wj) && !/rules\.map\([^)]*vw/.test(S.wj), 'L330 时限视图另放 wvw，不混进回存的 rules');
  // L331
  const job = SR.decorate({ items: [{ i: 1, n: '查库存', s: 'done' }, { i: 2, n: '生成出账稿', s: 'now' }, { i: 3, n: '提交审批', s: 'todo' }] });
  ok(job.lb === '清单：共 3 项，已完成 1 项' && job.items[0].lb === '已完成：查库存，第 1 项，共 3 项' && job.items[1].lb.indexOf('进行中：') === 0 && job.items[2].lb === '未开始：提交审批，第 3 项，共 3 项' && SR.decorate(null) === null, 'L331 清单一句、逐项状态在前');
  ok(has(S.tw, 'aria-label="{{job.lb}}，{{jobOpen ? \'已展开\' : \'已折叠\'}}"', 'aria-label="{{t.lb}}"') && has(S.tj, 'SR.decorate(JOB.jobCard('), 'L331 页面挂读屏文字');
  // 界面规矩：新增 wxss 里 rpx 取 8 倍数（线宽 1/2rpx 与 4rpx 细线除外）、无「·」串数字
  const css = [S.ss, S.hs, S.is, S.ns, S.rs].map(t => (t.match(/\/\* 问088补 L(?:326|332|319|082|330)[\s\S]*?(?=\n\/\* (?!问088补)|$)/g) || []).join('\n')).join('\n');
  const css2 = css.replace(/font-size:[^;}]*/g, '');
  const odd = (css2.match(/-?\d+rpx/g) || []).filter(x => { const v = Math.abs(parseInt(x)); return v > 4 && v % 8 !== 0; });
  ok(odd.length === 0, 'qc- 新增样式 rpx 取 8 倍数（字号除外）：' + JSON.stringify(odd));
  return fails;
}
const real = load();
const f0 = suite(real, false);
// 撤修反证：每号把修复撤掉，对应断言必须变红
const mut = (label, key, from, to) => {
  const S = Object.assign({}, real); const before = S[key];
  if (before.indexOf(from) < 0) { n++; bad++; console.log('  红 撤修反证 ' + label + '：源文本里找不到要撤的片段（' + from + '）'); return; }
  S[key] = before.split(from).join(to);
  const f = suite(S, true); n++;
  if (f.length) console.log('  ok 撤修反证 ' + label + ' → 变红：' + f[0]); else { bad++; console.log('  红 撤修反证 ' + label + '：撤掉后断言没变红'); }
};
mut('L313', 'sj', 'XB.backText(this._turns, h.rs)', "''");
mut('L326', 'sw', 'bindtap="jumpGo"', 'bindtap="noop"');
mut('L332', 'hw', '<text class="qc-vo" wx:if="{{r.voice}}">语音</text>', '');
mut('L319', 'ij', 'XC.read(r, idk, Date.now())', 'null');
mut('L319 刷新失败出错态（10-25 本机审查第 5 条）', 'ij', 'this._mine = null; this.setData({ tdErr: true, tdRef: false', 'this.setData({ tdErr: true, tdRef: false');
mut('L082', 'nj', "if (m === 'y') { XM.locate()", "if (m === 'y') { XM.locateX()");
mut('L330', 'wj', "T.write('tradeWatchRenew'", "T.write('tradeWatchRenewX'");
mut('L331', 'tw', 'aria-label="{{t.lb}}"', '');
console.log(bad ? 'd3743 有 ' + bad + ' 项红' : 'd3743 问088补 C 组（L313/L326/L332/L319/L082/L330/L331）全部通过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
