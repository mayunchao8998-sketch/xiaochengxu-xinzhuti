// d1632 · E13c 条2尾：依据行标签照定稿（「库龄」「距上次出库」、天数带「天」；来源行标签「来源」）；列表主数照定稿字面（80.000 吨；缺口类「吨缺口」）
const X = require('./e13c_h.js'); const { ok, detail, done, H, pageHtml, fx, plain } = X;
(async () => {
  const b = await detail('boss'); const ev = b.i.data.d.evidence.map(e => e.label + '=' + e.display);
  ok(ev.includes('库龄=62 天'), '依据「库龄=62 天」：' + ev.join('|'));
  ok(!/最老层库龄|\(天\)/.test(ev.join('|')), '依据没有「最老层库龄(天)」');
  const t = plain(b.h); ok(/\|库龄\|62 天\|/.test(t), '渲染出「库龄」「62 天」');
  await H.seed(true); let i = await H.mk('list', 'boss'); i.onShow(); await H.flush(); await H.flush();
  const m = i.data.items[0].main; ok(m.num === '80.000' && m.unit === '吨', '列表主数 80.000 / 吨：' + m.num + '/' + m.unit);
  ok(/\|80\.000\|吨\|/.test(plain(pageHtml('pages/aitrade/list', fx(i.data)))), '渲染出 80.000 吨');
  // 缺口类：主数标签「补货缺口」→ 单位「吨缺口」
  await H.seed(false); const ctx = { cfg: H.F.S.ai_trade_config[0], users: H.F.S.users };
  await H.M('store.js').upsertCase(H.cand({ type: 'REPLENISH_GAP', material: { i: 9 }, facts: { specName: 'HRB400E Φ18', deadline: '2026-10-09', trigger: { gapMilli: 30000 }, missing: [] }, needs: [{ taskKind: 'decide', role: 'boss' }] }), ctx);
  i = await H.mk('list', 'boss'); i.onShow(); await H.flush(); await H.flush();
  const g = i.data.items[0].main; ok(g && g.num === '30.000' && g.unit === '吨缺口', '缺口类主数 30.000 / 吨缺口：' + JSON.stringify(g));
  done('d1632');
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
