// d2325 · 2026-10-17 Q10 混元评测入口：错题列表／详情两页——登记齐、只运维、id 校验、数据照服务端渲染
// 钉住：①app.json 子包 pages/aiexam 含 wrong、detail，页面四件文件齐 ②路由台账两行 ③非运维（领导／业务／客户）进页：不发任何请求、显示「无权限」
//       ④运维：wrong 请求 examWrong{runId}、detail 请求 examItem{runId,id}；坏 id（含注入形态）不请求 ⑤点题进详情的路径参数合法 ⑥页面文案：无「·」、无说明性灰字
// 反证：D2325_MUT=<k>
const path = require('path'), fs = require('fs');
const C = require('./d2320_common');
const MUTS = {
  wrong_any_role: ['miniprogram/pages/aiexam/wrong.js', "require('../../utils/role.js').getRole() !== 'admin' || ", ''],
  detail_any_role: ['miniprogram/pages/aiexam/detail.js', "require('../../utils/role.js').getRole() !== 'admin' || ", ''],
  detail_bad_id: ['miniprogram/pages/aiexam/detail.js', "|| !ok.test(String(this._item || ''))", ''],
  wrong_bad_id: ['miniprogram/pages/aiexam/wrong.js', "|| !/^[A-Za-z0-9_-]{1,64}$/.test(String(this._id || ''))", ''],
  no_route: ['miniprogram/app.json', '"pages": ["wrong", "detail"]', '"pages": ["wrong"]'],
  dot_text: ['miniprogram/pages/aiexam/wrong.wxml', '{{split}}错题（道）', '{{split}}错题 · 道']
};
const R = C.mk('D2325_MUT', MUTS, __filename, 'd2325');
const ok = R.ok;
const { loadPage } = require('./_n15_fake');
(async () => {
  const flush = () => new Promise(r => setTimeout(r, 15));
  // ① ②
  const app = JSON.parse(R.read('miniprogram/app.json'));
  const sub = (app.subpackages || app.subPackages || []).find(s => s.root === 'pages/aiexam');
  ok(sub && sub.pages.join() === 'wrong,detail', '1a app.json 子包 pages/aiexam：wrong、detail');
  const miss = []; ['wrong', 'detail'].forEach(n => ['js', 'json', 'wxml', 'wxss'].forEach(x => { if (!fs.existsSync(path.join(C.root, 'miniprogram/pages/aiexam/' + n + '.' + x))) miss.push(n + '.' + x); }));
  ok(miss.length === 0, '1b 两页四件文件齐' + (miss.length ? '（缺 ' + miss + '）' : ''));
  const led = R.read('docs/V1-4-路由角色状态台账-20261004.md');
  ok(/\| pages\/aiexam\/wrong \|/.test(led) && /\| pages\/aiexam\/detail \|/.test(led), '2 路由台账有两页');
  // ③ 非运维
  for (const role of ['boss', 'sales', 'guest', 'keeper', 'purchase']) {
    const w = loadPage('miniprogram/pages/aiexam/wrong.js', { role, ask: () => ({ ok: true, data: { list: [] } }) });
    w.pg.onLoad({ runId: 'x1' }); await flush();
    const d = loadPage('miniprogram/pages/aiexam/detail.js', { role, ask: () => ({ ok: true, data: {} }) });
    d.pg.onLoad({ runId: 'x1', id: 'dev-01' }); await flush();
    ok(w.calls.ask.length === 0 && w.pg.data.error === '无权限' && d.calls.ask.length === 0 && d.pg.data.error === '无权限', '3 ' + role + '：两页都不发请求、显示「无权限」');
  }
  // ④
  const list = [{ id: 'dev-03', q: '螺纹钢毛利多少', face: 'boss+sales', fails: ['没先给结论', '漏口径词'] }];
  const w = loadPage('miniprogram/pages/aiexam/wrong.js', { role: 'admin', ask: (a, d) => ({ ok: true, data: { runId: d.runId, split: 'dev', list, prev: { runId: 'p', wrong: 4 } } }) });
  w.pg.onLoad({ runId: 'x1abc' }); await flush();
  ok(w.calls.ask.length === 1 && w.calls.ask[0][0] === 'examWrong' && w.calls.ask[0][1].runId === 'x1abc' && w.pg.data.list.length === 1 && w.pg.data.split === '练习卷' && w.pg.data.prevWrong === 4 && w.pg.data.loading === false && w.pg.data.error === '' && w.pg.data.list[0].face === '领导、业务经理', '4a 运维进错题页：examWrong{runId}，列表、题集、上次错题数照服务端');
  w.pg.open({ currentTarget: { dataset: { id: 'dev-03' } } });
  ok(w.calls.go.length === 1 && w.calls.go[0][1] === '/pages/aiexam/detail?runId=x1abc&id=dev-03', '4b 点一题：去 /pages/aiexam/detail?runId=…&id=…（' + (w.calls.go[0] || [])[1] + '）');
  w.pg.open({ currentTarget: { dataset: { id: 'a&b=1' } } }); w.pg.open({ currentTarget: { dataset: { id: '' } } });
  ok(w.calls.go.length === 1, '4c 坏 id 点不开');
  const d = loadPage('miniprogram/pages/aiexam/detail.js', { role: 'admin', ask: (a, dd) => ({ ok: true, data: { id: dd.id, q: '问', text: '答', fails: [{ n: '没先给结论', w: 'w' }], face: '公司领导', pass: false, split: 'dev' } }) });
  d.pg.onLoad({ runId: 'x1abc', id: 'dev-03' }); await flush();
  ok(d.calls.ask.length === 1 && d.calls.ask[0][0] === 'examItem' && d.calls.ask[0][1].runId === 'x1abc' && d.calls.ask[0][1].id === 'dev-03' && d.pg.data.vm && d.pg.data.vm.text === '答' && d.calls.title[0] === 'dev-03', '4d 运维进详情：examItem{runId,id}，渲染服务端数据，标题是题号');
  for (const bad of [{ runId: 'x1', id: '../x' }, { runId: '', id: 'dev-01' }, { runId: { $ne: 1 }, id: 'dev-01' }, { runId: 'x'.repeat(65), id: 'dev-01' }, { runId: 'x1', id: 'a b' }, {}]) {
    const d2 = loadPage('miniprogram/pages/aiexam/detail.js', { role: 'admin', ask: () => ({ ok: true, data: {} }) });
    d2.pg.onLoad(bad); await flush();
    ok(d2.calls.ask.length === 0 && d2.pg.data.error === '无权限', '4e 坏参数不发请求：' + JSON.stringify(bad).slice(0, 40));
  }
  const w2 = loadPage('miniprogram/pages/aiexam/wrong.js', { role: 'admin', ask: () => ({ ok: true, data: {} }) });
  w2.pg.onLoad({ runId: 'a/b' }); await flush();
  ok(w2.calls.ask.length === 0, '4f 错题页坏 runId 不发请求');
  // ⑥
  const txt = ['wrong', 'detail'].map(n => R.read('miniprogram/pages/aiexam/' + n + '.wxml')).join('\n');
  ok(!/·/.test(txt), '5a 两页 wxml 没有「·」');
  ok(!/请|提示|说明|注意|例如|如果|可以/.test(txt.replace(/<!--[\s\S]*?-->/g, '')), '5b 两页 wxml 没有说明性文字');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
