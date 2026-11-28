// d5470 · 问396-A：全站类别色令牌＋「我的」头部／库存页／任务中心 色点（只在标签前加点，数字不染色）。每条带反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram',p),'utf8');
const W=R('app.wxss'),MINE=R('pages/mine/index.wxml'),INV=R('pages/inventory/index.wxml'),N23=R('pages/inventory/n23.js'),TC=R('pages/taskcenter/index.wxml');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
// 1 令牌：色表十二个值，一个不许错
const TOK={'cat-stock':'#5B8DB8','cat-occ':'#C58B52','cat-worth':'#B8A042','cat-quota':'#B86B8C','cat-used':'#C0705E','cat-notice':'#7F78B5','cat-task':'#5E9A78','cat-consign':'#5C9A9C','cat-age1':'#6BA27F','cat-age2':'#B8A042','cat-age3':'#C58B52','cat-age4':'#C0705E'};
const tokOk=(t)=>Object.keys(TOK).every(k=>t.includes('--'+k+':'+TOK[k]+';'));
ok(tokOk(W),'app.wxss 十二个类别令牌色值与色表一致');
ok(!tokOk(W.replace('--cat-quota:#B86B8C','--cat-quota:#B86B8D')),'反证：改一位色值必红');
const dotOk=t=>/\.cd::before\{ content:''; display:inline-block; width:12rpx; height:12rpx;[^}]*border-radius:50%;[^}]*background:var\(--cd\); \}/.test(t);
ok(dotOk(W),'色点＝12rpx 圆（照定稿图）、取 --cd');
ok(!dotOk(W.replace('inline-block; width:12rpx','inline-block; width:32rpx')),'反证：点径改 32rpx（比定稿大） 必红');
ok(!/--cat-consign/.test(MINE+INV+TC+N23),'寄存货令牌本次不上任何页面');
ok(/--cat-consign:#5C9A9C/.test(W)&&!/\.cd-consign[^}]*#/.test(W),'寄存货只建令牌（青瓷），类里只引用令牌不另写色');
// 2 我的头部
const mineOk=t=>/class="mh-bt">\{\{item\.t\}\}/.test(t)&&!/mh-k">(通知（条）|待办（笔）|任务中心（项）)/.test(t)&&!/mh-k[^"]*\bcd\b/.test(t);   // 问911：通知／待办／任务中心三格已去，只剩应收账款一格
ok(mineOk(MINE),'我的头部（问545／问911／问1258-03）：三格不在、播报文字不带色点（没有 cd／cd-notice／cd-used／cd-task）');
ok(!mineOk(MINE.replace('class="mh-bt">','class="mh-bt cd cd-used">')),'反证（问545）：播报文字塞回色点必红');
ok(!mineOk(MINE+'<view class="mh-k">通知（条）</view>'),'反证（问911）：三格加回去必红');
ok(!/class="mh-n[^"]*cd/.test(MINE),'我的：数字不染色（mh-n 不带 cd）');
// 3 库存头部
const hg=(t,l,c)=>t.includes('<text class="hgk cd cd-'+c+'">'+l+'</text>');
const hgOk=t=>hg(t,'占用（吨）','occ')&&hg(t,'可卖（吨）','stock')&&hg(t,'货值（万元）','worth')&&hg(t,'规格','stock')&&hg(t,'暂估（批）','occ');
ok(hgOk(INV),'库存头部：占用／暂估＝琥珀，可卖／规格＝蓝，货值＝黄');
ok(!hgOk(INV.replace('hgk cd cd-stock">可卖','hgk cd cd-occ">可卖')),'反证：可卖错成占用色必红');
ok(!/class="hgv[^"]*\bcd\b/.test(INV),'库存头部：数字 hgv 不染色');
// 4 额度三格
const nOk=t=>/l: '额度'[^}]*cd: 'quota'/.test(t)&&/l: '已使用'[^}]*cd: 'used'/.test(t)&&/l: '存货占用'[^}]*cd: 'occ'/.test(t);
ok(nOk(N23),'额度三格：额度＝玫红、已使用＝赤陶、存货占用＝琥珀');
ok(!nOk(N23.replace("cd: 'used'","cd: 'quota'")),'反证：已使用错成额度色必红');
ok(/class="n23l \{\{x\.cd \? 'cd cd-' \+ x\.cd : ''\}\}"/.test(INV.split('\n')[27]),'额度卡标签按 cd 字段上点，无 cd 的格（超卖、核对）不带点');
// 5 库龄分档
// 清红三1102 项B：问385 G4（f65aaafe）把单位挪进标签「{{item.k}}（吨）」「{{item.k}}货值（万元）」，合并 29562523 与问396-A 合流，代码两行色点都在，锚点改钉现实写法；
// 同严且更严：两行整句钉死（含单位），数字格 agv 不带单位尾巴 agu（单位只在标签）
// 问808：已过预览的库存页把单位挪到分组标题「在库吨数（吨）」「货值（万元）」，标签只留档名；两行都按四档上点（绿→黄→橙→赤陶），数字格不带单位
const agRow=v=>'<text class="agk cd cd-age{{index + 1}}">{{item.k}}</text><text class="agv">'+v+'</text>';
const agOk=t=>t.includes('<view class="n19g">在库吨数（吨）</view>')&&t.includes('<view class="n19g n19g2" wx:if="{{n19L}}">货值（万元）</view>')&&t.includes(agRow('{{item.w}}'))&&t.includes(agRow("{{item.v || '0.000'}}"));
ok(agOk(INV),'库龄分档：单位在分组标题，两行按档位上点，四档按序 绿→黄→橙→赤陶');
ok(!agOk(INV.replace('cd-age{{index + 1}}','cd-age1')),'反证：四档全用同一色必红');
ok(!agOk(INV.replace('在库吨数（吨）','在库吨数')),'反证：分组标题丢单位必红');
ok(!agOk(INV.replace('货值（万元）</view>','货值</view>')),'反证：货值分组丢单位必红');
ok(!agOk(INV.replace('{{item.w}}</text></view>','{{item.w}}<text class="agu">吨</text></text></view>')),'反证：吨数回到数字尾巴必红');
// 问808 审核裁：吨数行与货值行各四个点，依次为四档色（绿、黄、橙、赤陶），两行一一相同；数字本身不上档色
const ageRows=t=>t.split('\n').filter(l=>l.includes('wx:for="{{ages}}"')&&l.includes('class="agc"'));
const rowsOk=t=>{const r=ageRows(t);return r.length===2&&r.every(l=>l.includes('<text class="agk cd cd-age{{index + 1}}">{{item.k}}</text><text class="agv">'))&&!/cd-worth/.test(r.join(''));};
const mapOk=t=>[1,2,3,4].every(n=>new RegExp('\\.cd-age'+n+'\\{--cd:var\\(--cat-age'+n+'\\);\\}').test(t));
const colOk=['#6BA27F','#B8A042','#C58B52','#C0705E'].every((c,i)=>W.includes('--cat-age'+(i+1)+':'+c+';'));
ok(rowsOk(INV),'库龄分档：吨数行与货值行各一行，四个点都按档位（index+1）上色，两行一一相同');
ok(mapOk(W)&&colOk,'库龄分档：档1～4 依次映射 绿 #6BA27F、黄 #B8A042、橙 #C58B52、赤陶 #C0705E');
ok(!rowsOk(INV.replace('cd-age{{index + 1}}">{{item.k}}</text><text class="agv">{{item.v','cd-worth">{{item.k}}</text><text class="agv">{{item.v')),'反证：货值行改回全黄（cd-worth）必红');
ok(!rowsOk(INV.replace('cd-age{{index + 1}}">{{item.k}}</text><text class="agv">{{item.w}}','cd-age{{index + 1}}">{{item.k}}</text><text class="agv cd cd-age{{index + 1}}">{{item.w}}')),'反证：给吨数数字加档色必红');
ok(/class="agv[^"]*\bcd\b/.test(INV.replace('<text class="agv">{{item.v','<text class="agv cd cd-age1">{{item.v')),'反证：给货值数字加档色，原“数字不染色”断言必红');
ok(!mapOk(W.replace('.cd-age3{--cd:var(--cat-age3);}','.cd-age3{--cd:var(--cat-age2);}')),'反证：橙档错映成黄必红');
ok(!['#6BA27F','#B8A042','#C58B52','#C0705E'].every((c,i)=>W.replace('--cat-age4:#C0705E;','--cat-age4:#B8A042;').includes('--cat-age'+(i+1)+':'+c+';')),'反证：赤陶档改成黄必红');
// 问808 复核退回：库龄分档点只在 .n19card 局部覆盖成预览尺寸与色值（8rpx；绿 #436E4D、黄 #B8963A、橙 #C98B4A、赤陶 #C4665A），全站 .cd::before 与 --cat-age 不动
const IW=R('pages/inventory/index.wxss');
const dotLocal=t=>/\.n19card \.agk\.cd::before\{ width:8rpx; height:8rpx; \}/.test(t)&&['#436E4D','#B8963A','#C98B4A','#C4665A'].every((c,n)=>t.includes('.n19card .agk.cd-age'+(n+1)+'{ --cd:'+c+'; }'));
const gapOk=t=>/\.n19card \.agrid\{ margin-top:8rpx; \}/.test(t)&&/\.n19g2\{ margin-top:24rpx; \}/.test(t);
ok(dotLocal(IW),'库龄分档：点 8rpx，四档依次 绿 #436E4D、黄 #B8963A、橙 #C98B4A、赤陶 #C4665A（局部覆盖）');
ok(gapOk(IW),'库龄分档：标签行上距 8rpx、第二组标题上距 24rpx');
ok(/\.cd::before\{ content:\'\'; display:inline-block; width:12rpx; height:12rpx;/.test(W),'全站 .cd::before 仍 12rpx（局部覆盖不牵动其他页）');
ok(!dotLocal(IW.replace('--cd:#C4665A','--cd:#C0705E')),'反证：赤陶档色值错必红');
ok(!dotLocal(IW.replace('width:8rpx; height:8rpx;','width:12rpx; height:12rpx;')),'反证：点回到 12rpx 必红');
ok(!dotLocal(IW.replace('--cd:#B8963A','--cd:#B8A042')),'反证：黄档用回全站色必红');
ok(!gapOk(IW.replace('.n19g2{ margin-top:24rpx; }','.n19g2{ margin-top:32rpx; }')),'反证：第二组标题上距回 32rpx 必红');
ok(!gapOk(IW.replace('.n19card .agrid{ margin-top:8rpx; }','.n19card .agrid{ margin-top:16rpx; }')),'反证：标签行上距回 16rpx 必红');
ok(!/class="agv[^"]*\bcd\b/.test(INV),'库龄分档：数字不染色');
// 6 任务中心
const tcOk=t=>t.includes('<view class="tl cd cd-tc-{{item.g}}">{{item.name}}</view><view class="tn">');
ok(tcOk(TC),'任务中心五格：标签按组上色点');
ok(!tcOk(TC.replace('cd cd-tc-{{item.g}}','')),'反证：去掉色点必红');
const m={mine:'used',exception:'used',waiting:'stock',started:'notice',completed:'task'};
ok(Object.keys(m).every(g=>new RegExp('\\.cd-tc-'+g+'[^{]*\\{--cd:var\\(--cat-'+m[g]+'\\);\\}').test(W)),'任务中心五组映射：该我办＝赤陶、等别人办＝蓝、已开始＝紫、已完成＝绿、有异常＝赤陶（审核裁同色）');
ok(!/class="tn[^"]*\bcd\b/.test(TC),'任务中心：数字不染色');
console.log(bad?'❌ 红 '+bad+'/'+n:'✅ 全绿 '+n+'/'+n);process.exit(bad?1:0);
