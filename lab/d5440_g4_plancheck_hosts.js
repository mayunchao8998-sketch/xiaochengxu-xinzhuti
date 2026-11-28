// d5440 · 2026-11-01 问385 G4（Fable 表一第 35～40 行，问162 三模板 205-13～18）：plan-check 宿主页接线
// 判据：①detail 把 bar／busy／approve／reject 接到 plan-check，approve／reject 事件落到 doPlanPrimary／tapPlanSub（与页底固定条同一函数，不另起一套批准逻辑）；
//       ②已批准／已驳回 在件内出状态行（162-01a-3），待审批不在件内重复出第二条底栏（页底固定条 actbar 就是 162-01a-1 的「驳回｜批准」条）；
//       ③plan、pg-plan 提交前半屏把 busy 接 submitting（半屏自带 回去改／提交，不出 bar）；④plan-check 既有 bar 三态和 busy 防连点不变。
// 反证：D5440_UNDO=1 时把 detail 的 wxml 接线去掉，本演练必须红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d5440】plan-check 宿主接线' + (process.env.D5440_UNDO ? '  [撤修]' : ''));
let dw = rd('pages/detail/index.wxml');
if (process.env.D5440_UNDO) dw = dw.replace(/ bar="\{\{pcBar\}\}"[^/]*\/>/, ' />');
const tag = (dw.match(/<plan-check[^>]*>/) || [''])[0];
ok(/bar="\{\{pcBar\}\}"/.test(tag) && /busy="\{\{!!busyId\}\}"/.test(tag) && /bind:reject="tapPlanSub"/.test(tag) && /bind:approve="doPlanPrimary"/.test(tag), '1 detail 的 plan-check 接了 bar／busy／approve／reject：' + tag);
const dj = rd('pages/detail/index.js');
ok(/pcBar: ''/.test(dj) && /pcBar: this\._pcBarOf\(st\.code\)/.test(dj), '2 detail.js 有 pcBar 数据并随计划状态刷新');
const { mkPage } = require('./mpload');
const pg = mkPage('pages/detail/index.js', { me: { role: 'boss', status: 'active' }, call: async () => ({}) });
ok(pg._pcBarOf('approved') === 'approved' && pg._pcBarOf('completed') === 'approved' && pg._pcBarOf('rejected') === 'rejected', '3 已批准／已完成＝approved，已驳回＝rejected');
ok(['pending_approval', 'to_submit', 'canceled', '', undefined].every(c => pg._pcBarOf(c) === ''), '4 待审批等其余状态件内不出第二条底栏（页底固定条负责）');
ok(/class="actbar[^"]*"[^>]*wx:if="\{\{planPri \|\| planSub\}\}"/.test(dw) && /tapPlanSub/.test(dw) && /doPlanPrimary/.test(dw), '5 页底固定条 actbar（驳回｜批准）仍在，待审批的批准／驳回在真页面出来');
['pages/plan/index.wxml', 'pages/add-tool/pg-plan/index.wxml'].forEach(f => {
  const t = (rd(f).match(/<plan-check[^>]*>/) || [''])[0];
  ok(/busy="\{\{submitting\}\}"/.test(t) && !/ bar=/.test(t), '6 ' + f + ' 提交前半屏接 busy，不出 bar：' + t);
});
const pj = rd('components/plan-check/index.js'), pw = rd('components/plan-check/index.wxml');
ok(/bar === 'pending'/.test(pw) && /bar === 'approved'/.test(pw) && /bar === 'rejected'/.test(pw) && /if \(!this\.properties\.busy\) this\.triggerEvent\('reject'\)/.test(pj) && /if \(!this\.properties\.busy\) this\.triggerEvent\('approve'\)/.test(pj), '7 plan-check 既有三态和 busy 防连点未动');
// 385-23：头像球只放一个字，万一塞进长串也不许跨出球体（overflow 裁在球内、不折行）
{ const w = rd('pages/register/index.wxss'); const blk = (w.match(/\.ap-orb\{[^}]*\}/) || [''])[0];
  ok(/overflow:hidden/.test(blk) && /white-space:nowrap/.test(blk), '8 register 头像球 overflow:hidden＋nowrap（385-23）'); 
  ok(/function firstChar[^\n]*a\[0\]/.test(rd('pages/register/index.js')), '9 avatarChar 只取首字'); }
// 385 库龄行单位写进标签、货值行写万元；register 底部条 dbar 让出页边、错误行跨两列
{ const iw = rd('pages/inventory/index.wxml'); const rw = rd('pages/register/index.wxml'); const rs = rd('pages/register/index.wxss');
  ok(/\{\{item\.k\}\}（吨）/.test(iw) && /\{\{item\.k\}\}货值（万元）/.test(iw), '10 inventory 库龄两行标签带单位（吨／万元）');
  ok(/class="dbar ap-db"/.test(rw) && /\.dbar\.ap-db\{[^}]*margin:0 32rpx/.test(rs), '11 register 底部条让页边 32rpx');
  ok(/\.ap-ferr\{[^}]*grid-column:1\/3/.test(rs), '12 register 错误行跨两列'); }
console.log(bad ? '\n❌ d5440 有 ' + bad + ' 项红' : '\n✅ d5440 全绿');
process.exit(bad ? 1 : 0);
