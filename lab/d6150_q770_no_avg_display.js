// -*- coding: utf-8 -*-
// 演练 d6150（问770）：成本类「加权均价」「保本价」「最低能卖到」不再出现在界面文案和导出列里。
//   用户令：「保本价那块儿，不要显示，因为现在不能说加权均价」「有没有还是均价的地方，全部修改或者直接不显示」。
//   断言：①盈亏对照／确认卡／审批卡／提计划页／规格展开的 wxml 与展示文案 js（去注释后）没有这些字样；
//         ②服务端 G01 不再下发 beText／minText，亏损确认的 info.text 只剩账面亏；规格对账行不带 avg／bz；
//         ③导出云函数去注释后没有「均价」「保本价」「最低能卖到」列名。
//   不查判断代码里的变量名（beOk、low 等）；价格类均价（平均采购单价、加权单价）与本单先进先出保本价（losspending／profit）另列清单，不在此断言。
// 反证：把本演练放进改前分支（HEAD 的上一版）跑必须红，见交回报告里贴的红绿原文。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6150_q770_no_avg_display.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const noCm = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[\s;,(){}\[\]])\/\/.*$/, '$1')).join('\n');
const BAD = /均价|加权(?!压)|最低能卖到|至少卖到|加权成本|整规格毛利/;
// 审核裁（问770 追加）：「保本价」一词不删（现按先进先出最老批算），文案还原原文；只禁把保本价当「数格」摆出来（标签＋数），故另设 BAD2
const BAD2 = /保本价（元\/吨）|保本价）|["'>]保本价["'<›]|nmk[^<]*保本价|aia-k[^<]*保本价/;
const scan = (f, re) => { const t = noCm(rd(f)), m = re.exec(t); return m ? f + '：「' + m[0] + '」' : ''; };

console.log('\n① 页面 wxml 与展示文案');
const WX = ['miniprogram/pages/detail/index.wxml', 'miniprogram/components/loss-confirm/index.wxml', 'miniprogram/components/pg-approve/index.wxml',
  'miniprogram/components/pg-approve/index.wxml', 'miniprogram/pages/plan/index.wxml', 'miniprogram/pages/add-tool/pg-plan/index.wxml', 'miniprogram/pages/stock/index.wxml'];
for (const f of WX) { const h = scan(f, BAD) || scan(f, BAD2); ok(!h, 'wxml 无均价／保本价数格／最低能卖到：' + f + (h ? ' 命中 ' + h : '')); }
const JS = ['miniprogram/pages/detail/index.js', 'miniprogram/pages/detail/apvcheck.js', 'miniprogram/components/loss-confirm/index.js', 'miniprogram/pages/planapprove/logic.js',
  'miniprogram/pages/planapprove/logic.js', 'miniprogram/utils/recon.js', 'miniprogram/utils/fundsheet.js', 'miniprogram/pages/report/detail.js'];
const RULE3 = "{ n: 3, t: '不低于保本价', src: '成交价低于保本价的单，须领导确认' }";   // L432 规则行是已定稿预览原文，一字照图，必须原样在
for (const f of JS) { const h = scan(f, BAD) || scan(f, BAD2); ok(!h, '展示文案 js 无均价／保本价数格／最低能卖到：' + f + (h ? ' 命中 ' + h : '')); }
ok(noCm(rd('miniprogram/pages/detail/apvcheck.js')).split(RULE3).length === 2, 'L432 规则行原文「不低于保本价」一字照图、恰好一处');
{
  const pw = rd('miniprogram/pages/plan/index.js') + rd('miniprogram/pages/add-tool/logic-plan.js');
  ok(!/floorCards|floorRefresh|qPlanFloor/.test(pw), '提计划页不再有价格底线卡、不再请求 qPlanFloor');
  const pf = noCm(rd('miniprogram/pages/profit/index.wxml'));
  ok(!/aia-k">保本价/.test(pf) && !/aiAdv\.even/.test(pf), '利润试算 AI 参考区间旁不再有保本价格');
}

console.log('\n② 服务端下发');
{
  const LG = require(path.join(ROOT, 'cloudfunctions/api/lossgate.js'));
  const t = LG.lossTextInt(-270000);
  ok(t === '账面亏 2,700 元', 'lossTextInt 只剩账面亏：' + t);
  const api = noCm(rd('cloudfunctions/api/index.js'));
  const i0 = api.indexOf('function planG01'), blk = api.slice(i0, i0 + 6000);
  ok(i0 > 0 && !/beText\s*:|minText\s*:|\bhigh\s*:/.test(blk), 'planG01 输出不再有 beText／minText／high');
  const j0 = api.indexOf('function reconBoard'), rb = api.slice(j0, j0 + 4000);
  ok(j0 > 0 && !/\bavg:\s*be|\bbz:\s*be|bz:\s*null|avg:\s*null/.test(rb), 'reconBoard 规格行不再带 avg／bz');
  // 问770 审核追加：差额（按吨加权平均库龄算的资金成本）也不显示、不下发
  ok(!/\bdiff:\s*be\.fund|diff:\s*null/.test(rb), 'reconBoard 规格行不再带 diff（差额）');
  { const sx = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.wxml'), 'utf8'); const k = sx.indexOf('class="sxg"'); const blk = sx.slice(k, sx.indexOf('</view>\n        <view class="stg"', k));
    // 问1093-39：问805（055d38d00，用户令）把就地展开块 .sxg 整块去掉，改点行弹批次半屏。原判据锚在 .sxg 上，块没了就取不到；改成更严的两路：
    //   ① .sxg 还在（撤修）→ 照原判据（无「差额」「元/吨」、4 个标签格）；② .sxg 不在 → 看板 wxml 全文不许再出现「差额」，且不许有任何 class="sxg" 残留
    const gone = k < 0;
    ok(gone ? (!/差额/.test(sx) && !/class="sxg"/.test(sx)) : (!/差额|元\/吨/.test(blk) && (blk.match(/class="lb"/g) || []).length === 4), gone ? '规格就地展开块已按问805 去掉，看板 wxml 全文无「差额」、无 sxg 残留' : '规格展开区没有「差额」「元/吨」，标签只有货值、库龄两列（4 个标签格）'); }
  { const rj = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/recon.js'), 'utf8'); ok(!/r\.diff|diff:\s*(yuan|DASH|')/.test(rj), 'recon.js 不再读写 diff'); }
}

console.log('\n③ 导出列');
for (const f of fs.readdirSync(path.join(ROOT, 'cloudfunctions/export')).filter(x => /\.js$/.test(x)).map(x => 'cloudfunctions/export/' + x)) {
  const h = scan(f, /均价|保本价|最低能卖到/);
  ok(!h, '导出无均价／保本价列名：' + f + (h ? ' 命中 ' + h : ''));
}
for (const f of fs.readdirSync(path.join(ROOT, 'cloudfunctions/dailyExportMail')).filter(x => /\.js$/.test(x)).map(x => 'cloudfunctions/dailyExportMail/' + x)) {
  const h = scan(f, /均价|保本价|最低能卖到/);
  ok(!h, '日报邮件无均价／保本价列名：' + f + (h ? ' 命中 ' + h : ''));
}
console.log(bad ? '\n❌ d6150 有 ' + bad + ' 处不对' : '\n✅ d6150 全部 ' + n + ' 条通过');
process.exit(bad ? 1 : 0);
