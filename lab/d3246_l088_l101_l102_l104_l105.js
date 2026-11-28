// -*- coding: utf-8 -*-
// d3246 · 问088 L088 图像质量门／L101 裁剪默认框／L102 入库单到货单类／L104 结算事实表／L105 导入先给三处。
// 纯函数用合成数据直接测；页面接线用源码静态断言；每个号各有撤修反证（MUT，改回没修的样子后必须红）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
L.mutate({
  small: ['miniprogram/pages/aiask/imgq.js', 'if (side < MIN_SIDE)', 'if (false)'],
  blur: ['miniprogram/pages/aiask/imgq.js', 'px.sharp < BLUR_MIN', 'false'],
  tilt: ['miniprogram/pages/aiask/imgq.js', 'Math.abs(px.tilt) >= TILT_MAX', 'false'],
  padbox: ['miniprogram/pages/aiask/imgq.js', 'const PAD_X = 0.03, PAD_Y = 0.04;', 'const PAD_X = 0.2, PAD_Y = 0.2;'],
  sumloose: ['cloudfunctions/ai/billsum.js', 'Math.abs(tw - sw) <= 0.02', 'true'],
  sumgate: ['cloudfunctions/ai/index.js', "e.sumCheck === true && kind === 'inBill' ? require('./billsum.js').RULE : ''", "require('./billsum.js').RULE"],
  nodedupe: ['cloudfunctions/settle/facts.js', 'dupRemoved: Math.max(0, extracted - kept)', 'dupRemoved: 0'],
  nomiss: ['miniprogram/pages/import/shipattn.js', "if (!String((r && r.truck) || '').trim()) miss.push(no);", ''],
  noprice: ['miniprogram/pages/import/shipattn.js', "if (!String((r && r.priceDate) || '').trim()) price.push(no);", ''],
  nowire: ['miniprogram/pages/aiask/snap/index.js', 'if (fp) this.toCrop(fp); else this.leave();', 'if (fp) this.start(fp); else this.leave();'],
  nokeeper: ['miniprogram/pages/aiask/aisnap.js', "keeper: ['outBill', 'inBill', 'arrive']", "keeper: ['outBill']"]
});
const root = path.join(__dirname, '..');
const Q = require('../miniprogram/pages/aiask/imgq.js');
const SA = require('../miniprogram/pages/import/shipattn.js');
const BS = require('../cloudfunctions/ai/billsum.js');
const FA = require('../cloudfunctions/settle/facts.js');
const AS = require('../miniprogram/pages/aiask/aisnap.js');
const doc = require('../cloudfunctions/ai/doc.js');

// ---------- L088 质量门 ----------
const mk = (w, h, f) => { const g = new Uint8Array(w * h).fill(240); f(g, w, h); return g; };
const text = mk(200, 200, (g, w) => { for (let y = 20; y < 180; y += 12) for (let x = 10; x < 190; x++) if ((x >> 2) % 3) for (let t = 0; t < 4; t++) g[(y + t) * w + x] = 40; });
const flat = new Uint8Array(200 * 200).fill(200);
L.ok(Q.sharpness(text, 200, 200) > Q.BLUR_MIN && Q.sharpness(flat, 200, 200) < Q.BLUR_MIN, '1 清晰度：有字的图高于门槛，无细节的糊图低于门槛');
L.ok(Q.gate({ width: 180, height: 140 }, null).code === 'small' && Q.gate({ width: 180, height: 140 }, null).cells[2].k === '最短边（像素）' && Q.gate({ width: 180, height: 140 }, null).cells[2].v === '140', '2 太小：宽或高小于 200，数格宽、高、最短边');
L.ok(Q.gate({ width: 1280, height: 960 }, { sharp: 3, tilt: 0 }).code === 'blur' && Q.gate({ width: 1280, height: 960 }, { sharp: 3, tilt: 0 }).cells[0].v === '1,280' && Q.gate({ width: 1280, height: 960 }, { sharp: 3, tilt: 0 }).cells[2].v === '低', '3 太糊：数格宽（千分位）、高、清晰度「低」');
const tg = Q.gate({ width: 1280, height: 960 }, { sharp: 500, tilt: -14 });
L.ok(tg && tg.code === 'tilt' && tg.cells[2].k === '倾斜角（度）' && tg.cells[2].v === '14' && tg.tag === '歪斜', '4 歪斜：倾斜角取绝对值，数格宽、高、倾斜角（度）');
L.ok(Q.gate({ width: 1280, height: 960 }, { sharp: 500, tilt: 3 }) === null && Q.gate({ width: 1280, height: 960 }, null) === null && Q.gate(null, null) === null, '5 清晰端正放行；读不出像素放行；没有图片信息放行');
// 倾斜角：把文字行旋转 12 度的合成图，应读出约 12 度
const rot = mk(240, 240, (g, w, h) => { const a = 12 * Math.PI / 180; for (let k = 0; k < 9; k++) for (let x = 20; x < 220; x++) { if (!((x >> 2) % 3)) continue; for (let t = 0; t < 3; t++) { const yy = 40 + k * 22 + t, X = x - 120, Y = yy - 120; const rx = Math.round(X * Math.cos(a) - Y * Math.sin(a) + 120), ry = Math.round(X * Math.sin(a) + Y * Math.cos(a) + 120); if (rx >= 0 && rx < w && ry >= 0 && ry < h) g[ry * w + rx] = 30; } } });
const ang = Q.tiltAngle(rot, 240, 240);
L.ok(Math.abs(Math.abs(ang) - 12) <= 3 && Math.abs(Q.tiltAngle(text, 200, 200)) <= 2, '6 倾斜角估计：旋转 12 度读出 ' + ang + '，端正图读出约 0');

// ---------- L101 裁剪默认框 ----------
const db = Q.defaultBox();
L.ok(db.l <= 0.05 && db.t <= 0.05 && db.r >= 0.95 && db.b >= 0.95 && Q.isDefaultBox(db) && !Q.isDefaultBox({ l: 0.2, t: 0.2, r: 0.8, b: 0.8 }), '7 默认框覆盖整张单据（四边各留不到 5%），不居中放大');
const dr = Q.dragBox(db, 'lt', 0.5, 0.5, 0.2);
L.ok(dr.l === 0.5 && dr.t === 0.5 && dr.r === db.r && Q.dragBox(db, 'rb', 0, 0, 0.2).r >= db.l + 0.2, '8 拖角：只动被拖的两条边，框不小于最小比例');

// ---------- L102 入库单／到货单 ----------
L.ok(AS.typesOf('keeper').map(x => x.t).join('|') === '出库资料|入库单|到货单' && AS.typeOf('inBill').kind === 'inBill' && AS.typeOf('arrive').kind === 'inBill' && AS.typeOf('arrive').dir === 'inbill/', '9 库管类型：出库资料、入库单、到货单；两类云端同走 inBill、上传目录 inbill/');
const mkRaw = tw => ({ truck: '晋A12345', ticketNo: 'RK-1012-03', party: '建龙', rows: [{ spec: 'Φ25×9000', pieces: 20, weight: 40 }, { spec: 'Φ32×12000', pieces: 10, weight: 26.4 }], totalPieces: 30, totalWeight: tw });
const okOut = BS.apply(doc.normalize('inBill', mkRaw(66.4)), mkRaw(66.4));
L.ok(okOut.sumOk === true && okOut.noTotal === false && okOut.sum.weight === 66.4 && okOut.sum.pieces === 30, '10 合计一致：sumOk 为真');
const badOut = BS.apply(doc.normalize('inBill', mkRaw(68.4)), mkRaw(68.4));
L.ok(badOut.sumOk === false && badOut.low.indexOf('rows.0.weight') >= 0 && badOut.low.indexOf('rows.1.pieces') >= 0, '11 合计对不上：sumOk 为假，各行数量标低置信');
const noT = BS.apply(doc.normalize('inBill', { rows: mkRaw(0).rows }), { rows: [] });
L.ok(noT.noTotal === true && noT.sumOk === true, '12 单据没印合计：noTotal，不拦');
const v1 = AS.billView('入库单', badOut), v2 = AS.billView('入库单', okOut);
L.ok(v1.warn && v1.tag === '合计对不上' && v1.totW === '68.400' && v1.totP === '30' && v2.tag === '合计一致' && v2.totW === '66.400' && v1.lines[0].k2 === '行 1 吨数（吨）' && v1.lines[0].v2 === '40.000' && v1.title === '入库单　RK-1012-03', '13 结果页：胶囊、行数格、合计数格（吨三位）照预览');
L.ok(!/合计/.test(doc.sysPrompt('inBill')) && /totalWeight/.test(BS.RULE), '14 不传 sumCheck 时 inBill 的系统提示不变（规则只在开关下追加）');
const ai = L.src('cloudfunctions/ai/index.js');
L.ok(ai.indexOf("system: doc.sysPrompt(kind) + (e.sumCheck === true && kind === 'inBill' ? require('./billsum.js').RULE : '')") >= 0 && /if \(e\.sumCheck === true && kind === 'inBill'\) require\('\.\/billsum\.js'\)\.apply\(/.test(ai), '15 云端接线只在 sumCheck 且 inBill 时生效');
const add = L.src('miniprogram/pages/add/index.js');
L.ok(/snapCarry\(\)/.test(add) && /c\.kind !== 'inBill'/.test(add) && /this\.ocrApply\(\{ fileID: c\.fileID/.test(add), '16 入库登记页读一次带入并只认 inBill');
const sn = L.src('miniprogram/pages/aiask/snap/index.js');
// 问583：问552（11-04 用户原话「跳到计划页，没有返回问 AI…检查有无同类问题并修复」，台账问552；提交 3830ad5ae）把写死的 switchTab 换成 aitoday.routeFrom：真页签照旧 switchTab，业务经理走 add-tool 孪生页能返回。
//   问584-①6：锚点加严——routeFrom 后必须先有空地址守卫、再写带入缓存、再 go（守卫行见 d5961）。
//   只换锚点、判据不变：源码必须经 routeFrom(getRole(), this._t.url, isTabBarPage) 再 go(rt.fn, rt.url…)；运行 routeFrom：库管（BY_ROLE 唯一能拍入库单的岗位）带进入库登记仍是 switchTab /pages/add/index。
const f17 = (sn0, rf) => /if \(fp\) this\.toCrop\(fp\); else this\.leave\(\);/.test(sn0) && /const rt = require\('\.\.\/aitoday\.js'\)\.routeFrom\(require\('\.\.\/\.\.\/\.\.\/utils\/role\.js'\)\.getRole\(\), this\._t\.url, require\('\.\.\/\.\.\/\.\.\/utils\/role\.js'\)\.isTabBarPage\);\s*\/\/[^\n]*\n\s*if \(!rt \|\| !rt\.url\) return;[^\n]*\n\s*try \{ wx\.setStorageSync\(CARRY_KEY,[^\n]*\n\s*require\('\.\.\/\.\.\/\.\.\/utils\/go\.js'\)\.go\(rt\.fn, rt\.url, \{ what: this\._t\.what, hard: true \}\);/.test(sn0) && /sumCheck: true/.test(sn0) && (() => { const r = rf('keeper', '/pages/add/index', u => u === '/pages/add/index'); return !!r && r.fn === 'switchTab' && r.url === '/pages/add/index'; })();
const RF17 = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aitoday.js')).routeFrom;
L.ok(f17(sn, RF17), '17 拍单据页：选图先裁剪，入库单带进入库登记走页签跳转，识别带合计核对');
L.ok(!f17(sn.replace('go(rt.fn, rt.url,', "go('navigateTo', rt.url,"), RF17) && !f17(sn, () => ({ fn: 'navigateTo', url: '/pages/add/index' })), '17 反证（问583）：写死 navigateTo 或库管不走页签必红');
const pk = L.src('miniprogram/pages/aiask/aisnap.js');
L.ok(/keeper: \['outBill', 'inBill', 'arrive'\]/.test(pk), '18 BY_ROLE 库管三类');

// ---------- L104 结算事实表 ----------
const sheets = [{ idx: 1, rows: [{ line: 3, spec: '三级螺纹 25', qty: 40, priceTax: 3450 }, { line: 4, spec: 'a', qty: 1, priceTax: 1 }] }, { idx: 2, rows: [{ line: 11, spec: '三级螺纹 32', qty: 26.4, priceTax: 3520 }, { line: 12, spec: 'b', qty: 1, priceNoTax: 2 }] }];
const f = FA.buildFacts(sheets, 2, 3);
L.ok(f.pages === 2 && f.extracted === 4 && f.deduped === 2 && f.dupRemoved === 2 && f.rows.length === 3 && f.rows[0].no === 'P1-03' && f.rows[2].no === 'P2-11' && f.rows[2].price === 3520, '19 事实表：页数、抽取行数、去重后、去重行数、前 3 行行号 P页-行');
const st = L.src('cloudfunctions/settle/index.js');
L.ok(/perSheet\.push\(\{ idx: perSheet\.length \+ 1, rows: pr \}\)/.test(st) && /rows\.facts = require\('\.\/facts\.js'\)\.buildFacts\(perSheet, rows\.length, 3\)/.test(st) && /facts: rows\.facts,/.test(st), '20 解析只加 facts 字段，去重与比对口径不动（去重仍在 pick.length>1）');
L.ok(/const dedupe = pick\.length > 1;/.test(st) && st.indexOf("const k = (r.ticket || '') + '|' + r.spec + '|' + r.qty + '|' + r.truck;") >= 0, '21 去重口径原样');
const sjs = L.src('miniprogram/pages/settle/index.js');
const fv = new Function(sjs.slice(sjs.indexOf('function factsView'), sjs.indexOf('\nPage(')) + '\nreturn factsView;')();
const vv = fv({ pages: 4, extracted: 38, deduped: 36, dupRemoved: 2, rows: [{ no: 'P1-03', spec: '三级螺纹 25', qty: 40, price: 3450 }, { no: 'P9', spec: 'x', qty: 1234.5, price: 1234567.8 }] });
L.ok(vv.rows[0].qty === '40.000' && vv.rows[0].price === '3,450.00' && vv.rows[1].price === '1,234,567.80' && vv.dupRemoved === 2, '22 页面格式：吨 3 位，单价元 2 位加千分位');
const sw = L.src('miniprogram/pages/settle/index.wxml');
L.ok(sw.indexOf('class="sb-fact"') > sw.indexOf('sb-file') && sw.indexOf('class="sb-fact"') < sw.indexOf('class="sb-stat"') && /已去重 \{\{facts\.dupRemoved\}\} 行/.test(sw) && /行号<\/text>/.test(sw) && /吨位（吨）/.test(sw) && /单价（元\/吨）/.test(sw) && /抽取页数/.test(sw) && /去重后（行）/.test(sw), '23 事实表块在文件行与四宫格之间，文案照预览');
const sx = L.src('miniprogram/pages/settle/index.wxss');
L.ok(/\.lite \.sb-fact/.test(sx), '24 事实表有 .lite 降级');
const lg = L.src('miniprogram/pages/add-tool/logic-settle.js');
L.ok(/function factsView/.test(lg) && /facts: d\.facts \? factsView\(d\.facts\) : null/.test(lg), '25 settle 分包 logic.js 与 index.js 同步');

// ---------- L105 导入先给三处 ----------
const rows = [
  { truck: '晋A1', spec: 'Φ25×9000', pieces: 20, weight: 51.28, priceDate: '2026-10-10' },
  { truck: '', spec: 'Φ25×9000', pieces: 20, weight: 51.28, priceDate: '2026-10-10' },
  { truck: '晋A3', spec: 'Φ25×9000', pieces: 20, weight: 40, priceDate: '2026-10-10' },
  { truck: '晋A4', spec: 'Φ25×9000', pieces: 20, weight: 51.28, priceDate: '' }
];
const at = SA.attention(rows);
L.ok(at.miss === 1 && at.weight === 1 && at.price === 1 && at.total === 3 && at.groups[0].text === '第 2 行' && at.groups[1].text === '第 3 行' && at.groups[2].text === '第 4 行', '26 三处：缺车号第 2 行，吨位对不上第 3 行，单价异常第 4 行');
const many = []; for (let i = 0; i < 30; i++) many.push({ truck: (i === 11 || i === 26 || i === 29) ? '' : '晋A' + i, spec: 'Φ25×9000', pieces: 20, weight: 51.28, priceDate: 'x' });
L.ok(SA.attention(many).groups[0].text === '第 12、27、30 行', '27 行号用顿号连：第 12、27、30 行');
L.ok(SA.attention([{ truck: 'a', spec: '盘螺Φ8', pieces: 5, weight: 9, priceDate: 'x' }]).weight === 0 && SA.attention([]).total === 0, '28 盘螺等无理重规格不算吨位对不上；空表无三处');
const n1 = SA.nextSpot(at, 0), n2 = SA.nextSpot(at, n1.cur), n4 = SA.nextSpot(at, 3);
L.ok(n1.row === 2 && n2.row === 3 && n4.row === 2, '29 逐处查看：依次走到各处并轮回');
const iw = L.src('miniprogram/pages/import/index.wxml');
L.ok(/缺车号（行）/.test(iw) && /吨位对不上（行）/.test(iw) && /单价异常（行）/.test(iw) && /bindtap="viewSpot">逐处查看/.test(iw) && /bindtap="confirm">开始导入/.test(iw) && /wx:if="\{\{att\.total\}\}"/.test(iw) && /id="shr\{\{index\}\}"/.test(iw), '30 导入页卡片：三数格、逐处查看、开始导入，有三处才出');
const ij = L.src('miniprogram/pages/import/index.js');
L.ok(/SA\.attention\(this\.data\.rows\)/.test(ij) && /wx\.pageScrollTo\(\{ selector: '#shr'/.test(ij), '31 导入页接线');
const iwx = L.src('miniprogram/pages/import/index.wxss');
L.ok(/\.lite \.sa-g\.m/.test(iwx) && /\.lite \.shipatt/.test(iwx), '32 导入页卡片有 .lite 降级');

// ---------- 界面静态 ----------
const sxs = L.src('miniprogram/pages/aiask/snap/index.wxss'), swx = L.src('miniprogram/pages/aiask/snap/index.wxml'), awx = L.src('miniprogram/pages/aiask/index.wxml');
L.ok(/\.sp\.lite \.qp/.test(sxs) && /\.sp\.lite \.qb\.k/.test(sxs) && /\.sp\.lite \.tk\.rd/.test(sxs) && /\.sp\.lite \.cropbox/.test(sxs), '33 拍单据新增三块都有 .lite 降级');
L.ok(/\.qb\{[^}]*height:96rpx/.test(sxs.replace(/\s+/g, ' ').replace(/\{ /g, '{').replace(/; \}/g, ';}')) && /\.chd\{[^}]*width:88rpx;[^}]*height:88rpx/.test(sxs.replace(/\s+/g, ' ').replace(/\{ /g, '{')), '34 热区：按钮 96rpx，裁剪角柄 88rpx');
L.ok(/bindtap="snapClose"[^>]*aria-label="关闭"><text class="zx"><\/text><\/view><view class="sht snh sxt">选单据类型<\/view>/.test(awx) && />取消<\/view><view class="qb k"[^>]*>重拍</.test(swx) && />重拍<\/view><view class="qb k"[^>]*>确认</.test(swx) && />重拍<\/view><view class="qb k"[^>]*>带进入库登记</.test(swx), '35 文案：选单据类型（问806 起关闭钮为 zx 图标）、取消／重拍、重拍／确认、重拍／带进入库登记');
L.ok(!/wxtask/.test(L.src('miniprogram/pages/aiask/snap/index.js') + L.src('miniprogram/pages/aiask/aisnap.js') + L.src('miniprogram/pages/aiask/imgq.js') + L.src('miniprogram/pages/import/shipattn.js')), '36 新代码不碰闻喜库');

L.done(__filename, { small: 1, blur: 1, tilt: 1, padbox: 1, sumloose: 1, sumgate: 1, nodedupe: 1, nomiss: 1, noprice: 1, nowire: 1, nokeeper: 1 });
