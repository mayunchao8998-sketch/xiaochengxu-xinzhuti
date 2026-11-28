// d5490 · 问417 我的页头部落地（定稿 问417新.png 甲，去青色）。每条带反证；判据只许更严。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram',p),'utf8');
const X=R('pages/mine/index.wxml'),W=R('pages/mine/index.wxss');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const rule=(t,sel)=>{const i=t.indexOf('\n'+sel+'{');if(i<0)return '';const j=t.indexOf('}',i);return t.slice(i,j+1);};
// 1 标小标：领导、预览中各自一枚，不再是一串字
// 问918（预览通过）：胶囊挪到卡面顶行右端（预览中）、岗位小标在最下行；两枚仍各自一枚，判据不变
// 问1093-27 退回一（问918 用户通过预览）：岗位名改纯文字 mh-rn，只有「预览中」仍是胶囊 mh-role；原钉「岗位名也是胶囊」被问918 取代
const chipOk=t=>t.includes('<text class="mh-role mh-pv" wx:if="{{previewing}}">预览中</text>')&&t.includes('<text class="mh-rn">{{roleName}}</text>')&&!t.includes('<text class="mh-role">{{roleName}}')&&!/roleName \+ '　预览中'/.test(t);
ok(chipOk(X),'岗位名纯文字、「预览中」一枚小标（问918）');
ok(!chipOk(X.replace('<text class="mh-role mh-pv" wx:if="{{previewing}}">预览中</text>','')),'反证：去掉预览中小标必红');
ok(!chipOk(X.replace('{{roleName}}</text>','{{previewing ? roleName + \'　预览中\' : roleName}}</text>')),'反证：退回一串字必红');
const chipCss=rule(W,'.mh-role');
const chipCssOk=t=>/line-height:40rpx/.test(t)&&/border-radius:20rpx/.test(t)&&/padding:0 16rpx/.test(t)&&/rgba\(255,255,255,\.55\)/.test(t)&&/box-shadow:var\(--sh-glass\),var\(--sh-ring\)/.test(t);
ok(chipCssOk(chipCss),'小标：40rpx 行高、20rpx 圆角、左右 16rpx、白玻璃底');
ok(!chipCssOk(chipCss.replace('var(--sh-ring)','0 0 0 1rpx #000')),'反证：小标边线不走令牌必红');
ok(!chipCssOk(chipCss.replace('line-height:40rpx','line-height:42rpx')),'反证：行高 42rpx（非 8 倍数）必红');
// 2 头部不是卡：无圆角、无 backdrop、无投影；白光渐变落在页面上，不染青
const mh=rule(W,'.mh');
const mhOk=t=>/radial-gradient\(ellipse 560rpx 400rpx at 12% 0,rgba\(255,255,255,\.95\)/.test(t)&&!/border-radius/.test(t)&&!/backdrop-filter/.test(t)&&!/box-shadow/.test(t)&&!/overflow:\s*hidden/.test(t);
ok(mhOk(mh),'.mh：中性白光径向渐变，不是圆角卡、无模糊、无投影');
ok(!mhOk(mh.replace('margin:','border-radius:44rpx; margin:')),'反证：头部又加圆角必红');
ok(!/(teal|#2f6b5e|rgba\(\s*(1[0-9]{2}|4[0-9]),\s*(1[5-9][0-9]|2[0-9]{2})\s*,\s*1[0-9]{2}\s*,)/i.test(mh),'头部不染青瓷');
// 3 三数格＝升起的下层面板：上圆角 48rpx 压住头部、面板上沿提亮（border-top 令牌，无投影＝底部不留横线）、底部渐隐进页面
// [问594 重钉前的钉] 问417 甲：.mh-cells 升起面板 margin:32rpx -32rpx 0／圆角 48 48 0 0／内距 40/32/32／底部渐隐 rgba(236,233,227,0)／上沿 border-top var(--white-a10)／无投影；lite 面板 border-top:0。
// 问594 乙（11-05 用户「通过」）取代升起面板：只换基线，判据不变（数格仍标签在上数字在下、走令牌、4pt 网格、不加竖线），并加严到每枚胶囊尺寸与类别色。
// 问911（用户 11-11「全不要这几个功能了，去掉」）：三枚胶囊整块已去，本钉改为「不在」，应收通栏降级版只留通栏去投影
const noPill=t=>!/\.mh-cells|\.mh-c\b|\.mh-c\{|\.mh-c:|\.mh-c\s*\+/.test(t);
ok(noPill(W),'问911：.mh-cells／.mh-c 三枚胶囊样式不在（不留死样式）');
ok(!noPill(W+'\n.mh-cells{ display:flex; }'),'反证：把 .mh-cells 样式加回去必红');
ok(/\.mh\.lite \.mh-ar\{\s*box-shadow:none/.test(W)&&!/\.mh\.lite \.mh-cells\{/.test(W),'降级版：通栏去投影，不再有升起面板规则');
// 4 热区与数格
ok(/\.mh-go\{[^}]*min-height:88rpx[^}]*align-items:center/.test(W),'账号资料热区 ≥ 88rpx');
ok(!/\.mh-go\{[^}]*min-height:(8[0-7]|[1-7][0-9])rpx/.test(W),'反证：热区不得小于 88rpx');
ok(/\.mh-bt\{[^}]*white-space:nowrap/.test(W)&&/class="mh-bt">\{\{item\.t\}\}</.test(X),'问1258-03：播报条文字单行不折行（原应收数格已由播报取代）');
ok(!/·/.test(X.split('<!-- 我的待办')[0].split('class="mh ')[1]||'·'),'头部不用「·」串字');
// 5 不动项：无头像、三格入口与顺序、冻结页签
ok(!/avatar|头像|class="mh-[a-z]*av/.test(X.split('<!-- 我的待办')[0]),'头部不加头像（问112-R）');
const noEntry=t=>!/goNotices|goTodoHere|goTaskCenter|class="mh-cells"|通知（条）|待办（笔）|任务中心（项）/.test(t);
ok(noEntry(X),'问911：通知／待办／任务中心三格入口不在');
ok(!noEntry(X+'<view class="mh-cells" bindtap="goNotices">通知（条）</view>'),'反证：把三格加回 wxml 必红');
const rt=fs.readFileSync(path.join(__dirname,'..','miniprogram/utils/role.js'),'utf8');
ok(/ROLE_TABS/.test(rt),'role.js ROLE_TABS 仍在（哈希另由冻结演练核）');
console.log(bad?'❌ 红 '+bad+'/'+n:'✅ 全绿 '+n+'/'+n);process.exit(bad?1:0);
