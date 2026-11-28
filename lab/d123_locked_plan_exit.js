// d123 · 锁价单必须在「我的计划」上就有出路（2026-09-20 N1）。**涉钱且不可逆，这条不许被弄丢。**
// 2026-09-27 72b ①（审核 5de）：用户令取消锁货锁价 3 天期限（72）——①第一条翻成反向：myplan 不再写「满 3 天未提货自动退回」（先去掉注释再查，
// 原来靠注释里残留的这句假绿）；出路（补司机车牌、出提货申请单）照旧要在卡上。下面病根是 09-20 的原话，留着说明为什么要出路。
// 病根：客户在 myplan 上被告知「满 3 天未提货自动退回」，而这一页三个按钮是
// 「去修改 / 撤回 / 申请撤回」——**没有一个是「去提货」**。解法藏在「提计划」页签里某张卡的
// actionsheet 里，而那个页签名完全不提示能对已锁的单动手。
// 最坏的一种：他以为唯一出路是「撤回」——**而撤回恰恰是他最不想要的结果**；不撤就干等到第 3 天，货和价一起退回。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d123】锁价单的出路');

const mj = R('pages/myplan/index.js'), mw = R('pages/myplan/index.wxml'), pj = R('pages/plan/index.js');

console.log('\n① 警告在哪，出路就在哪');
ok(!/满 3 天未提货自动退回/.test(mj.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')), '72b：myplan 不再写「满 3 天未提货自动退回」（去掉注释再查；用户令取消 3 天期限）');
ok(/canLockAct: st === 'locked'/.test(mj), 'locked 态标出来了');
const lockBlk = (mw.match(/wx:if="\{\{item\.canLockAct\}\}"[\s\S]*?<\/view>\s*<view class="mp-acts[^"]*" wx:elif/) || [''])[0];
ok(/catchtap="goLockFill"/.test(lockBlk), '卡上有「补司机车牌」入口');
ok(/catchtap="issuePickupHere"/.test(lockBlk), '卡上有「出提货申请单」入口');

console.log('\n② 复用现成接口，不新造');
const PAU = R('utils/planActs.js');   // 2026-09-23 待办 C1：出单动作搬进 utils/planActs.js（详情钉底栏同一个函数）
ok(/PA\.issuePickup\(/.test(mj) && /(call|submitFlow)\('issuePickup'/.test(PAU), "出单走现成的 issuePickup（经 utils/planActs.js）");
ok(/mode=lockfill/.test(mj), '补司机走 plan 的 lockfill 编辑态（plan:139 已就绪）');
ok(/fillLockTrucks/.test(pj), 'plan 那条 fillLockTrucks 还在（加近路，不是搬走）');
ok(/itemList: \['补司机车牌', '去提货'\]/.test(pj) && /PA\.issuePickup\(p, this\._actHost\(\)\)/.test(pj), 'plan 原来那份 actionsheet 一条没删（C1 返修：叫法统一「去提货」，走 planActs 同一个函数）');

console.log('\n③ 四项不齐：按钮先不亮 + 原因写在按钮上（别让他点一次才知道）');
ok(/lockReady/.test(mj), '算了一个 lockReady（车牌/姓名/电话/证件号四项齐不齐）');
ok(/driverIdNo/.test(mj), '证件号也算进去了——服务端出单那道拦是四项，不是三项');
ok(/wx:if="\{\{item\.lockReady\}\}"/.test(lockBlk) && /补齐司机才能出单/.test(lockBlk),
   '不齐时换成不可点的「补齐司机才能出单」，原因就写在按钮上');
const offBtn = (lockBlk.match(/<view class="[^"]*\bmp-btn off"[^>]*>/) || [''])[0];
ok(offBtn && !/catchtap|bindtap/.test(offBtn), '不可用那颗没挂任何 tap（灰的就该点不动）　' + offBtn.slice(0, 50));
ok(/\.mp-btn\.off\{/.test(R('pages/myplan/index.wxss')), '有压灰样式');

console.log('\n④ 同一个动作，两处名字一个字不差（不然他以为是两件事）');
// 2026-09-24 C6（清单 A2）：提计划页那行说明「可补司机车牌、去提货」随状态词改读 st 删了（1.16 说明句）——剩三处按钮 / 状态行同名，且提计划页不再出另一种叫法
ok(!/可补司机车牌/.test(pj) && /catchtap="issuePickupHere">去提货</.test(mw) && /'去提货' : '去提货'|: '去提货'\}\}/.test(R('pages/planexport/index.wxml')) && /key: 'issuePickup', label: '去提货'/.test(R('pages/detail/index.js')), '同一个动作同名「去提货」：我的计划卡、提货页、详情钉底栏（C1 返修；提计划页那行说明 C6 已删）');
ok(/'出提货申请单', content: '锁的货和价原样转成提货申请单。确定？'/.test(mj.replace(/\s+/g, ' ')) ||
   /锁的货和价原样转成提货申请单/.test(mj) || /锁的货和价原样转成提货申请单/.test(PAU), '确认文案沿用 plan:309 那句，不另写一句');

console.log('\n⑤ N2：去修改要落到那一张，不是落到列表顶部');
ok(/goEdit\(e\)/.test(mj) && /planEdit = id \? \{ id: id, mode: 'mine' \}/.test(mj), 'goEdit 带上这张单的 id（目标端 plan:139 早就能接）');
ok(/mode: 'mine'/.test(mj),   // 2026-09-24 C13-5：改哪张走 globalData.planEdit，不再拼 URL
   '按客户改自己的单传 mode=mine');

console.log('\n⑥ 防重复点');
ok(/function issuePickup\(p, host\) \{\n  if \(!p \|\| host\.isBusy\(\)\) return;/.test(PAU) && /isBusy: function \(\) \{ return !!page\.data\.busyId; \}/.test(PAU), '出单中不给再点（涉钱不可逆；planActs 的 isBusy 看页面 busyId）');

console.log(bad ? `\n❌ d123 有 ${bad} 处不对` : '\n✅ d123 全部通过');
process.exit(bad ? 1 : 0);
