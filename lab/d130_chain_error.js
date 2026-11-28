// d130 · 节点链的第四态「停住了」（2026-09-20 用户拍板做，规格 docs/规格-节点链出事了那一态-20260920.md）
// 病根：链子只有走过/正在走/还没走三种态，**没有第四种**。
// 于是**被退回的单和正在等审批的单画得一模一样** —— 链子在说一件不成立的事。
// 更糟的是 salesplan：撤回的单没有分支，掉进默认值，屏幕上写着「卡在确认」——**那张单已经没了。**
// 依据第一手：蚂蚁 Ant Design Steps 的状态是 wait / process / finish / **error**。
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };

// 把两个 buildChain 抠出来单独跑（页面整份 require 不进来：有 Page/wx 依赖）
function grab(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return null;
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) { j = k; break; } }
  }
  const ctx = { CHAIN_KEYS: null };
  const keys = (src.match(/var CHAIN_KEYS = (\[[^\]]*\])/) || [])[1];
  const code = 'var CHAIN_KEYS = ' + keys + ';\n' + src.slice(i, j + 1) + '\nresult = ' + name + ';';
  const sandbox = {}; vm.createContext(sandbox); vm.runInContext(code, sandbox);
  return sandbox.result;
}

console.log('【d130】节点链：停住了那一态');

const myJs = R('pages/myplan/index.js'), spJs = R('pages/salesplan/index.js');
const buildMy = grab(myJs, 'buildChainMy'), buildSp = grab(spJs, 'buildChain');
ok(!!buildMy && !!buildSp, '两个 buildChain 都抠出来了');

const sOf = c => c.steps.map(x => x.s);

console.log('\n① 客户那条：被退回 ≠ 正在审批（今天之前这两种画得一模一样）');
const rej = buildMy({ st: 'rejected' }), pend = buildMy({ st: 'pending' });
ok(sOf(rej)[2].indexOf('error') === 0, '被退回：第 3 环是 error');
ok(sOf(pend)[2] === 'now', '等审批：第 3 环是 now');
ok(sOf(rej)[2] !== sOf(pend)[2], '★ 两种态画出来不一样 —— 不用读状态标就分得出');
ok(rej.action === '修改单据', '停住了要给出路，不是光说「已退回」（官方 2.3）');

console.log('\n② 三种「停住」分三个样子，不许合并');
const exp3 = buildMy({ st: 'canceled', lockExpired: true });
const self = buildMy({ st: 'canceled' });
ok(sOf(exp3)[3] === 'error soft', '锁价到期自动退回：琥珀（**他没动过手**，用红是责备他）');
ok(sOf(self)[1] === 'error mute', '他自己撤的：灰');
ok(sOf(exp3)[3] === 'error soft' && sOf(self)[1] === 'error mute', '★ 到期退回 和 自己撤回 画出来不一样');
ok(exp3.action === '重新提一张' && self.action === '重新提一张', '两种都给「重新提一张」');

console.log('\n③ 撤回停在哪一环：只画确定的事实，不画推出来的');
ok(sOf(self)[1] === 'error mute' && sOf(self)[0] === 'done', '直接撤：提交已走完，停在等「确认」那一环');
ok(sOf(buildMy({ st: 'canceled', withdrawn: true }))[2] === 'error mute', 'withdrawn=true → 确定过了「确认」，停在「审批」那一环');
ok(sOf(buildMy({ st: 'canceled', withdrawn: true, exported: true }))[3] === 'error mute', '出过提货申请单是硬事实 → 停在「提货」那一环');
ok(/宁可少画一环/.test(myJs), '注释写明为什么不多画（多画＝替他编一段没发生的事）');

console.log('\n④ 业务经理那条：撤回的单原来显示「卡在确认」——它在说一件不成立的事');
const spCancel = buildSp({ status: 'canceled' });
ok(sOf(spCancel)[1] !== 'now', '★ 撤回的单不再画成「等你确认」');
ok(sOf(spCancel)[1].indexOf('error') === 0, '撤回：停住那一环画 error');
ok(sOf(buildSp({ status: 'rejected' }))[2].indexOf('error') === 0, '被驳回：第 3 环 error');
ok(buildSp({ status: 'rejected' }).action === '修改单据', '驳回给出路');
ok(sOf(buildSp({ status: 'canceled', lockExpired: true }))[1] === 'error soft', '到期退回也是琥珀，两页口径一致');

console.log('\n⑤ 两个壳都认第四态（同一件事在两页不许画成两个样子）');
const ncW = R('components/nodecard/index.wxml'), ncS = R('components/nodecard/index.wxss');
const dcS = R('pages/detail/docchain/index.wxss');
ok(/在这一步停住了/.test(ncW), 'nodecard 的读屏文字认第四态（别让读屏的人听到「未开始」）');
ok(/\.ncstep\.error \.ncdot/.test(ncS) && /\.ncstep\.error\.soft/.test(ncS) && /\.ncstep\.error\.mute/.test(ncS), 'nodecard 三个样子都有');
ok(/\.dcnode\.error/.test(dcS) && /\.dcnode\.error\.soft/.test(dcS) && /\.dcnode\.error\.mute/.test(dcS), 'docchain 同步加了（单据链和计划链是同一种东西的两个壳）');
ok(/\.ncstep\.error \.ncdot::after/.test(ncS) && /\.dcnode\.error::after/.test(dcS), '停住的点掏空一道——不靠颜色也分得出（色弱、暗光下照样成立）');
// ★ 这一条 2026-09-20 改过判据：原来断言"画虚线"，而**默认"还没走"那条线本来就是虚的**
// （.ncline 的 repeating-linear-gradient 点划线），两者几乎一样 ——
// 而"还没走"恰恰意味着"将来会走"，正是这一条要否定的意思。所以改成**不画，让链条断开**。
ok(/\.ncline\.error\{[^}]*background:none[^}]*border:none/.test(ncS.replace(/\s+/g, ' ')),
   '停住之后的连线**不画**（断开比虚线明确，虚线会和"还没走"混）');
// 圈是 box-shadow:inset 画的，不是 border —— 写 border-color 是死代码，画出来红底配灰圈
ok(!/\.dcnode\.error[^}]*border-color/.test(dcS), 'docchain 的 error 圈不用 border-color（那是死代码）');
ok(/\.dcnode\.error\{[^}]*box-shadow:\s*inset/.test(dcS.replace(/\s+/g, ' ')), 'docchain 的 error 圈照 .done 用 box-shadow:inset');
ok(/两个壳这一处\*\*故意不一样\*\*/.test(dcS), '两个壳线的差异写了注释（否则下一个人会以为已经一致了）');

console.log('\n⑥ 划清楚的不许动');
ok(!/error/.test(R('pages/wxtask/index.js').match(/function buildChainWx[\s\S]{0,600}/)[0]), '闻喜库那条线没动（用户定死的特例）');
ok(/哪天这一页开始列已驳回/.test(R('pages/planapprove/logic.js')), 'planapprove 只补注释写下它的前提，不改逻辑');

console.log(bad ? '\n❌ d130 有 ' + bad + ' 处不对' : '\n✅ d130 全部通过');
process.exit(bad ? 1 : 0);
