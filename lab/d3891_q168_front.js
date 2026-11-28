// -*- coding: utf-8 -*-
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 问168 前端落地：离线静态＋纯函数判分（旧八套选项消失、点选带 pid／oid、已取消不发请求、员工标识只认点选还原、反证）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const wxml = rd('miniprogram/pages/aiask/index.wxml'), js = rd('miniprogram/pages/aiask/index.js');
const PKM = require('../miniprogram/pages/aiask/pk.js');
const SQ = require('../cloudfunctions/ai/staffq.js');
const idx = rd('cloudfunctions/ai/index.js'), asst = rd('cloudfunctions/ai/assistant.js');

// 旧八套选项的类名从 wxml 消失
['fwp', 'sugs2" wx:if="{{item.kind', 'cands fin', 'mcands', 'opts fin', 'sf-alts', 'x342sw', 'class="stc"'].forEach(c => ok('旧选项已移除：' + c, wxml.indexOf(c) < 0));
ok('旧处理函数已移除', !/tapFup|sfAlt\(|tapOpt|swapMode|stepGo|stepNo/.test(js) && !/bindtap="(tapFup|sfAlt|tapOpt|swapMode|stepGo|stepNo)"/.test(wxml));
// 问207 用户 10-31 令：快捷行作废，原「快捷行在」改成「快捷行不在、输入栏仍在」
ok('底部快捷行已无（问207）、输入栏仍在', !/scroll-view class="quick"/.test(wxml) && /<template is="inbar"/.test(wxml));
ok('用 pick-list 组件承接', /<pick-list/.test(wxml) && /bindpick="tapPick"/.test(wxml));
ok('新对话按钮常显', /<view class="hdb" bindtap="newChat"/.test(wxml) && !/wx:if="\{\{msgs\.length\}\}" bindtap="newChat"/.test(wxml));

// 点选：发 pid 与 oid；用户气泡显示 send
ok('点选带 pid／oid', /pick: \{ pid: m\.pk\.pid, oid \}/.test(js) && /this\.run\(m\.pk\.pid \?/.test(js));
ok('气泡显示 send（非澄清类第二参数仍是 q；澄清类问798 不追加整句气泡）', /\{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\)/.test(js));
// 已取消不发请求：cancel 分支直接 return，且在任何 run 之前
const tp = js.slice(js.indexOf('tapPick(e)'), js.indexOf('copyMsg(e)'));
const ci = tp.indexOf("o.act === 'cancel'"), ri = tp.indexOf('this.run(');
ok('已取消不发请求', ci > 0 && ci < ri && /o\.act === 'cancel'\) \{ mark\(\); return; \}/.test(tp));
ok('点过的一组收成一行（pkSel）', /if \(!m \|\| !m\.pk \|\| m\.pkSel\) return/.test(tp));
// 归一函数
const sp = PKM.ofServer({ kind: 'ask', lead: 'x', pid: 'P', opts: [{ oid: 'a', t: '甲', send: '甲', act: 'send', calls: [{ tool: 'getOutbound' }] }, { oid: 'b', t: '去', act: 'go', go: '/pages/evil/index' }, { oid: 'c', t: '坏', act: 'rm' }, { t: '无id', act: 'send' }] });
ok('服务端选项归一：不认非法动作和无 oid', sp && sp.opts.length === 2 && sp.pid === 'P');
ok('反证：go 不在白名单被清空', sp.opts[1].go === '');
ok('反证：calls 不会带进前端', !JSON.stringify(sp).includes('getOutbound'));
ok('反证：没有 opts 的旧导出清单 pick 不当选项', PKM.ofServer({ items: [{ a: 1 }] }) === null);
const lp = PKM.local({ cands: ['甲'], fups: [{ t: '看计划', q: '', go: '/pages/plan/index' }] });
ok('本地备用选项没有 pid（普通提问）', lp && lp.pid === '' && lp.opts.length === 2);

// 员工标识：schema 不新增 owner；点选还原才认；模型填的标识不认
ok('工具说明不新增 owner 参数', asst.indexOf('owner: {') < 0 && /sales: \{ type: 'string' \}/.test(asst));
ok('入口丢弃模型填的 _pk，只在点选还原时补', /delete safe\._pk/.test(idx) && /safe\._pk = true/.test(idx));
const list = SQ.build([{ _openid: 'oY', role: 'sales', name: '姚旭升', status: 'active' }, { _openid: 'oZ', role: 'sales', name: '赵铁柱', status: 'active' }]);
const env = { staff: async () => list };
(async () => {
  const boss = { role: 'boss', _openid: 'oB' };
  const r1 = await SQ.apply(boss, { sales: 'oY', _pk: true }, env, []);
  ok('点选还原的标识走 sales 过滤', r1.ids && r1.ids.has('oY') && r1.staff === '姚旭升');
  const r2 = await SQ.apply(boss, { sales: 'oY' }, env, []);
  ok('模型直接填的标识不认', r2.stop && r2.stop.notFound === true);
  const r3 = await SQ.apply(boss, { sales: '姚旭升' }, env, []);
  ok('反证：姓名写法照旧可用', r3.ids && r3.ids.has('oY'));
  const r4 = await SQ.apply({ role: 'sales', _openid: 'oZ' }, { sales: 'oY', _pk: true }, env, []);
  ok('反证：业务经理不能借点选看别人', r4.stop && r4.stop.refused === true);
  const r5 = await SQ.apply({ role: 'keeper', _openid: 'oK' }, { sales: 'oY', _pk: true }, env, []);
  ok('反证：库管点选也拒', r5.stop && r5.stop.refused === true);
  console.log(n + ' 条，' + (bad ? '红 ' + bad : '全绿'));
  process.exit(bad ? 1 : 0);
})();
