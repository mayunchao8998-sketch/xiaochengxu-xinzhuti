// -*- coding: utf-8 -*-
// 问1123-21：库管 plateCheck／qChecks 按本人可见账过滤（别家账：plateCheck 回「无权限或不存在」、qChecks 静默剔除；本账照常）
// 问1123-22：getMillStock／getVehicleTrips 的回包末行必带「（以上数据取自：××账）」
// 反证：MUT=pcKeeperGate／qcKeeperGate／tagDailyMill 撤修后必须有断言变红（自己起子进程跑）
const C = require('./d7150_q1004_common.js');
const { ok, finish, S, as, ai, FAM, TOK, J, H } = C;
// 谁能碰哪本账：独立写死的期望（不调 keeperBookDenied）。键＝账本单位（''＝自营）
const CAN = { kb: { '': 1, [H]: 1 }, kj: { [J]: 1 }, kh: { [H]: 1 }, uk: { '': 1, [J]: 1, [H]: 1 } };
const NAMES = { kb: '贸易库管', kj: '集采库管', kh: '本部库管', uk: '没填单位库管' };
const LABEL = { kb: '自营账', kj: '集采分公司账', kh: '物资贸易总部账', uk: '自营账' };
(async () => {
  C.reset(s => {
    s.aichecks = [];
    s.orders.forEach(o => { o.wenxiBills = []; });
    FAM.forEach(ow => { const t = TOK[ow];
      ['i1', 'o1'].forEach(k => s.aichecks.push({ _id: 'plate_' + k + t, type: 'plate', orderId: k + t, truck: '晋X' + k + t, status: 'ok', reason: '', qa: [] })); });
  });
  for (const id of Object.keys(CAN)) {
    for (const ow of FAM) {
      const t = TOK[ow], may = !!CAN[id][ow];
      as('o-' + id);
      const r = await ai.main({ action: 'plateCheck', orderId: 'o1' + t });
      if (may) ok(r && r.ok !== false, NAMES[id] + ' plateCheck 本账/可见账 ' + (ow || '自营') + ' 照常（ok）');
      else ok(r && r.ok === false && /无权限或不存在/.test(String(r.msg || r.error || JSON.stringify(r))), NAMES[id] + ' plateCheck 别家账 ' + (ow || '自营') + ' 回无权限或不存在');
    }
    as('o-' + id);
    const q = await ai.main({ action: 'qChecks', orderIds: FAM.map(ow => 'o1' + TOK[ow]).concat(FAM.map(ow => 'i1' + TOK[ow])) });
    const got = ((q && q.data) || []).map(x => x.orderId).sort().join();
    const want = FAM.filter(ow => CAN[id][ow]).reduce((a, ow) => a.concat(['i1' + TOK[ow], 'o1' + TOK[ow]]), []).sort().join();
    ok(got === want, NAMES[id] + ' qChecks 只返回可见账的单：' + got);
  }
  // 非库管不受影响：运维 plateCheck 三本账都能核
  as('o-a'); const ra = await ai.main({ action: 'plateCheck', orderId: 'o1' + TOK[J] }); ok(ra && ra.ok !== false, '运维 plateCheck 集采账照旧');
  // 标注：三个工具的回包末行必出（含没有数据的回包）
  // getDaily 的账本末行由 d8011 断言（它有取数实现、不走 answerCore，问1123-26）
  const calls = [['getMillStock', {}], ['getVehicleTrips', { truck: '晋Q99999' }], ['getVehicleTrips', { truck: '晋B' + TOK[''] + '1' }]];
  for (const id of Object.keys(CAN)) for (const [tool, args] of calls) {
    const x = await C.askTool('o-' + id, '查一下', tool, args);
    const tag = '（以上数据取自：' + LABEL[id] + '）';
    ok(x.all.indexOf(tag) >= 0, NAMES[id] + ' ' + tool + (args.truck ? '(' + args.truck + ')' : '') + ' 标「' + tag + '」');
  }
  if (!process.env.MUT) {
    const cp = require('child_process');
    for (const m of ['pcKeeperGate', 'qcKeeperGate', 'tagDailyMill']) {
      const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + m + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    }
  }
  finish('d8009');
})();
