// -*- coding: utf-8 -*-
// d7000 · 问1000-4：词表兜底（rescue）取数必须带问句点的客户和日期；工具带不了就不取，不拿全公司／默认日期的数顶替；兜底作答也过归因闸。
// REVERT=1：把 rescue.js 里「带不了就不取」「带客户」两处在内存里撤成旧写法，对应组必须红。
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const REVERT = !!process.env.REVERT;
let src = fs.readFileSync(path.join(AI, 'rescue.js'), 'utf8');
if (REVERT) {
  const n0 = src.length;
  src = src.replace("if (party) { if (!CAP.party) { scoped = true; continue; } args.party = party; }", "");
  src = src.replace("if (dref.none) { scoped = true; continue; }", "");
  if (src.length === n0) throw new Error('REVERT 没换到');
}
const m = new Module(path.join(AI, 'rescue_t.js'), null); m.filename = path.join(AI, 'rescue_t.js'); m.paths = Module._nodeModulePaths(AI); m._compile(src, m.filename);
const RS = m.exports;
const asst = require(path.join(AI, 'assistant.js'));
const O = { allowed: ['getOutbound', 'getSales', 'getReceivables', 'getUnbilled', 'getArrivals', 'getPrices', 'getBizSummary', 'getMyPlans'], today: '2026-11-12', rangeOf: asst.rangeOf, specOf: asst.specOf, partyOf: asst.partyOf };
const pl = q => RS.plan(q, O);
(async () => {
  let p;
  p = pl('甲方钢铁有限公司这个月出库多少');
  ok(p.picks.length >= 1 && p.picks[0].tool === 'getOutbound' && p.picks[0].args.party === '甲方钢铁有限公司' && p.picks[0].args.from === '2026-11-01', '1 点了客户和本月：出库取数带 party 与 from/to（实得 ' + JSON.stringify(p.picks) + '）');
  p = pl('甲方钢铁有限公司欠款多少');
  ok(p.picks.length === 1 && p.picks[0].tool === 'getReceivables' && p.picks[0].args.party === '甲方钢铁有限公司', '2 欠款带 party');
  p = RS.plan('甲方钢铁有限公司最近到货', Object.assign({}, O, { allowed: ['getArrivals'] }));
  ok(p.picks.length === 0 && p.scoped === true, '3 点了客户、工具带不了客户：不取，标 scoped（实得 ' + JSON.stringify(p) + '）');
  p = pl('昨天进了啥货');
  ok(p.picks.length === 1 && p.picks[0].tool === 'getArrivals' && p.picks[0].args.date === '2026-11-11', '4 昨天到货：date 带昨天');
  p = pl('昨天欠款多少');
  ok(p.picks.length === 0 && p.scoped === true, '5 点了具体日子、工具带不了日期：不取');
  p = pl('11月3号发走了多少');
    ok(p.picks.some(x => x.args.from === '2026-11-03' && x.args.to === '2026-11-03'), '6 具体日期：from=to=当天');
  p = pl('前几天那批到货');
  ok(p.picks.length === 0 && p.scoped === true, '7 说不清是哪天：不取');
  p = pl('现在价格啥行情');
  ok(p.picks.length === 1 && !p.picks[0].args.party && !p.picks[0].args.date, '8 【反向】没点客户没点日子：照常取');
  const rt = asst.routeFor('甲方钢铁有限公司今天发走了多少', ['getOutbound', 'getSales'], [], { today: '2026-11-12' });
  ok(rt && rt.tool === 'getOutbound' && rt.args.party === '甲方钢铁有限公司', '10 问法路由补调出库也带客户（实得 ' + JSON.stringify(rt) + '）');
  // 9 端到端：模型超时，问甲公司，兜底只能出甲的数，不能把乙的数混进来
  const llm = require(path.join(AI, 'llm.js'));
  const ai = load('cloudfunctions/ai/index.js');
  const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10), T = bj(Date.now());
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u', _openid: 'o-u', name: 'u', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  const OUT = (id, party, w) => ({ _id: id, code: id, mode: 'out', date: T, voided: false, party, totalWeight: w, totalPieces: 1, orgUnit: '公司领导', channel: 'external', items: [{ spec: 'Φ20×12000', weight: w, pieces: 1, salePrice: 3000, saleAmount: w * 3000 }] });
  S.orders = [OUT('CK-A', '甲方钢铁有限公司', 11), OUT('CK-B', '乙方贸易有限公司', 77)];
  S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  as('o-u'); llm._setModel(() => { const e = new Error('网关错误'); e.status = 502; throw e; });
  const r = await ai.main({ action: 'assistant', question: '甲方钢铁有限公司今天发走了多少' });
  const tx = String((r && (r.data && r.data.text || r.text || r.msg)) || '');
  ok(!/77/.test(tx) && !/乙方/.test(tx), '9 端到端兜底：不混入别家客户的数（实得 ' + tx.slice(0, 80).replace(/\n/g, ' ') + '）');
  done();
})();
