// d127 · 改错从八步压成三步（2026-09-20，规格 docs/规格-改错压成三步-20260920.md）。
// 用户原话（§0.26）：「**不要怕用户犯错，我们要有解决用户错误的能力**」。
// 原来八步里第 4–8 步全是界面造成的；**第 5 步最坏**——他得先判断要改的字段属于「申请修改」
// 还是「申请改吨数/价格」，才知道点哪个按钮。现在系统自己判，**类型名一个字都不出现在界面上**。
const fs = require('fs'), path = require('path');
const Module = require('module'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };
const seen = p => R(p).replace(/<!--[\s\S]*?-->/g, '');

console.log('【d127】改错三步');

const js = R('pages/detail/index.js'), w = seen('pages/detail/index.wxml'), ws = R('pages/detail/index.wxss');

console.log('\n① 入口长在错的数旁边，不在页底按钮区、不在另一页');
ok((w.match(/bindtap="openFix"|catchtap="openFix"/g) || []).length >= 5, '多条可改的行各自挂了「改」　得 ' + (w.match(/openFix/g) || []).length);
ok(/class="fix"/.test(w), '「改」字就在值旁边');
ok(/data-f="weight"/.test(w) && /data-f="pieces"/.test(w), '货物行的吨数/件数各自可改（那正是最常错的两个数）');
ok(/data-was=/.test(w), '带上原值——弹层里「现在 → 改成」两行摆一起，不用他自己记');

console.log('\n② 界面上不出现内部状态名（封账/解封跟他要干的事无关）');
const sheetBlk = (w.match(/<sheet[\s\S]*?<\/sheet>/g) || []).join('');
['封账', '解封', 'unseal', 'edit 申请', '申请类型'].forEach(t => {
  ok(sheetBlk.indexOf(t) < 0, '弹层里没有「' + t + '」');
});
// 2026-09-20 改：行上不再标「要领导批」。服务端所有字段改动一律走领导会签（api:1664
// 「照样领导批、强留痕」），只标在客户名/日期两行＝在说"别的行不用批"，是假区分。
ok(!/class="fixneed"/.test(w), '行上不标「要领导批」——一律要批，标两行＝假区分');
ok(/sub="改完要领导批准"/.test(w), '要批这件事由弹层副标题说一次（不提前解释、也不重复说）');

console.log('\n③ 系统自己判走哪条（真跑路由表，不读源码）');
const src = R('pages/detail/index.js');
const fn = new Function('return ' + (src.match(/_fixRoute\(field\) \{[\s\S]*?\n  \},/) || [''])[0].replace(/^_fixRoute\(field\) \{/, 'function (field) {').replace(/,$/, ''))();
const mk = sealed => ({ data: { o: {}, sealed: sealed } });
[['driver', false, false], ['driverPhone', false, false], ['driverIdNo', false, false],
 ['truck', false, false], ['ticketNo', false, false], ['remark', false, false]].forEach(([f]) => {
  const r = fn.call(mk(false), f);
  ok(r.needApprove === false && r.type === 'edit', f + '（不动账）→ 直接改、不进审批');
  const r2 = fn.call(mk(true), f);
  ok(r2.needApprove === false && r2.type === 'edit', f + '：封了账也还是直接改（它不动账）');
});
['weight', 'pieces', 'party', 'date'].forEach(f => {
  const r = fn.call(mk(false), f);
  ok(r.needApprove === true && r.type === 'edit', f + '（动账·未封账）→ 要批，走 edit');
  const r2 = fn.call(mk(true), f);
  ok(r2.needApprove === true && r2.type === 'unseal', f + '（动账·已封账）→ 要批，走 unseal　**他看到的完全一样**');
});

console.log('\n④ 按钮把后果写出来，不弹二次确认');
// 「保存」是界面在替一个不存在的功能说话：服务端没有自动落地分支，点完还在等领导批。
// 他点「保存」以为办完了就走——界面说谎里最坏的一种。一律「提交给领导」。
ok(/'提交中…' : '提交给领导'/.test(w), '按钮一律写「提交给领导」，把后果写出来');
ok(!/'保存'/.test((w.match(/class="fixsub[\s\S]*?<\/view>/) || [''])[0]), '弹层里不出现「保存」');
ok(/okSign\('已提交.*等领导批/.test(js), '提交后那句也说清等谁（三段式，含单号）');
ok(!/showModal|modal\(/.test((js.match(/submitFix\(\)[\s\S]*?\n  \},/) || [''])[0]), 'submitFix 里不弹二次确认框');

console.log('\n⑤ 走现有 applyRequest，服务端校验一条不减');
const sub = (js.match(/submitFix\(\)[\s\S]*?\n  \},/) || [''])[0];
ok(/(call|submitFlow)\('applyRequest'/.test(sub), '走现成的 applyRequest，不新造服务端口');
ok(/payload.changes = \{ fields:/.test(sub) && /payload.diffs = /.test(sub), '载荷形状与 pages/request 那条路一样（changes.fields/items + diffs）');
ok(/pages\/request\/index/.test(js), 'pages/request 整页保留（多字段一起改、从待办进来仍走它）；回退＝把 bindtap 改回 goRequest');

console.log('\n⑥ 容错三问');
ok(/跟现在一样，没改动/.test(sub), '填了个和原值一样的 → 说清楚，不白提一条申请');
ok(/fixWhyRequired && why\.length < 2/.test(sub), '动账的必填原因（要留痕给领导判断）');
ok(/fixWhyRequired: r\.needApprove/.test(js), '不动账的选填——别让 100% 的人为 1% 付代价');
ok(/fixErr: String\(/.test(sub), '失败写在弹层里，表原样留着（他填的数一个不丢）');
ok(/if \(d\.fixBusy\) return;/.test(sub), '提交中不重复点');
// 2026-09-20 改：原断言钉的是「点了弹一句明话」，那还是"点了才被拒"。规格第三节要求的是
// **那一行自己说话**：「36.420 → 38.200 等领导批 · 撤回」。所以这里反过来钉两件事——
// 弹框拦**不许回来**，行内三件**不许被下一个人删掉**（闸要双向）。
// 只看 openFix 这条路：页底那几颗老按钮（申请修改/作废/撤销结算）仍走 goRequest，
// 它们在有待审申请时照样要给一句明话——那条弹框是对的，不在本条范围里。
const ofx = (js.match(/\n  openFix\(e\) \{[\s\S]*?\n  \},/) || [''])[0];
ok(ofx.length > 100, 'openFix 取到了');
ok(!/modal\(/.test(ofx.replace(/[\s\S]*?const r = this\._fixRoute/, '')) && !/这张单在等审批/.test(ofx),
   '点那一行的「改」不再弹框把他拦回来（点了才被拒＝没干完活）');
ok(/pendFix\.\w+\.to/.test(w) && /pendItems\[index\]\.[wp]\.to/.test(w), '那一行原地显示「→ 改成什么」（表头行 + 货物行都有）');
ok(/等领导批/.test(w), '那一行自己说「等领导批」，不用他去猜为什么不能改');
ok(/class="fxc"[^>]*catchtap="cancelReq"/.test(w), '「撤回」就在旁边（提错了能自己收回）');
ok(/pendingReq\.mine/.test(w), '撤回只给本人——跟服务端 cancelRequest 同口径');

console.log('\n⑦ 不可改的不做成可点样');
ok(/canFix \? 'fixable' : ''/.test(w), '没权限的人根本不渲「改」');
// canFix / canFixItems 算在 js 里（规格第五节），wxml 不写条件表达式；
// 这三条把「什么时候不给改」钉死：没权限、有待审申请、已结算。
ok(/canApply === true && !d\.pendingReq/.test(js), '有待审申请时一行都不给改——服务端一张单只收一条申请，给了就是点了必被拒');
ok(/canFixItems: base && !d\.hasSettled/.test(js), '已结算整单不给改明细（服务端对任意一行 settled 就拒改明细）');
ok(/if \(!this\.data\.canFix\) return;/.test(js), 'openFix 自己也闸一道——bindtap 是无条件挂的，闸写在 wxml 每行必漏');
ok(/\.line\.fixable:active/.test(ws), '可改的行才有按压反馈');

console.log('\n⑧ 已结算那一半：不给改，但要说清现在能干什么（2026-09-20 审核定的措辞，逐字）');
ok(/这一笔已经结算，数改不了。先申请撤销结算，领导批了就能改。/.test(w), '可撤的那一支：说状态 + 说后果 + 说下一步 + 说等谁');
ok(/这一笔已经封账，在小程序里改不了。要动得找运维。/.test(w), '封账那一支：给他唯一真实的出路，不写「请联系管理员」');
// 判据必须是 sealed，不是 locked：服务端 actApplyRequest 里
// `if (sealed && type === 'unsettle') return fail(FROZEN_MSG)` 认的是 sealed；
// locked = sealed && !unsealed，按 locked 分支的话，解封过的封账单会显示成"可以撤"，点了必被拒。
ok(/wx:if="\{\{canApply && hasSettled && !sealed\}\}"/.test(w), '可撤那一支的判据是 sealed，不是 locked（否则解封过的封账单会得到一颗死按钮）');
ok(/wx:elif="\{\{canApply && hasSettled && sealed\}\}"/.test(w), '封账那一支同上，两支互斥');
ok(!/(已结算|已封账)[^<]{0,40}(9 ?月|老单|早期)/.test(w), '两句话都不提日期、不说「老单」——settleFrozen 取不到结算时刻的单一样算封账，今天的单也会落进来');
ok(/申请撤销结算/.test(w) && (w.match(/申请撤销结算/g) || []).length >= 2, '行内那个入口与页底那颗按钮逐字同名（名字是接口，指一个不存在的东西比不指路更糟）');

console.log('\n⑧之三 locked / sealed 不许再混（两个名字都像，这类混淆会再犯）');
// 服务端三处认的都是 sealed：actApplyRequest 的 unsettle 支、actUnsettleSale 的 settleFrozen。
// 前端凡是"撤销结算 / 封账"相关的显示条件必须同口径，否则就是一颗点了必被拒的按钮，
// 而撤销结算是已结算单唯一的出路——判错＝把唯一的门画在墙上。
// 2026-09-20 改：页底那颗「申请撤销结算」已撤（同屏和 .fixno 里那个同名同动作同判据，出现两次）。
// 现在只剩一颗页底按钮（撤销销售结算）+ 一个长在错的数旁边的行内入口。
const unsBlocks = (w.match(/<view class="btns[^>]*wx:if="[^"]*"[^>]*>\s*(?:<view class="gcap[^"]*">\s*)?<button[^>]*bindtap="unsettle(Sale)?"/g) || []);
ok(unsBlocks.length === 1 && /unsettleSale/.test(unsBlocks[0]), '页底只剩「撤销销售结算」一颗（申请撤销结算不再重复渲一颗）');
ok(/sealed/.test(unsBlocks[0]) && !/locked/.test(unsBlocks[0]), '它的显示条件用 sealed、不用 locked（服务端 actUnsettleSale 认的就是 sealed）');
// 行内那个入口：长在他正看着的那个改不了的数旁边（错在哪就在哪改）
const fnb = (w.match(/wx:if="\{\{canApply && hasSettled && !sealed\}\}"[\s\S]{0,400}?<\/view>/) || [''])[0];
ok(/class="fnb"[^>]*bindtap="unsettle"/.test(fnb), '「申请撤销结算」改成长在错的数旁边，不在页底');
ok(!/wx:if="\{\{canApply && !o\.voided && !locked && hasSettled\}\}"/.test(w), '不许退回 !locked 那个老判据');
ok((w.match(/bindtap="unsettle"/g) || []).length === 1, '「申请撤销结算」全页只有一处入口，不重复');

console.log('\n⑧之二 前后端契约：那一行的「改成什么」是服务端给的，不是前端记的');
const API = (function () { try { return fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8'); } catch (e) { return ''; } })();
const qp = (API.match(/async function actQPendingReq[\s\S]*?\n\}/) || [''])[0];
ok(/fixes: fixes/.test(qp), 'qPendingReq 回 fixes —— 他退出去再进来、换台手机，那一行照样显示');
ok(/idx: i/.test(qp), '明细按行号摆，详情页才能对到那一行上');
ok(/canSeeOrder\(me, ro\.data\)/.test(qp), '可见性两道判定照旧（只读追加，不放宽权限）');
ok(/r\.fixes/.test(js), '详情页读的是服务端那份，不是本次提交时临时记的');

console.log('\n⑨ 写了就要能触发：LABEL 里每个字段都得有一行挂着它（"写了但永远不触发"那一类）');
const lab = (js.match(/const LABEL = \{[\s\S]*?\};/) || [''])[0];
const keys = (lab.match(/(\w+):/g) || []).map(x => x.slice(0, -1));
ok(keys.length >= 8, 'LABEL 取到了　得 ' + keys.length + ' 个字段');
keys.forEach(k => ok(new RegExp('data-f="' + k + '"').test(w), 'LABEL 里的 ' + k + ' 有一行真挂着 data-f，点得到'));

console.log(bad ? `\n❌ d127 有 ${bad} 处不对` : '\n✅ d127 全部通过');
process.exit(bad ? 1 : 0);
