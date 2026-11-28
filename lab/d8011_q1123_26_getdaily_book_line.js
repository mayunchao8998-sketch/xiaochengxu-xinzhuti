// -*- coding: utf-8 -*-
// 问1123-26：getDaily 有取数实现（actQDaily 读 aidaily），只是不走 answerCore、原先不带账本末行。
// 断言：①有当日提示文档时六种身份都读到数（两家寄存单位读到本单位 consign、不读全公司自营批量）；②回包带「（以上数据取自：××账）」，账名按本人账；
//       ③没生成的回包也标；④没生成时不编数；⑤预取成文（preroute.textOf）有正文才带末行。
// 反证：MUT=tagDailyLine 撤修后必须有断言变红。
const C = require('./d7150_q1004_common.js');
const { ok, finish, S, dayStr } = C;
const WHO = { 'o-kb': ['贸易库管', '自营账'], 'o-kj': ['集采库管', '集采分公司账'], 'o-kh': ['本部库管', '物资贸易总部账'], 'o-uk': ['没填单位库管', '自营账'], 'o-a': ['运维', '自营账'], 'o-ub': ['业务经理', '自营账'] };
const tagOf = id => '（以上数据取自：' + WHO[id][1] + '）';
(async () => {
  C.reset(s => { s.aidaily = [{ _id: dayStr(0), day: dayStr(0), aiOk: true, digest: '今日摘要X', oldest: [{ spec: '螺纹钢 HRB400E 16', days: 50 }], batchNote: '压库提醒Y', bands: [{ spec: '16', last: 3300, chg5: 10, trend: 'up', enough: true }], market: '行情Z' }]; });
  for (const id of Object.keys(WHO)) {
    const x = await C.askTool(id, '今天有什么提示', 'getDaily', {});
    const seen = String(x.seen.slice(-1));
    ok(/"day":"/.test(seen) && !/还没生成/.test(seen), WHO[id][0] + ' getDaily 读到当日提示（有取数实现）');
    ok(seen.indexOf(tagOf(id)) >= 0, WHO[id][0] + ' getDaily 回包带「' + tagOf(id) + '」');
  }
  ok(/"consign"/.test(String((await C.askTool('o-kj', '今天有什么提示', 'getDaily', {})).seen.slice(-1))), '集采库管拿到的是本单位 consign，不是全公司自营批量');
  ok(!/压库提醒Y/.test(String((await C.askTool('o-kh', '今天有什么提示', 'getDaily', {})).seen.slice(-1))), '本部库管读不到自营批量的压库提醒');
  S.aidaily = [];
  for (const id of Object.keys(WHO)) {
    const x = await C.askTool(id, '今天有什么提示', 'getDaily', {});
    const seen = String(x.seen.slice(-1));
    ok(/还没生成/.test(seen) && !/"day":"/.test(seen), WHO[id][0] + ' 没生成时如实说没生成、不编数');
    ok(seen.indexOf(tagOf(id)) >= 0, WHO[id][0] + ' 没生成的回包同样带账本末行');
  }
  const pr = require('../cloudfunctions/ai/preroute.js');
  if (pr.textOf) {
    ok(pr.textOf({ digest: '', bandNote: '', market: '', bookLine: 'L' }) === '', '预取：只有末行没正文，不算有话');
    ok(pr.textOf({ digest: 'D', bookLine: 'L' }) === 'D\nL', '预取：有正文才补末行');
  }
  if (!process.env.MUT) {
    const cp = require('child_process');
    for (const m of ['tagDailyLine']) {
      const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + m + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    }
  }
  finish('d8011');
})();
