// -*- coding: utf-8 -*-
// d5000 · 问327／问357 手动录入入库·前端
//   ① 件数折吨走 utils/specs.js 的 pieceTons（不另抄表）；吨数可手改、3 位小数；盘螺（utils/speckey.js isCoil）无件数字段
//   ② 货主三选一胶囊（不上锁）：界面「本部」落库为物资贸易总部；入参不带金额；盘螺不带件数；带 manualIn 标记
//   ③ 入口：入库页「导入」组里与「导入建龙发货表」并列的「手动录入」行，图标同组；物采、库管、运维可见；半屏不是整页
//   ④ 样式：热区 ≥88rpx、字号走 var(--fs-*)、无「·」串数、无 #FFFFFF、.lite 帧无渐变无 blur
//   反证：--bug 撤修（折吨改自抄、盘螺也显示件数、货主上锁、入口放宽到业务经理、gnew 图标规则退回 .menucard 旧选择器）→ 必须有断言变红
//   清红二1102 项1（审核授权 11-02）：4c 改钉 .page.v7.v7 .mic.gnew，色 #7A7E80、线宽 1.8、圆头，与 .mic.gimp 同色
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d5000_manualin_front.js [--bug]
const fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const MP = path.join(__dirname, '..', 'miniprogram');
const BUG = process.argv.indexOf('--bug') >= 0;
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const D = 'pages/add-tool/sheets/manualin-sheet/';
let MIsrc = rd(D + 'mi.js'), W = rd(D + 'index.wxml'), C = rd(D + 'index.wxss'), CJ = rd(D + 'index.js');
let PW = rd('pages/add/index.wxml'), PJ = rd('pages/add/index.js');
if (BUG) {
  MIsrc = MIsrc.replace("const t = pieceTons(spec, Number(pieces) || 0);", "const t = Number(((Number(pieces) || 0) * 2.5).toFixed(3));");
  W = W.replace('wx:if="{{!coil}}"', '');
  W = W.replace('<view class="chip {{owner === o.owner', '<view class="lock chip {{owner === o.owner');
  PJ = PJ.replace('canManual: isPurchase() || isKeeper()', 'canManual: isPurchase() || isKeeper() || isSales()');
  MIsrc = MIsrc.replace("{ label: '本部', owner: '物资贸易总部' }", "{ label: '本部', owner: '本部' }");
  MIsrc = MIsrc.replace("pieces: coil ? 0 :", "pieces:");
  C = C.replace('height:88rpx; border-radius:44rpx; display:flex', 'height:64rpx; border-radius:44rpx; display:flex');
}
// 把改过的 mi.js 落到临时位置执行（相对 require 改成绝对）
const tmpDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'd5000-'));
const tmp = path.join(tmpDir, 'mi.js');
fs.writeFileSync(tmp, MIsrc.split("'../../../../utils/").join("'" + path.join(MP, 'utils') + "/"));
const MI = require(tmp);
const { pieceTons } = require(path.join(MP, 'utils/specs.js'));
// ① 折吨
ok(MI.tonsFrom('Φ20×12000', 14) === '35.266' && pieceTons('Φ20×12000', 14) === 35.266, '1a 螺纹 Φ20×12000 14 件折 35.266 吨（每件 2.519）');
ok(MI.tonsFrom('Φ16×9000', '180') === (pieceTons('Φ16×9000', 180)).toFixed(3), '1b 折吨与 pieceTons 逐位一致（不另抄表）');
ok(MI.tonsFrom('盘螺Φ8', 5) === '' && MI.tonsFrom('Φ20×12000', 0) === '', '1c 盘螺、件数为 0：不折吨');
ok(MI.cleanTons('12.4809') === '12.480' && MI.cleanTons('1.2.3') === '1.23' && MI.cleanTons('a1b') === '1', '1d 吨数输入最多 3 位小数、去字母和多余小数点（手改后照存）');
ok(MI.cleanPieces('1x4') === '14', '1e 件数只收数字');
ok(!/PIECE\s*=|2\.519/.test(MIsrc), '1f 本组件没有第二份折吨对照表');
ok(/require\('[^']*utils\/specs\.js'\)/.test(rd(D + 'mi.js')) && /require\('[^']*utils\/speckey\.js'\)/.test(rd(D + 'mi.js')), '1g 折吨取自 specs.js、盘螺判断取自 speckey.js');
// 盘螺
ok(MI.isCoil('盘螺Φ8') && !MI.isCoil('Φ20×12000'), '2a isCoil 识别盘螺');
ok(/<view class="c2" wx:if="\{\{!coil\}\}">[\s\S]*?件数（件）/.test(W), '2b 件数数格只在非盘螺时渲染（盘螺没有件数字段）');
ok(/吨数（吨）/.test(W) && !/件数（件）[\s\S]*件数（件）/.test(W), '2c 吨数数格始终在、标签带单位');
// ② 入参
const f = { owner: '物资贸易总部', spec: 'Φ20×12000', pieces: '14', tons: '35.266', date: '2026-10-31', truck: ' 晋A12345 ', warehouse: '闻喜承岳库', party: '山西建龙实业' };
const o = MI.toOrder(f), oc = MI.toOrder(Object.assign({}, f, { spec: '盘螺Φ8', pieces: '5', tons: '12.48' }));
ok(o.mode === 'in' && o.manualIn === true && o.stockOwner === '物资贸易总部' && o.truck === '晋A12345' && o.items[0].pieces === 14 && o.items[0].weight === 35.266, '3a 螺纹入参：入库、manualIn、货主、车牌去空格、14 件 35.266 吨');
ok(oc.items[0].pieces === 0 && oc.items[0].weight === 12.48, '3b 盘螺入参：件数 0、只带吨数');
ok(!/price|amount|Price|Amount|salePrice|cost/.test(JSON.stringify(o)), '3c 入参不含任何金额字段');
ok(MI.OWNERS.length === 3 && MI.OWNERS.map(x => x.label).join('|') === '贸易分公司|集采分公司|物贸本部' && MI.OWNERS[2].owner === '物资贸易总部', '3d 单位三选一：贸易分公司｜集采分公司｜物贸本部（落库物资贸易总部）');
ok(!MI.canSave(Object.assign({}, f, { owner: '' })) && !MI.canSave(Object.assign({}, f, { tons: '0' })) && !MI.canSave(Object.assign({}, f, { truck: ' ' })) && MI.canSave(f), '3e 没选货主、吨数 0、没车牌都不能存；齐了才能存');
ok(!/\block\b|🔒|disabled|锁/.test(W), '3f 单位没有上锁（不是只读行）');
ok(!/pickUnit/.test(W) && !/pickUnit/.test(CJ) && !/<unitseg/.test(W) && /curbook\.js/.test(CJ) && /<picker range="\{\{specNames\}\}"/.test(W) && /<picker range="\{\{warehouses\}\}"/.test(W) && /<picker range="\{\{suppliers\}\}"/.test(W), '3g 问1300-12：单位不另选（无 pickUnit／unitseg），取看板当前账；规格、库房、供货方都是选择行，不是自由输入');
ok(/submitFlow\('addOrder'/.test(CJ) && /triggerEvent\('done'/.test(CJ), '3h 存走 submitFlow(addOrder)，成功抛 done');
// ③ 入口
const grp = (PW.match(/<view class="gh"[^>]*>导入<\/view>[\s\S]*?<view class="gh"/) || [''])[0];
ok(/<view class="gh" wx:if="\{\{canInImport \|\| canOutImport \|\| canManual\}\}">导入<\/view>/.test(PW), '4a 入口组标题仍是「导入」');
ok(/导入建龙发货表/.test(grp) && /<view class="mrow" wx:if="\{\{canManual\}\}" bindtap="openManual">[\s\S]*?<view class="mic gnew"><\/view>[\s\S]*?手动录入/.test(grp), '4b 「手动录入」与「导入建龙发货表」同一组、同一行结构');
// 问807（11-08，全站图标线宽 1.5 单色圆头，集中到 styles/icons.wxss）取代问593 的类别色：基线只换，判据不变——钉死色值、线宽、圆头，两枚入口图标同款笔形规格，且不许回到旧灰 7A7E80
const IC = BUG ? rd('styles/icons.wxss').replace(/\.mic\.gnew(?=[{,])/g, '.mic.gnewx') : rd('styles/icons.wxss');
const icRule = c => (IC.match(new RegExp('\\.mic\\.' + c + '\\{([^\\n]*)')) || [])[1] || '';
const g1 = icRule('gimp'), g2 = icRule('gnew');
const spec1 = r => /stroke='%231F1E1D'/.test(r) && /stroke-width='1\.5'/.test(r) && /stroke-linecap='round'/.test(r) && /stroke-linejoin='round'/.test(r);
ok(g1 && g2 && spec1(g1) && spec1(g2) && !/7A7E80/i.test(g1 + g2), '4c 图标（.mic.gnew、导入行 .mic.gimp，styles/icons.wxss）：单色 #1F1E1D、线宽 1.5、圆头圆角同款（问807 取代问593 类别色）');
const grpRule = (IC.match(/\.mic\.gappr,[^{\n]*\{[^}\n]*background-image:var\(--ic\)\}/) || [''])[0];
const own = f => (rd(f).match(/\.mic\.(gnew|gimp)\s*\{/g) || []).length;
ok(/\.mic\.gimp[,{]/.test(grpRule) && /\.mic\.gnew[,{]/.test(grpRule) && own('app.wxss') === 0 && own('pages/add/index.wxss') === 0, '4c2 新行图标与导入行共用同一条图标底规则（.mic 玻璃底同源），页内与 app.wxss 没有另给 gnew／gimp 单独的底（只换笔形）');
ok(/canManual: isPurchase\(\) \|\| isKeeper\(\)/.test(PJ) && !/canManual:[^\n]*isSales/.test(PJ), '4d 可见岗位：物采、库管（含运维）；业务经理不可见');
ok(/<manualin-sheet wx:if="\{\{canManual\}\}"/.test(PW) && /"manualin-sheet"/.test(rd('pages/add/index.json')), '4e 点开是半屏组件（不跳页），已注册');
ok(/onManualDone\(e\) \{[\s\S]*?manualOpen: false[\s\S]*?loadToday/.test(PJ), '4f 存成功：收半屏、回入库页并刷新列表');
ok(/<sheet neutral="\{\{true\}\}" lite="\{\{lite\}\}"[^>]*title="\{\{confirming \? '确认入库' : '手动录入'\}\}"/.test(W), '4g 用统一半屏壳、中性玻璃、带 .lite');
// ④ 样式
ok(/\.chip\{[^}]*height:88rpx/.test(C) && /\.cb\{[^}]*height:88rpx/.test(C) && /\.fr\{[^}]*height:96rpx/.test(C) && /\.sv\{[^}]*height:96rpx/.test(C), '5a 胶囊、数框 ≥88rpx，行、保存钮 96rpx');
ok(!/#FFFFFF|#fff\b|#FFF\b/i.test(C), '5b 无纯白 #FFFFFF');
ok(!/·/.test(W) && !/·/.test(C), '5c 没有「·」串数');
ok(!/font-size:\s*\d+(rpx|px)/.test(C), '5d 字号全走 var(--fs-*)');
ok(/\.chip\.on\.lite\{[^}]*-webkit-backdrop-filter:none/.test(C) && /\.sv\.on\.lite\{[^}]*backdrop-filter:none/.test(C) && !/\.lite[^{]*\{[^}]*gradient/.test(C), '5e .lite：无 blur、无渐变');
ok(!/background:\s*(#[0-9A-Fa-f]{3,6})[^;]*;\s*color:\s*#fff/i.test(C), '5f 无实心深色胶囊');
ok(!/color:#[0-9a-f]{6}[^}]*\}\s*\.gh/.test(C) && !/说明|提示|教你/.test(W.replace(/<!--[\s\S]*?-->/g, '')), '5g 无说明性灰字');
console.log(bad ? '\n❌ d5000 有 ' + bad + ' 处不对' + (BUG ? '（--bug 应当红：反证成立）' : '') : '\n✅ d5000 全部通过（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;
