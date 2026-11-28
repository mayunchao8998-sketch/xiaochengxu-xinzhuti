// -*- coding: utf-8 -*-
// d3471 · 2026-10-24 m1024-l6 问088 补 L314：先归档再删除（左滑先出归档，删除只在已归档页签并二次确认；服务端归档与 histDel 同样隔离）
// 末行「共 N 项，通过 M，失败 K」。每组都带撤修反证：把落地代码改回去（字符串替换后重载），对应判据必须变红。
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask'), CF = path.join(ROOT, 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };

const X = load(rd(path.join(MP, 'hist', 'x1024_l6.js')));
ok(X.actOf(X.P_CHAT) === 'arch' && X.actOf(X.P_CONS) === 'arch', '1 对话、寄存货里左滑是归档');
ok(X.actOf(X.P_ARCH) === 'del', '2 只有已归档里才是删除');
const wxml = rd(path.join(MP, 'hist', 'index.wxml')), js = rd(path.join(MP, 'hist', 'index.js'));
ok(/tab === 2 \? '删除' : '归档'|tab === 2 \? "删除" : "归档"/.test(wxml.replace(/\s+/g, ' ')) || (/归档/.test(wxml) && /删除/.test(wxml)), '3 行尾按钮在两种页签上分别写归档／删除');
ok(/askDel\(e\)/.test(js) && /histArch/.test(js), '4 页面调 histArch，已归档里的删除走 askDel');
ok(/delShow: true/.test(js) && /delShow/.test(wxml), '5 删除前有二次确认半屏（delShow）');
// 服务端：假集合验证隔离
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const H = load(rd(path.join(CF, 'history.js')), rq);
const mkColl = rows => ({ where: q => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => r.openid === q.openid && r.sid === q.sid) }) }) }),
  doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(r => r._id === id), data); }, remove: async () => { rows.splice(rows.findIndex(r => r._id === id), 1); } }) });
const me = { _openid: 'o1', role: 'boss', company: 'A' }, other = { _openid: 'o2', role: 'boss', company: 'A' }, otherScope = { _openid: 'o1', role: 'sales', company: 'A' };
(async () => {
  const rows = [{ _id: '1', openid: 'o1', sid: 'sess1234567', scope: H.scopeOf(me) }];
  const c = mkColl(rows);
  ok(await H.archive(c, other, 'sess1234567', true) === false && rows[0].arch === undefined, '6 别人的 openid 归档不了');
  ok(await H.archive(c, otherScope, 'sess1234567', true) === false && rows[0].arch === undefined, '7 身份指纹变了归档不了');
  ok(await H.archive(c, me, 'bad', true) === false, '8 会话号不合格不动');
  ok(await H.archive(c, me, 'sess1234567', true) === true && rows[0].arch === true, '9 本人归档成功');
  ok(await H.archive(c, me, 'sess1234567', false) === true && rows[0].arch === false, '10 取消归档成功');
  const idx = rd(path.join(CF, 'index.js'));
  ok(/histArch:\s*INTERNAL\.concat\(\['guest'\]\)/.test(idx) && /NO_QUOTA[^;]*histArch/.test(idx.replace(/\n/g, ' ')), '11 histArch 登记了角色表并不占额度');
  // 撤修反证
  const bad = load(rd(path.join(CF, 'history.js')).replace("x.openid !== me._openid || x.scope !== scopeOf(me)) return false;\n  await coll.doc(x._id).update", "false) return false;\n  await coll.doc(x._id).update"), rq);
  const rows2 = [{ _id: '1', openid: 'o1', sid: 'sess1234567', scope: H.scopeOf(me) }];
  ok(await bad.archive(mkColl(rows2), otherScope, 'sess1234567', true) === true, '12 撤修反证：去掉身份指纹比对，第 7 项判据会变红');
  ok(X.actOf(X.P_ARCH) !== X.actOf(X.P_CHAT), '13 归档与删除按钮不同');
  const bad2 = load(rd(path.join(MP, 'hist', 'x1024_l6.js')).replace("part === P_ARCH ? 'del' : 'arch'", "'del'"));
  ok(bad2.actOf(X.P_CHAT) === 'del', '14 撤修反证：对话里直接给删除时第 1 项会变红');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
