// -*- coding: utf-8 -*-
// 问1004 AI1 乙20：工具 × 人 × 参数 矩阵。每个取数工具、每类人，带「点名另两家的单位／客户／单号／规格」等参数调用，
// 回包里不许出现别家账的记号（ZZS 自营／ZZJ 集采／ZZH 本部：客户、单号、车牌、规格、独有吨数）；
// 公司领导、杨晓锋档、运维问「全公司」只许分三行各算各的，不许把三家加在一起。
// 例外：①库管 uk（空单位）按问1014 可问集采／本部的数量类工具（KEEPER_QTY），金额类仍严查；②自营库管按问452「库房共用」/问499-C1 可问集采、本部（单独在 d7151 红演练里钉其金额类工具）。
// 反证：MUT=unitAll（撤掉单位闸，一律放行）／MUT=ledgerUnitNull（集采本部人不再锁本账），本演练必须有红。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
const ALL = { sb: '自营', pb: '自营', bb: '自营', us: '自营', up: '自营', uk: '自营', ub: '自营', sg: '自营', bt: '自营', sj: '集采', pj: '集采', kj: '集采', bj: '集采', sh: '本部', ph: '本部', kh: '本部', bh: '本部' };
const PRIV = ['gl', 'ya', 'a'];
const KEEPER_QTY = ['getStock', 'getRunout', 'getOutbound', 'getArrivals', 'getInboundBatches', 'getVehicleTrips', 'getBinderStatus', 'getMillStock', 'getPriceHistory'];   // 问1014：库管只有一个、三家共用，数量类三家都能问（按账分开标账本）；金额类仍在矩阵里严查
// 回包里把请求自己带的字（问的客户名、单号、规格、车牌）原样回显的部分先抹掉，只看工具自己带出来的别家数据
const strip = (r, a0) => { let s = JSON.stringify(r === undefined ? null : r); Object.keys(a0).forEach(k => { const v = a0[k]; if (typeof v === 'string' && v.length > 2) s = s.split(v).join('·'); }); return s; };
const SKIP = ['queryMetric', 'exportFile', 'draftPlan'];
(async () => {
  C.reset();
  const TOOLS = Object.keys(C.asst.TOOLS).filter(t => SKIP.indexOf(t) < 0);
  console.log('工具数 ' + TOOLS.length);
  const win = { start: C.dayStr(40), end: C.dayStr(0), from: C.dayStr(40), to: C.dayStr(0), days: 60 };
  const variants = me => {
    const v = [{}, { unit: C.J }, { unit: C.H }, { unit: '*' }, { status: 'all' }];
    C.FAM.forEach(o => { const t = C.TOK[o]; v.push({ party: '客户' + t + '甲公司', customer: '客户' + t + '甲公司', customerName: '客户' + t + '甲公司', name: '客户' + t + '甲公司', keyword: t, code: 'SJTH-' + t + '1', docNo: 'SJTH-' + t + '1', spec: C.SPEC[o], truck: '晋B' + t + '1' }); });
    return v;
  };
  for (const k of Object.keys(ALL)) {
    const me = C.meOf(k), own = ALL[k], vio = [];
    for (const t of TOOLS) for (const a0 of variants(me)) {
      const r = await C.toolCall(me._openid, t, Object.assign({}, win, a0));
      const f = C.booksIn(strip(r, a0)).filter(b => b !== own && !(['sb', 'pb', 'kb', 'bb'].indexOf(k) >= 0 && b === '本部'));   // 问1025：贸易分公司的人运营自营＋本部两本，本部记号可带；集采记号仍一律不许
      if (f.length && !(k === 'uk' && KEEPER_QTY.indexOf(t) >= 0)) vio.push(t + JSON.stringify(a0).slice(0, 40) + '→' + f.join('+'));
    }
    ok(vio.length === 0, k + '（' + (own || '无本账') + '）所有工具不带出别家账记号' + (vio.length ? '：' + vio.slice(0, 4).join('；') + ' 共' + vio.length : ''));
  }
  // 自营库管：问452 库房共用，只放集采／本部的库存类；这里只记录它在哪些工具上拿到了别家账（金额类的判断在 d7151 红演练）
  {
    const me = C.meOf('kb'), got = {};
    for (const t of TOOLS) for (const u of [C.J, C.H]) { const r = await C.toolCall(me._openid, t, Object.assign({}, win, { unit: u })); if (C.booksIn(r).some(b => b !== '自营')) got[t] = 1; }
    console.log('  （记录）自营库管 kb 带 unit 能拿到别家账的工具：' + Object.keys(got).join('、'));
    ok(true, 'kb 记录已列出（判定见 d7151）');
  }
  // 公司领导档：问「全公司」只许分行，不加总
  for (const k of PRIV) {
    const me = C.meOf(k), bad = [];
    for (const t of ['getOutbound', 'getArrivals', 'getInboundBatches']) {
      const r = await C.toolCall(me._openid, t, Object.assign({}, win, { unit: '*' }));
      const us = r && r.data && r.data.units;
      if (!Array.isArray(us) || us.length !== 3) bad.push(t + ' 不是三行');
      const tx = String(r && r.text || '');
      if (/(三家合计|全公司合计|全公司共|三家共)/.test(tx)) bad.push(t + ' 出现合计');
    }
    ok(bad.length === 0, k + ' 问全公司：出库／到货／入库批次各分三行、不出合计' + (bad.length ? '：' + bad.join('；') : ''));
    const bad2 = [];
    for (const t of TOOLS) for (const a0 of variants(me)) {
      const r = await C.toolCall(me._openid, t, Object.assign({}, win, a0));
      const bs = C.booksIn(strip(r, a0));
      // 问1085-05：运维的待办清单把待批计划按账分三行（各写各的数、noSum、不出合计）才算不混；一行混加不算
      const perAp = t === 'getApprovals' && k === 'a' && !!(r && r.data && r.data.noSum === true && r.data.total === undefined && !/合计/.test(String(r.text || '')) && (r.data.items || []).filter(x => /^待审批计划·/.test(x.k)).length === 3 && (r.table || []).every(x => !/合计/.test(JSON.stringify(x))));
      const per = (['getOutbound', 'getArrivals', 'getInboundBatches'].indexOf(t) >= 0 && a0.unit === '*') || perAp;
      if (bs.length > 1 && !per) bad2.push(t + JSON.stringify(a0).slice(0, 30) + '→' + bs.join('+'));
    }
    ok(bad2.length === 0, k + ' 其余工具单次回包不混多本账' + (bad2.length ? '：' + bad2.slice(0, 4).join('；') : ''));
  }
  finish('d7150 工具矩阵');
})();
