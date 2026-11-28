// d5415 · 问395 G1b：report 数值单位进标签／长名不竖排不叠压／数列不折断／导出单底部与截至单行；aimem 主题页小标做成中性细边小标、AI 产出标左缘 32rpx（每条带反证）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/'+p),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const RJ=R('report/index.js'),RX=R('report/index.wxml'),RS=R('report/index.wxss'),AS=R('aimem/index.wxss');
const rule=(t,sel)=>{const m=t.match(new RegExp('(^|\\n)'+sel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\{([^}]*)\\}'));return m?m[2]:'';};

// 385-09 单位进标签
const unitInLabel=j=>/card\('rate', '毛利率（%）'/.test(j)&&/card\('tons', '出库量（吨）'/.test(j)&&/card\('sale', '销售额（万元）'/.test(j)&&!/ \+ ' 吨'\)\)\)/.test(j)&&!/\+ ' 万'\)\)/.test(j)&&/diffOf\(\(\) => Sd\.quantityMilli - C\.quantityMilli, d => signed\(d, tonsOf\(Math\.abs\(d\)\)\)\)/.test(j)&&!/个百分点'\)\),/.test(j.split('const cards')[1].split('异常提示条')[0]);
ok(unitInLabel(RJ),'385-09：四数格单位写进标签，数值与较比较期差值不带单位');
ok(!unitInLabel(RJ.split("'毛利率（%）'").join("'毛利率'")),'反证：标签去掉单位必红');
ok(!unitInLabel(RJ.replace("signed(d, tonsOf(Math.abs(d)))","signed(d, tonsOf(Math.abs(d)) + ' 吨')")),'反证：差值带回「 吨」必红');
// 2026-11-16 问1104-33 重钉：问965 E（e000530dd）把「谁卖的」改成「名字｜出库（吨）」两列、按规格去掉 FIFO／每吨毛利／合计毛利列（毛利与扣资金成本不再在这张表里），判据只换到现行写法：单位在表头、行内数值不带「 吨」、待核量标签带单位
const rows=x=>!/\{\{item\.tons\}\} 吨/.test(x)&&!/\{\{v\.pending\}\}<text class="lu"/.test(x)&&!/待核/.test(x)&&/<text>谁卖的<\/text>/.test(x)&&/<text class="c0">业务经理<\/text><text class="c">出库（吨）<\/text>/.test(x);   // 问1184-03 分诊：现行写法＝「谁卖的」标题＋表头「业务经理｜出库（吨）」，整页不再有「待核」（问1166），原 bhn／bht／待核量判据随之换成更严的「无待核」
ok(rows(RX),'385-09：列表行与谁卖的表头单位在标签、行内数值不带单位');
ok(!rows(RX.replace('<text class="c">{{item.tons}}</text>','<text class="c">{{item.tons}} 吨</text>')),'反证：行内数值带回「 吨」必红');
// 问567（用户令「不要均价」）：按规格表去掉均售价（元/吨）一列，其余列逐字照旧
const th=x=>(x.match(/<view class="tr th"><text class="c0">规格<\/text><text class="c">出库（吨）<\/text>/g)||[]).length===1;   // 问1184-03 分诊：「集采分公司只看吨的表」随去钱代码删除，按规格表只剩完整表一处，由「≥2」改成恰为 1（更严）   // 两处：集采分公司只看吨的表（问199-己8）与完整表（带毛利列），两处表头都带单位
ok(th(RX),'385-09：按规格表头带单位（问965 E 现行：规格｜出库（吨），两处表头）');
ok(!th(RX.replace(/(<view class="tr th"><text class="c0">规格<\/text><text class="c">)出库（吨）/,'$1出库')),'反证：表头去单位必红');
// 385-16/17/18（长名省略、数列加宽到 1200rpx）与 d3707/d3777 原判据冲突，已回退页面，列审核裁定，本演练不再断言
// 截至单行
const stp=t=>/white-space:nowrap/.test(rule(t,'.stp'))&&/max-width:100%/.test(rule(t,'.stp'));
ok(stp(RS),'问161：截至…（北京时间）印记不折行');
ok(!stp(RS.replace('.stp{white-space:nowrap;','.stp{')),'反证：去 nowrap 必红');
// 自选日期格整串
const dt=t=>/white-space:nowrap/.test(rule(t,'.xv'))&&/flex:4 1 0/.test(rule(t,'.xcell'))&&/flex:3 1 0/.test(rule(t,'.xcell:last-child'));
ok(dt(RS),'问161：起止日期格不折行、起止格比天数格宽，完整显示 2026-10-01');
ok(!dt(RS.replace('flex:4 1 0','flex:1 1 0')),'反证：起止格改窄必红');
// 导出单底部
const ft=t=>{const f=rule(t,'.xfoot');return /padding:0 0 16rpx/.test(f)&&!/padding:0 32rpx/.test(f)&&/margin:16rpx 0 32rpx/.test(rule(t,'.xcells'));};
ok(ft(RS),'导出单底部：数格与按钮间 32rpx、按钮补底 16rpx（壳已给安全区与左右 32rpx）');
ok(!ft(RS.replace('.xfoot{width:100%;padding:0 0 16rpx;','.xfoot{width:100%;padding:0 32rpx;')),'反证：改回左右 32rpx 必红');
// aimem
const tg=t=>/border:1rpx solid/.test(rule(t,'.tg'))&&/border-radius:20rpx/.test(rule(t,'.tg'))&&/padding:0 16rpx/.test(rule(t,'.tg'));
ok(tg(AS),'aimem 定稿：你说的／刚记住 做成中性细边小标');
ok(!tg(AS.replace('border:1rpx solid var(--sand-a4);','')),'反证：去边必红');
const at=t=>/margin:0;/.test(rule(t,'.aitag'));
ok(at(AS),'aimem：AI 产出标左缘贴页边 32rpx（不再多缩 16rpx）');
ok(!at(AS.replace('min-height:48rpx;margin:0;','min-height:48rpx;margin:0 16rpx;')),'反证：改回 0 16rpx 必红');
console.log(`d5415 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
