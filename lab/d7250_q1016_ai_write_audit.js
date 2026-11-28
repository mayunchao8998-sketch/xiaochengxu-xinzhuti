// -*- coding: utf-8 -*-
// 问1016 剩下一半：核 AI 里有没有替别人写库的。结论：模型能调的工具里没有写业务库的（draftPlan 只出草稿、exportFile 只读导出）；
// 用户经 AI 页触发的写（历史、识别确认、标错、采纳、记忆、AI 贸易）全带「本人／本人名下／本岗位」校验，运维才能代办。
// 本演练把这份清单钉死：新增工具或写入口没分类就红；每个闸带反证（撤一处必红）。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
require('./aitrade/fixtures');   // 把 wx-server-sdk 解析到内存桩
const asst = require(ROOT + '/cloudfunctions/ai/assistant.js');
const hist = require(ROOT + '/cloudfunctions/ai/history.js');
const store = require(ROOT + '/cloudfunctions/aitrade/store.js');

// ① 模型能调的工具全部分类：读 / 只出草稿 / 只读导出。不在表里＝新工具，必须先审写库再登记
const READ_ONLY_OR_DRAFT = ['draftPlan', 'exportFile'];
const WRITE_RE = /\.collection\([^)]*\)\s*\.(?:add|remove|update|set)\(|\.doc\([^)]*\)\s*\.(?:update|set|remove)\(|\.where\([^)]*\)\s*\.(?:update|remove)\(|\.add\(\{\s*data/;
const names = (() => { const s = read('cloudfunctions/ai/assistant.js'); const m = s.match(/^const TOOLS = \{([\s\S]*?)^\};/m); return m ? (m[1].match(/^  ([A-Za-z]+):\s*\{ intent/gm) || []).map(x => x.trim().split(':')[0]) : []; })();
ok(names.length >= 30, '读到模型工具表 ' + names.length + ' 个');
for (const f of ['cloudfunctions/ai/assistant.js', 'cloudfunctions/ai/exportx.js']) {
  ok(!WRITE_RE.test(read(f)), f + ' 里没有写库调用（工具层只读）');
}
ok(READ_ONLY_OR_DRAFT.every(n => names.indexOf(n) >= 0), '会「动手」的两个工具 draftPlan／exportFile 都在表里');
const WRITE_NAME = /^(?:submit|approve|review|confirm|cancel|update|set|save|add|del|remove|transfer|settle|issue|fill|resubmit|apply|notify|send)[A-Z]/;
ok(names.filter(n => WRITE_NAME.test(n)).length === 0, '工具表里没有 submit／approve／set 这类写动词开头的工具：' + names.filter(n => WRITE_NAME.test(n)).join(','));

// ② 历史会话删除／归档：别人的会话（openid 或身份不对）一律 false，不删不改
const mkColl = row => { const log = []; const c = { where: () => ({ limit: () => ({ get: async () => ({ data: row ? [row] : [] }) }), remove: async () => { log.push('rmw'); } }), doc: () => ({ remove: async () => { log.push('rm'); }, update: async () => { log.push('up'); } }), log }; return c; };
(async () => {
  const me = { _openid: 'oA', role: 'sales', _id: 'uA' };
  const other = { openid: 'oB', scope: hist.scopeOf(me), _id: 'x1' };
  let c = mkColl(other);
  ok((await hist.del(c, me, 'sid_12345678')) === false && c.log.length === 0, '删别人的会话：false，不动库');
  c = mkColl(other);
  ok((await hist.archive(c, me, 'sid_12345678', true)) === false && c.log.length === 0, '归档别人的会话：false，不动库');
  c = mkColl({ openid: 'oA', scope: 'other-scope', _id: 'x2' });
  ok((await hist.del(c, me, 'sid_12345678')) === false && c.log.length === 0, '本人但身份范围不符（旧身份）：不删');
  c = mkColl({ openid: 'oA', scope: hist.scopeOf(me), _id: 'x3' });
  ok((await hist.del(c, me, 'sid_12345678')) === true && c.log.indexOf('rm') >= 0, '本人本身份：删得掉（正向）');

  // ③ AI 贸易任务：本人（人＋岗位＋范围）或运维才能写；其他岗位、同人换岗位、别的范围一律不行
  const task = { userId: 'u1', role: 'sales', recipientScope: 's1', recipientOrgUnit: '' };
  const act = (u, r, sc) => ({ userId: u, role: r, scopeKey: sc || 's1', orgUnit: '' });
  ok(store.ownerOk(act('u1', 'sales'), task) === true, '任务绑定人本人可办（正向）');
  ok(store.ownerOk(act('u2', 'sales'), task) === false, '同岗位别人不能替办');
  for (const r of ['boss', 'keeper', 'purchase', 'guest']) ok(store.ownerOk(act('u2', r), task) === false, r + ' 不能替业务经理办');
  ok(store.ownerOk(act('u1', 'boss'), task) === false, '同一个人换了岗位身份不能办');
  ok(store.ownerOk(act('u1', 'sales', 's2'), task) === false, '本人但范围不对不能办');
  ok(store.ownerOk(act('a1', 'admin'), task) === true, '运维可代办任何岗位任务（问1016 补：运维办所有事）');
  ok(store.ownerOk(act('a1', 'admin'), Object.assign({}, task, { role: 'guest' })) === true, '运维可代办客户任务（正向）');

  // ④ 写入口源码里的归属条件钉死：标错／采纳按 openid 取行；识别确认非本人只放运维；记忆按 userId；AI 贸易 markRead／savePreference 只改本人
  const idx = read('cloudfunctions/ai/index.js'), aq = read('cloudfunctions/ai/aiqc_act.js'), mx = read('cloudfunctions/ai/memx.js');
  ok(/where\(\{ _id: id, openid: me\._openid, action: 'assistant' \}\)/.test(idx), '标错只认本人那条留痕');
  ok(/where\(\{ _id: id, openid: me\._openid \}\)/.test(aq), '采纳标记只认本人那条留痕');
  ok(/d\.openid !== me\._openid && me\.role !== 'admin'\) return fail\('只能确认自己的识别'\)/.test(idx), '识别确认：非本人只放运维');
  ok(/setAiConfig:\s*\['admin'\]/.test(idx), 'AI 配置只运维');
  ok((mx.match(/userId: me\._id/g) || []).length >= 5, '记忆读写删都带 userId: me._id');
  ok(/task\.userId !== actor\.userId \|\| task\.role !== actor\.role/.test(read('cloudfunctions/aitrade/inbox.js')), 'AI 贸易标已读：只改本人本岗位的任务');
  ok(/pid = prefId\(actor\.userId\)/.test(read('cloudfunctions/aitrade/notify.js')), 'AI 贸易偏好：只写本人那份');
  ok(/if \(!store\.ownerOk\(actor, task\)\)/.test(read('cloudfunctions/aitrade/writes.js')), 'AI 贸易反馈／保存／关联：先过 ownerOk');

  // ⑤ 反证：把闸撤成「没修」的样子，上面对应项必须红
  const mutOk = store.ownerOk.toString().replace('(task.userId === actor.userId &&', '(true &&');
  const bad = new Function('proxyOk', 'scopeOk', 'return ' + mutOk.replace(/^function ownerOk/, 'function'))(store.proxyOk, store.scopeOk);
  ok(bad(act('u2', 'sales'), task) === true, '反证：撤掉本人校验后「同岗位别人也能办」红灯会亮（闸确实在咬）');
  ok(WRITE_RE.test("db.collection('plans').doc('a').update({ data: {} })"), '反证：假如工具层出现写库，正则能抓到');
  ok(WRITE_NAME.test('submitPlan') && WRITE_NAME.test('setPrice'), '反证：写动词命名的新工具会被抓到');

  console.log('d7250' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项'));
  process.exit(failN ? 1 : 0);
})();
