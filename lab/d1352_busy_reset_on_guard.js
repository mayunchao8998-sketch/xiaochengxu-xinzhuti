// d1352 · 2026-10-10 S 路（本版五优先「提交三态防重」）：结果回来时碰到身份守卫提前 return，忙态不复位。
//   ① aiask 待提交卡片：提交在路上换了身份，回来 busy 一直是 true，卡片永远「提交中」；
//   ② unitstock/detail、unitstock/fixes 的 send：同一页身份变了，回来 saving 一直是 true，页上所有按钮都被拦。
//   修：守卫 return 前复位 busy / saving（页已销毁或被新一轮读取重置的不管：load 本来就把 saving 清零）。
// 反证：M1 撤 aiask 复位 → a1 红；M2 撤 detail 复位 → d1/d2 红；M3 撤 fixes 复位 → f1/f2 红。
const { mkPage } = require('./mpload');
let good = 0, bad = 0;
const ok = (n, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + n + ' ' + m); if (c) good++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 40; i++) await tick(); };
const ME1 = { _openid: 'o1', role: 'keeper', name: '甲', status: 'active' }, ME2 = { _openid: 'o2', role: 'keeper', name: '乙', status: 'active' };

// 一页 unitstock：send 在路上换身份（h.me 换人），再放行云调用；返回回来后的 saving
async function unitRun(rel, how) {
  let release = null;
  const h = { me: ME1, call: () => new Promise((res, rej) => { release = how === 'fail' ? () => rej(new Error('网络不通')) : () => res({}); }), alert: () => {}, modal: () => {} };
  const pg = mkPage(rel, h);
  pg._alive = true; pg._seq = 1; pg.data.state = 'ok'; pg.data.saving = false;
  pg.load = () => Promise.resolve();
  const p = pg.send('someAction', { x: 1 });
  await settle();
  const mid = pg.data.saving;
  h.me = ME2; release(); await p.catch(() => {}); await settle();
  return { mid, after: pg.data.saving };
}

// aiask：待提交卡片提交在路上换身份（h.me 换人）
async function aiaskRun(how) {
  let release = null;
  const h = { me: ME1, call: async (a) => { if (a === 'openIntent') return { intentId: 'i1' }; if (a === 'me') return {}; return new Promise((res, rej) => { release = how === 'fail' ? () => rej(new Error('网络不通')) : () => res({ code: 'JH-1' }); }); },
    alert: () => {}, modal: () => {} };
  const pg = mkPage('pages/aiask/index.js', h);
  const form = {
    cars: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ uid: 'u1', spec: 'HRB400E Φ25', specIndex: 0, pieces: '10', weight: '5', price: '3000' }] }],
    planDate: '', projectName: '某项目', address: '某地', customerName: '某客户', staff: true, salesManager: '张三', err: '', busy: false, okCode: '', totalWeight: '5'
  };
  pg.idGuard(); await settle();                       // 让页面记下 ME1 的身份键（会清消息、重取开场，随后再放卡片）
  pg.data.msgs = [{ id: 'm1', idk: pg._idk, form: form }];
  pg._pcPass = 'm1';                                  // 问088 L415：提交前先出确认卡，点「提交计划」后才放行；演练直接模拟已点过确认
  pg.onDraftSubmit({ currentTarget: { dataset: { id: 'm1' } } });
  await settle();
  const mid = pg.data.msgs[0] && pg.data.msgs[0].form.busy;
  h.me = ME2; release(); await settle();
  return { mid, after: pg.data.msgs[0] && pg.data.msgs[0].form.busy };
}

async function main() {
  // 问1184-03：unitstock/detail、fixes 两页已删，d1/d2、f1/f2 退役（原文见 docs/问1184-03-演练退役清单-A组.md）
  for (const how of ['ok', 'fail']) {
    const a = await aiaskRun(how);
    ok('a' + (how === 'ok' ? 1 : 2), a.mid === true && a.after === false, 'aiask 待提交卡片（' + how + '）回来时身份已变：busy 复位（发出后 ' + a.mid + '，回来后 ' + a.after + '）');
  }
  console.log('\n结果 ' + good + ' 过 / ' + bad + ' 红');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('  ❌ 演练自身出错', e && e.stack || e); process.exit(2); });
