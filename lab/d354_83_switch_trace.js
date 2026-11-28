// d354 · 2026-09-27 代码：第 83 条 §三 改开关留痕（规格-83 §五 6，审核 5ev）
// setWriteOpen 从「文档不在」（上线默认）开一次、关一次 → writeOpen 跟着变、oplogs 各恰一条且字段齐、result done；
// 非运维 / 缺原因 / key 不在三值 / open 不是布尔 / 旧前端 / 没编号 拒且零写；写痕失败不改开关；改开关失败痕改 failed；两人同时改只成一个
const H = require('./h83_common');
const { S, stub, seed, setGate, snap, call, say } = H;
const ok = H.mkOk();
const W = () => (S.switches || []).find(x => x && x._id === 'writeOpen') || null;
const traces = () => S.oplogs.filter(x => x.kind === 'switch');
// 「零写」口径：开关文档和开关痕（kind:'switch'）都不动。setWriteOpen 按规格进 REQ_MUST，被拒照常记 reqResults / 运维审计，同别的写动作
const swSnap = () => JSON.stringify([W(), traces()]);
const FIELDS = ['kind', 'action', 'switchId', 'key', 'from', 'to', 'reason', 'by', 'byRole', 'openid', 'at', 'ymd', 'rev', 'result'];
const SET = (key, open, reason, x) => Object.assign({ action: 'setWriteOpen', key: key, open: open, reason: reason }, x || {});
const P = Object.getPrototypeOf(stub.database().collection('x'));
const add0 = P.add, upd0 = P.update, doc0 = P.doc;

(async () => {
  console.log('\n【d354】83 setWriteOpen 留痕');
  seed('absent');
  let r = await call('o-a', SET('multiCar', true, '上线后放开多车'));
  let t = traces();
  ok(r.ok && W() && W().multiCar === true && W().mergeNotice === false && W().repairLedger === false && W().rev === 1 && W().by === '人a' && W().reason === '上线后放开多车' && W().at,
    '★ SW-1 文档不在时运维开 multiCar：建出 writeOpen（只开这一项，另两项关），rev 1，by / at / reason 齐（' + say(r) + '）');
  ok(t.length === 1 && FIELDS.every(k => t[0][k] !== undefined) && t[0].result === 'done' && t[0].from === false && t[0].to === true && t[0].key === 'multiCar' && t[0].rev === 1,
    '★ SW-2 oplogs 恰一条，字段齐（' + FIELDS.filter(k => t[0] && t[0][k] === undefined).join('、') + '缺）、result done');
  ok(t[0] && t[0].openid !== 'o-a' && /\*/.test(String(t[0].openid)), 'SW-3 痕里的 openid 打码（' + (t[0] && t[0].openid) + '）');
  r = await call('o-a', SET('multiCar', false, '发现问题先关'));
  t = traces();
  ok(r.ok && W().multiCar === false && W().rev === 2 && W().reason === '发现问题先关' && t.length === 2 && t[1].result === 'done' && t[1].from === true && t[1].to === false,
    '★ SW-4 再关：writeOpen 跟着变、rev 2，痕再多恰一条（' + say(r) + '）');
  let s0 = swSnap();
  r = await call('o-a', SET('multiCar', false, '再关一次'));
  ok(r.ok && swSnap() === s0, 'SW-5 已经是关的再关：回原样，不写痕不改开关');
  // 拒且零写
  const bads = [
    ['库管', 'o-k', SET('multiCar', true, '想开')], ['公司领导', 'o-bt', SET('multiCar', true, '想开')], ['客户', 'o-g', SET('multiCar', true, '想开')], ['闻喜库', 'o-w', SET('multiCar', true, '想开')],
    ['没注册的微信', 'o-nobody', SET('multiCar', true, '想开')], ['缺原因', 'o-a', SET('multiCar', true, '')], ['原因一个字', 'o-a', SET('multiCar', true, '开')],
    ['key 不在三值', 'o-a', SET('entry', true, '想开')], ['key 是原型名', 'o-a', SET('constructor', true, '想开')], ['open 是字符串', 'o-a', SET('multiCar', 'true', '想开')],
    ['旧前端（没 _fv）', 'o-a', SET('multiCar', true, '想开', { _fv: undefined, reqId: undefined })], ['新前端没编号', 'o-a', SET('multiCar', true, '想开', { reqId: undefined })]
  ];
  for (const [name, who, ev] of bads) {
    s0 = swSnap();
    r = await call(who, ev);
    ok(!r.ok && swSnap() === s0, '★ SW-6 ' + name + '：拒，开关和开关痕零写（' + say(r) + '）');
  }
  // 写痕失败 → 开关不变
  P.add = async function (o) { if (this.name === 'oplogs' && o && o.data && o.data.kind === 'switch') { const e = new Error('timeout (d354 痕)'); e.errCode = -501001; throw e; } return add0.call(this, o); };
  const w0 = JSON.stringify(W());
  r = await call('o-a', SET('repairLedger', true, '补账放开'));
  P.add = add0;
  ok(!r.ok && JSON.stringify(W()) === w0 && traces().length === 2, '★ SW-7 写痕失败：开关不改（' + say(r) + '）');
  // 改开关失败 → 痕 failed
  P.update = async function (o) { if (this.name === 'switches') { const e = new Error('timeout (d354 开关)'); e.errCode = -501001; throw e; } return upd0.call(this, o); };
  r = await call('o-a', SET('repairLedger', true, '补账放开'));
  P.update = upd0;
  t = traces();
  ok(!r.ok && JSON.stringify(W()) === w0 && t.length === 3 && t[2].result === 'failed', '★ SW-8 改开关失败：开关不变，痕改 failed（' + say(r) + '）');
  // 两人同时改：第二个读到的是旧 rev，条件更新落空 → 痕 failed、回刷新
  const stale = JSON.parse(JSON.stringify(W()));
  P.doc = function (id) { const d = doc0.call(this, id); if (this.name === 'switches' && id === 'writeOpen') d.get = async function () { return { data: JSON.parse(JSON.stringify(stale)) }; }; return d; };
  W().rev = 9; W().mergeNotice = true;   // 别人刚改过
  r = await call('o-a', SET('repairLedger', true, '补账放开'));
  P.doc = doc0;
  t = traces();
  ok(!r.ok && W().repairLedger === false && W().rev === 9 && t[t.length - 1].result === 'failed', 'SW-9 并发：拿旧 rev 的那次改不上，痕 failed（' + say(r) + '）');
  // 集合没建：改不了，回系统忙，不写痕
  seed('absent');
  S.__missing = ['switches'];
  s0 = swSnap();
  r = await call('o-a', SET('multiCar', true, '上线后放开'));
  ok(!r.ok && swSnap() === s0 && traces().length === 0, 'SW-10 switches 集合没建：拒、零写（' + say(r) + '）');
  // 开了以后闸真的放行（开关与闸同一把尺子）
  seed('absent');
  await call('o-a', SET('multiCar', true, '放开'));
  // 2026-09-27 T5：新建的开关文档 custOut 默认关——只开 multiCar，出库申请照拒；再开 custOut 才放行
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: H.RID('sw-open0') }, H.APP()));
  ok(!r.ok && r.msg === '客户存货出库暂停办理，请联系库管', 'SW-11a 只开 multiCar、custOut 没开：出库申请拒（' + say(r) + '）');
  await call('o-a', SET('custOut', true, '放开'));
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: H.RID('sw-open') }, H.APP()));
  ok(r.ok, 'SW-11 setWriteOpen 开了 multiCar、custOut：多车申请真的放行（' + say(r) + '）');
  ok.end('d354');
})().catch(e => { console.error(e); process.exit(1); });
