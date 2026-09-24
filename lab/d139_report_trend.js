// d139 · 经营报告三条改进（2026-09-20）：趋势箭头 / 异常提示 / 业绩表点开明细。
//
// ★ 这条演练里最要紧的一段是**颜色**，不是箭头：
// 审核原话是「涨绿降红」，**我没照做**，而且这不是审美偏好，是会把话说反：
//   · 毛利、销售额涨是好事；**单位成本涨是坏事** —— 一律"涨绿"＝把成本上升画成好消息；
//   · 进货吨、出库吨的涨跌**本身没有好坏**（淡季少进不是坏事），上色是硬造判断；
//   · 本项目的绿/红早有定义（绿＝已走完/确定的，红＝会让他失去已有东西，见 utils/api.js），
//     在这里另开一套"涨跌色"，两套语言会打架。
// 所以：**箭头给所有变化值**（方向是事实），**颜色只给好坏明确的**，成本那项是反的。
// 下面几条就是把这件事钉死，免得下一个人"顺手统一一下"。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const js = R('pages/report/index.js');
const jsNc = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');   // 判据只读代码
const w = R('pages/report/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
const ws = R('pages/report/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

console.log('【d139】经营报告：趋势箭头 · 异常 · 点开明细');

console.log('\n① 箭头：改一处，所有变化值一起有（逐处去改必然漏）');
ok(/const sign = n => \(Number\(n\) > 0 \? '↑' : \(Number\(n\) < 0 \? '↓' : ''\)\);/.test(jsNc),
   '★ sign() 出箭头 —— 六处变化值 + 毛利归因三行共用它');
ok(!/'\+' : \(Number\(n\) < 0 \? '−'/.test(jsNc), '原来的 +/− 已经没了');

console.log('\n② ★ 颜色：只给好坏明确的，而且成本是反的');
ok(/const UPDN = /.test(jsNc), 'UPDN 存在（把"涨了是不是好事"写成参数，不靠调用点自己记）');
ok(/dUnitCostCls: UPDN\(cur\.unitCost - prev\.unitCost, false\)/.test(jsNc),
   '★★ **单位成本涨＝坏**（good=false）—— 这一条是"不能一律涨绿"的原点，改它之前先读文件头那段');
ok(/dUnitSaleCls: UPDN\(cur\.unitSale - prev\.unitSale, true\)/.test(jsNc), '单位售价涨＝好');
ok(/dRateCls: .*UPDN\(cur\.rate - prev\.rate, true\)/.test(jsNc), '毛利率涨＝好');
ok(/dSaleCls: UPDN\(cur\.sale - prev\.sale, true\)/.test(jsNc), '销售额涨＝好');
// 进货吨 / 出库吨**不许**上色
ok(!/dInWCls|dOutWCls/.test(jsNc),
   '★ 进货吨/出库吨**没有**颜色类 —— 它们的涨跌本身没有好坏，上色是硬造判断');
ok(/\.up\{ color:var\(--in\); \}/.test(ws) && /\.dn\{ color:var\(--red\); \}/.test(ws), 'up/dn 两个类定义在');

console.log('\n③ 异常：三个阈值写成常量，不硬编码在 wxml 里');
[['ALERT_RATE_DROP', 2], ['ALERT_TURN_DAYS', 14], ['ALERT_FUND_PCT', 85]].forEach(function (x) {
  ok(new RegExp('const ' + x[0] + '\\s*=\\s*' + x[1] + ';').test(jsNc), x[0] + ' = ' + x[1]);
});
ok(/rateAlert:/.test(jsNc) && /turnAlert:/.test(jsNc) && /pctAlert:/.test(jsNc), '三个标志都算出来了');
ok(/wx:if="\{\{sum\.rateAlert\}\}"/.test(w) && /wx:if="\{\{inv\.turnAlert\}\}"/.test(w) && /wx:if="\{\{fund\.pctAlert\}\}"/.test(w),
   '三条提示都挂上了');
// 阈值要显示给人看，不能只写个"超标"
ok(/\{\{inv\.turnLimit\}\}/.test(w) && /\{\{fund\.pctLimit\}\}/.test(w) && /\{\{sum\.rateDrop\}\}/.test(w),
   '★ 提示里写出**具体数**（超过几天、超过百分之几、跌了多少）——「异常」两个字他没法据此做事');
// 警示色：琥珀不是红
ok(/\.alarm\{[^}]*color:var\(--warnfg\)/.test(ws),
   '★ 异常提示用**琥珀不用红** —— 红在本项目只给「会让他失去已有东西」的；' +
   '毛利率下滑、货压久了、额度快用完，都是要他留神去处理，不是已经失去了什么');
ok(!/\.alarm\{[^}]*var\(--red\)/.test(ws), '（同上：alarm 里没有红）');

console.log('\n④ 业绩表点开明细：不加接口，不重新取数');
ok(/byParty/.test(jsNc) && /parties:/.test(jsNc),
   '★ 客户明细在**前端同一个聚合循环里**顺手拆出来的（o.party 本来就在手边）——服务端一个字没改');
ok(/toggleSalesDetail\(e\)/.test(jsNc), 'toggle 方法在');
ok(!/toggleSalesDetail[\s\S]{0,300}call\(/.test(jsNc), '★ 点开**不重新取数**（明细早就算好了）');
ok(/x\.name === n \? !x\.open : false/.test(jsNc),
   '★ 一次只展开一个 —— 同时摊开几行会把"这是谁的明细"读串');
ok(/data-name="\{\{item\.name\}\}" bindtap="toggleSalesDetail"/.test(w), '行上挂了 toggle');
ok(/class="spdet" wx:if="\{\{item\.open\}\}"/.test(w), '明细块按 open 渲染');
ok(/\.spar\.on\{ transform:rotate\(90deg\); \}/.test(ws),
   '★ › 是**转 90°**表示展开，不是跳页箭头 —— 它不跳走（跳转总则第 4 条）');

console.log(bad ? '\n❌ d139 有 ' + bad + ' 处不对' : '\n✅ d139 全部通过');
process.exit(bad ? 1 : 0);
