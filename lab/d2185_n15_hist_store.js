// d2185 N15 历史会话：服务端存／列／取／删（history.js）；按 openid 隔离；只存纯文字回答；每账号上限；无痕与客户规则
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const fake = require('./_n15_fake.js');
const sr = cc => cc.rows.filter(r => r.kind !== 'curobj');   // 2026-11-16 问1104-32：问754 起每轮另存一条 kind:'curobj' 墓碑，不是会话行，数会话行要剔掉
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, q => (/^\./.test(q) ? require(path.join(root, 'cloudfunctions/ai', q)) : require(q))); return m.exports; };
const srcH = rd('cloudfunctions/ai/history.js');
const H = load(srcH);
(async () => {
  const A = { _openid: 'oA', role: 'boss' }, B = { _openid: 'oB', role: 'sales' }, G = { _openid: 'oG', role: 'guest' };
  const d1 = { text: '在库 86.400 吨，可用 61.400 吨。\n按批次 0905 批 40.200 吨', steps: [{ tool: 'getStock', denied: false, n: 3 }], fups: [{ t: '看批次', q: '批次呢' }], readAt: '09:40' };
  const c = fake();
  ok('存一轮', await H.save(c, A, 'sidA00001', '三级螺纹 25 还剩几吨', d1) === true && sr(c).length === 1);
  ok('同 sid 再存＝追加回合，不新增行', await H.save(c, A, 'sidA00001', '再问一句', d1) === true && sr(c).length === 1 && sr(c)[0].turns.length === 2);
  ok('标题＝第一句问话，结论＝回答首行', sr(c)[0].title === '三级螺纹 25 还剩几吨' && /^在库 86\.400/.test(sr(c)[0].concl));
  await H.save(c, B, 'sidB00001', '别人的问题', d1);
  const la = await H.list(c, A);
  ok('列表只有自己的', la.length === 1 && la[0].sid === 'sidA00001' && la[0].g === 'today');
  ok('取：自己的取得到', (await H.get(c, A, 'sidA00001')).turns.length === 2);
  ok('取：别人的 sid 取不到（按账号隔离）', (await H.get(c, A, 'sidB00001')) === null && (await H.get(c, B, 'sidA00001')) === null);
  ok('删：别人的 sid 删不掉', (await H.del(c, A, 'sidB00001')) === false && sr(c).length === 2);
  ok('删：自己的删得掉，别人的不受影响', (await H.del(c, A, 'sidA00001')) === true && sr(c).length === 1 && sr(c)[0].openid === 'oB');
  ok('坏 sid 一律拒', !(await H.save(c, A, 'a', 'q', d1)) && (await H.get(c, A, '../x')) === null && !(await H.del(c, A, '')));
  ok('拒答／草稿／导出卡不存', !(await H.save(c, A, 'sidA00002', 'q', { text: 'x', refused: true })) && !(await H.save(c, A, 'sidA00002', 'q', { text: 'x', draft: {} })) && !(await H.save(c, A, 'sidA00002', 'q', { text: 'x', file: {} })) && !(await H.save(c, A, 'sidA00002', 'q', { text: '' })));
  ok('客户照存（用户 10-16 选 B：客户一律留痕）', await H.save(c, G, 'sidG00001', '我的计划', d1) === true);
  // 上限
  const c2 = fake(); for (let i = 0; i < H.MAX_SESS + 5; i++) await H.save(c2, A, 'sid' + String(i).padStart(6, '0'), 'q' + i, d1);
  ok('每账号最多 ' + H.MAX_SESS + ' 条', sr(c2).length === H.MAX_SESS);
  // 回合上限
  const c3 = fake(); for (let i = 0; i < 45; i++) await H.save(c3, A, 'sidLong001', 'q' + i, d1);
  ok('单条会话最多 40 个回合', sr(c3)[0].turns.length === 40);
  // 反证
  const bad1 = load(srcH.rg(/where\(\{ openid: me\._openid, sid \}\)/g, 'where({ sid })').rg(/ \|\| x\.openid !== me\._openid/g, '').rg(/ \|\| x\.scope !== scopeOf\(me\)/g, '').rg(/ && x\.scope === scopeOf\(me\)/g, ''));   // 10-17 A6 加了岗位单位指纹，反证一并撤掉
  const c4 = fake(); await bad1.save(c4, B, 'sidB00009', 'q', d1);
  ok('反证：去掉 openid 条件 → 别人能取到，隔离检查失败', (await bad1.get(c4, A, 'sidB00009')) !== null);
  const bad2 = load(srcH.rg('!d.refused && ', ''));
  ok('反证：不判拒答 → 拒答被存，检查失败', bad2.savable({ text: 'x', refused: true }) === true);
  const bad3 = load(srcH.rg(/\.slice\(-MAX_TURNS\)/, ''));
  const c5 = fake(); for (let i = 0; i < 45; i++) await bad3.save(c5, A, 'sidLong002', 'q' + i, d1);
  ok('反证：去掉回合上限 → 超 40，检查失败', sr(c5)[0].turns.length > 40);
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
