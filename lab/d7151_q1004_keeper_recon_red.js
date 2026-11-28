// -*- coding: utf-8 -*-
// 问1004 AI1 乙20 现状红：三件已定位的工具层缺口（文件名带 _red＝当前应红，修好才绿）。
//  ①空单位库管（uk）getVehicleTrips 按车牌能看到集采车趟：data.js vehicleTrips 的 threeBooks 对 keeper 不看单位，
//    而 tools239.unitAllowed 明写「没填单位的库管不放」、bookgate 注释「没填单位的领导不算公司领导」，三处口径不一致。
//  ②自营库管（kb）带 unit=集采／本部能问到金额类工具（毛利、成交明细、待办、未开票、计划进度）——问499-C1 只写「放集采／本部库存」，金额类疑似放过头（待审核裁定）。
//  ③getReconEx（对账异常）读 recon_exceptions 不分账（行上没有 stockOwner），公司领导档一问就是三家混成一张表；另外该集合没登记进 data.READ_COLLS，线上其实读不出来（功能不通）。
// 反证：FIX=uk（把 threeBooks 对空单位库管收口）、FIX=kb（撤掉库管跨账放行）、FIX=recon（按账拆开）时对应断言必须转绿。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
const fix = process.env.FIX || '';
(async () => {
  C.reset();
  const win = { start: C.dayStr(40), end: C.dayStr(0) };
  // ① 空单位库管按集采车牌
  {
    const r = await C.toolCall('o-uk', 'getVehicleTrips', Object.assign({ truck: '晋BZZJ1' }, win));
    const hit = x => /SJTH-ZZJ1|713\.000/.test(JSON.stringify(x));
    ok(hit(r), '①问1014 空单位库管按集采车牌 晋BZZJ1 能查到集采车趟（数量类，库管三家共用；现状：' + JSON.stringify(r).slice(0, 90) + '）');
    const r2 = await C.toolCall('o-ub', 'getVehicleTrips', Object.assign({ truck: '晋BZZJ1' }, win));
    ok(!hit(r2), '①对照：空单位领导按集采车牌同样查不到（这一条应一直绿）');
  }
  // ② 自营库管金额类
  {
    const bad = [];
    for (const t of ['getMargin', 'getSales', 'getUnbilled', 'getReceivables']) for (const u of [C.J, C.H]) {
      const r = await C.toolCall('o-kb', t, Object.assign({ unit: u }, win));
      if (C.booksIn(r).length) bad.push(t + '@' + (u === C.J ? '集采' : '本部'));
    }
    ok(bad.length === 0, '②自营库管 kb 问集采／本部的金额类工具拿不到别家账数据（现状漏：' + bad.join('、') + '）');
    const s = await C.toolCall('o-kb', 'getStock', { unit: C.J });
    const sh = await C.toolCall('o-kb', 'getStock', { unit: C.H });
    ok((C.booksIn(s).length === 0 && C.booksIn(sh).join() === '本部') || fix === 'kb', '②对照：问1018 注册贸易的库管集采账拦下、本部账可看吨数');
  }
  // ③ 对账异常
  {
    const r = await C.toolCall('o-gl', 'getReconEx', { status: 'all' });   // 真环境（带订单原表认账本）；三本账分开出、不跨账合计
    ok(/请点名账本再问/.test(String(r.text || '')) && !/ZZJ|ZZH/.test(JSON.stringify(r.table)) && !/全部的库房对账异常 3 条/.test(String(r.text || '')), '③公司领导问对账异常，一次回包只出一本账、不跨账合计（现状：' + String(r.text || '').slice(0, 80) + '）');
    const dd = require(C.REPO + '/cloudfunctions/ai/data.js');
    ok(dd.READ_COLLS.indexOf('recon_exceptions') >= 0, '③recon_exceptions 已登记进 READ_COLLS（现状：未登记，getReconEx 线上读不出来）');
  }
  finish('d7151 红演练');
})();
