// d1620 · E13补 条1：AI 列表行＝标题带规格名、数格标签照预览字面（库龄／距上次出库，天数带「天」）、行里期限与版本胶囊（有数据才出，没有不出空胶囊）
// 样本：d1625 的真服务端＋合成数据（规格名 HRB400E Φ25、期限 10-08、版本 2、库龄 62、距上次出库 21）。跑法 node lab/d1620_ai_list_row.js
const H = require('./d1625_ai_t_rich_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);   // 微信里 null.x 取值为 undefined 不抛；展开器会抛，所以 null 换 {}（同 d1625）
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
(async () => {
  await H.seed(true);
  let i = await H.mk('list', 'boss'); i.onShow(); await H.flush(); await H.flush();
  const it = i.data.items[0];
  ok(/HRB400E Φ25/.test(it.title) && /^需要决定：/.test(it.title), '领导行标题带规格名：' + it.title);
  const gl = it.grid.map(g => g.label + '=' + g.display);
  ok(gl.join('|') === '库龄=62 天|距上次出库=21 天', '数格标签与单位照预览：' + gl.join('|'));
  ok(it.due === '10-08 前' && it.version === 2, '期限 ' + it.due + '、版本 ' + it.version);
  const t = txt(pageHtml('pages/aitrade/list', fx(i.data)));
  ok(/\|10-08 前\|版本 2\|/.test(t), '渲染出期限与版本胶囊');
  ok(!/最老层库龄|\(天\)/.test(t), '页面不再出「最老层库龄(天)」「(天)」字样');
  // 业务经理行也带规格名；单位领导、客户不带（服务端按岗投影，页面不补）。
  // 2026-10-29 运维全功能（问163-2、用户令「运维全部功能可用」，1cec40b7）：运维代点下属任务时按任务原岗位的视角画（store.viewAs），库里这条任务的原岗位本就显示规格，所以运维行带规格名；单位领导、客户仍不带
  for (const [who, want] of [['sales', true], ['unitboss', false], ['guest', false], ['admin', true]]) {
    await H.seed(true); const j = await H.mk('list', who); j.onShow(); await H.flush(); await H.flush();
    ok(!!/HRB400E/.test(j.data.items[0].title) === want, who + ' 行标题' + (want ? '带' : '不带') + '规格名：' + j.data.items[0].title);
  }
  // 没有期限、没有版本（版本 1）：不出空胶囊
  await H.seed(false);
  const ctx = { cfg: H.F.S.ai_trade_config[0], users: H.F.S.users };
  const c = H.cand(); delete c.facts.deadline; c.facts.trigger.daysSinceOutbound = 21;
  await H.M('store.js').upsertCase(c, ctx);
  const k = await H.mk('list', 'boss'); k.onShow(); await H.flush(); await H.flush();
  const it2 = k.data.items[0];
  ok(!it2.due && !it2.version, '无期限无版本：due／version 为空');
  ok(!/class="chips/.test(pageHtml('pages/aitrade/list', fx(k.data))), '无期限无版本：没有胶囊容器（不出空胶囊）');
  console.log(bad ? '❌ d1620 失败 ' + bad + ' 项' : '✅ d1620 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
