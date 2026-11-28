// lk07 · 客户问 AI「现货」和客户现货页是不是同一个数（B4：可用 = 结存 − 已锁，提了计划不扣）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const C = require('./lk_common');
const { S, ok, call, reset, sub, probe, fmt, near, SPEC, truck } = C;
const { load, as } = require('../load');
const ai = load('cloudfunctions/ai/index.js');
(async () => {
  reset(20);
  let r = await sub(8, { lockMode: true }); await call('o-b', { action: 'reviewPlan', id: r.data.id, pass: true });   // 已锁 8
  r = await sub(5); const P = r.data.id;                                                                                  // 待批 5（不占）
  r = await call('o-g', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', trucks: [truck(3, true, '晋C00003')] });   // 客户已提 3（不占）
  const o = await probe(); console.log('  现货页', fmt(o));
  as('o-a'); r = await ai.main({ action: 'setAiConfig', guestEnabled: true, on: true });
  as('o-g'); r = await ai.main({ action: 'assistant', quick: 'stock' });
  if (!r.ok) { console.log('  AI 返回：', r.msg); process.exit(0); }
  const row = (r.data.table || []).find(x => x['规格'] === SPEC) || {};
  console.log('  AI 回答：', r.data.text, '｜表：', JSON.stringify(row));
  ok(near(Number(row['现货吨']), o.guest), 'AI 现货吨 = 客户现货页可用（页 ' + o.guest + '，AI ' + row['现货吨'] + '）');
  console.log(C.bad ? '\nlk07 有 ' + C.bad + ' 处不对' : '\nlk07 全过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
