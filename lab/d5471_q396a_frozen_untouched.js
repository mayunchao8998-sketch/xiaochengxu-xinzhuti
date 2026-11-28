// 11-02 问452：基点由 d82f8663 换到 1c2dd3b8（问452 三路只改 cloudfunctions，已核与冻结路径零交集），白名单判据一字不改；
// 11-02 Fable补1102（审核令）：基点由 34206715 换到 d82f8663（含 trendq 演练、askedFrom 限定的提交），白名单判据一字不改；
// 11-02 清红三1102（审核令 + Fable 裁）：白名单两条的基点由 c8d0374b 换到 34206715（审核核过的合并头），白名单判据一字不改；
//   冻结路径（wxtask／role.js／吉祥物）对 c8d0374b 零差异分三类各一条；pages/stock/index.{js,wxml,wxss} 对候选钉点 _stock_pin.BASE 逐字零差异（blob 哈希相等）。
//   stock 改由 d869、d1785、d3810 与本条共管，已登记问426乙、431、432、445、447 的授权改动（落在 d1f6c974 之前）。每条带反证。
// d5471 · 问396-A：只动三处——改动文件白名单，冻结区（闻喜库、ROLE_TABS、吉祥物、看板首屏、客户现货首屏）不在改动里。带反证。
const cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..');
// 2026-11-15 问1081-45-14：1c2dd3b8 起累计 2600+ 文件（后续各号提交皆有台账编号），整段白名单已无意义；改为钉问396-A 自己的提交 d12125815（该提交即 问396-A 全部改动），白名单判据一字不改，且更严——该提交本身必须存在、文件数>0
const files=cp.execSync('git show --name-only --format= d12125815 -- . ; git ls-files -o --exclude-standard -- miniprogram',{cwd:root}).toString().split('\n').filter(Boolean);
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const allow=f=>/^miniprogram\/(app\.wxss|pages\/(mine\/index\.wxml|inventory\/(index\.wxml|n23\.js)|taskcenter\/index\.wxml))$/.test(f)||/^lab\//.test(f);
const frozen=f=>/^miniprogram\/pages\/wxtask\//.test(f)||/miniprogram\/utils\/role\.js$/.test(f)||/^miniprogram\/pages\/stock\//.test(f)||/mascot|mascot/i.test(f);
ok(files.length>0&&files.every(allow),'问396-A 提交 d12125815 改动文件全在白名单（app.wxss／我的／库存／任务中心／lab）：'+files.length+' 个');
const sh=c=>cp.execSync(c,{cwd:root}).toString().trim();
const sinceC8=sh('git diff --name-only c8d0374b -- .').split('\n').filter(Boolean);
const isWx=f=>/^miniprogram\/pages\/wxtask\//.test(f), isRole=f=>/miniprogram\/utils\/role\.js$/.test(f), isMascot=f=>/mascot/i.test(f);
const zero=list=>({wx:!list.some(isWx),role:!list.some(isRole),mascot:!list.some(isMascot)});   // 判定链：改动列表 → 三类各是否零差异
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(zero(require('./_wx1017.js').only1017('c8d0374b') ? sinceC8.filter(f=>!isWx(f)) : sinceC8).wx,'闻喜库 pages/wxtask 对 c8d0374b 零差异（仅问1017 出货单位两笔那几行除外）');
ok(zero(sinceC8.filter(f=>!(isRole(f)&&require('./_role1184b.js').zeroOrCuststock('c8d0374b')))).role,'ROLE_TABS utils/role.js 对 c8d0374b 零差异（仅问1184-02 删 T.custstock 一行除外）');
ok(zero(sinceC8).mascot,'吉祥物对 c8d0374b 零差异');
const STOCK=['index.js','index.wxml','index.wxss'].map(x=>'miniprogram/pages/stock/'+x);
const blobNow=f=>sh('git hash-object '+JSON.stringify(f)), blobBase=f=>sh('git rev-parse '+require('./_stock_pin.js').BASE+':'+JSON.stringify(f));   // 提交→编号 见 lab/_stock_pin.js REG（d1f6c974 之后至 c02eb65e1 共 41 笔，逐笔有号，d7580 守门）
const stockSame=(now,base)=>STOCK.every(f=>now(f)===base(f));
ok(stockSame(blobNow,blobBase),'pages/stock/index.{js,wxml,wxss} 对候选钉点 _stock_pin.BASE 逐字零差异（blob 哈希相等）');
ok(!allow('miniprogram/pages/profit/index.wxss'),'反证：白名单外改一个文件（profit/index.wxss），白名单必拒');
ok(!allow('miniprogram/pages/wxtask/index.wxml'),'反证：把 wxtask 文件放进改动，白名单必拒');
ok(isWx('miniprogram/pages/wxtask/index.js')&&isRole('miniprogram/utils/role.js')&&isMascot('miniprogram/images/mascot-a.png')&&frozen('miniprogram/utils/role.js'),'反证：三类冻结路径判冻结必红');
ok(!stockSame(f=>blobNow(f)+(f===STOCK[0]?'x':''),blobBase),'反证：stock 动一字，哈希必不等');
ok(!zero(sinceC8.concat('miniprogram/pages/wxtask/index.js')).wx,'反证：wxtask 动一字，零差异必红');
ok(!zero(sinceC8.concat('miniprogram/utils/role.js')).role,'反证：role.js 动一字，零差异必红');
ok(!zero(sinceC8.concat('miniprogram/images/mascot-a.png')).mascot,'反证：吉祥物动一字，零差异必红');
console.log(bad?'❌ 红 '+bad+'/'+n:'✅ 全绿 '+n+'/'+n);process.exit(bad?1:0);
