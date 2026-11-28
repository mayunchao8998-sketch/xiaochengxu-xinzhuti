// d1351 · 2026-10-10 S 路（本版五优先「提交三态防重」）：utils/api.js 里「转人工」「转运维核实」自己没回音（结果未明）时，
//   原来标题写「没转上，再点一次」——叫人再点＝可能重复提交，绕开共用规则。
//   现在：走共用 unknown 处理（api.alert：标题「还没确认是否提交上」，三条出路），不新写文案。
// 反证：M1 openManual 还原「没转上，再点一次」→ m1 红；M2 verifyReq 还原 → v1 红。
const path = require('path');
let good = 0, bad = 0;
const ok = (n, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + n + ' ' + m); if (c) good++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 20));
require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
let mode = 'net', modals = [], sheets = [];
global.wx.cloud.callFunction = async o => {
  if (mode === 'net') throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 });
  return { result: { ok: true, data: { found: false } } };
};
global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = i + 5; o.success({ randomValues: b.buffer }); };
global.getCurrentPages = () => [];
global.wx.showModal = o => { modals.push(o); };
global.wx.showActionSheet = o => { sheets.push(o); };
const API = require(path.join(MP, 'utils/api.js'));
const bad1 = t => /没转上|再点一次/.test(t || '');

(async () => {
  // m 转人工没回音
  modals = []; sheets = [];
  const r = await API.openManual('jin', '差异结案');
  await tick();
  ok('m1', r === null && sheets.length === 1 && sheets[0].alertText === '还没确认是否提交上' && !modals.some(m => bad1(m.title)),
    '转人工结果未明：走共用三条出路，标题「还没确认是否提交上」，不再弹「没转上，再点一次」（弹窗 ' + JSON.stringify(modals.map(m => m.title)) + '；三条出路 ' + JSON.stringify(sheets.map(s => s.alertText)) + '）');
  // m2 明确没办成仍说原话
  mode = 'ok';
  global.wx.cloud.callFunction = async () => ({ result: { ok: false, msg: '还没开通' } });
  modals = []; sheets = [];
  await API.openManual('jin', '差异结案'); await tick();
  ok('m2', modals.length === 1 && modals[0].title === '没有办成' && modals[0].content === '还没开通' && !sheets.length, '转人工明确没办成：仍说原话（得 ' + JSON.stringify(modals.map(m => m.title + '/' + m.content)) + '）');
  // v 转运维核实没回音：先造一张三条出路，点第三条
  mode = 'net';
  global.wx.cloud.callFunction = async () => { throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 }); };
  modals = []; sheets = [];
  API.unknownSheet('r' + 'b'.repeat(32), false);
  const first = sheets.pop();
  first.success({ tapIndex: 2 }); await tick(); await tick();
  ok('v1', sheets.length === 1 && sheets[0].alertText === '还没确认是否提交上' && !modals.some(m => bad1(m.title)),
    '转运维核实没回音：走共用三条出路，不弹「没转上，再点一次」（弹窗 ' + JSON.stringify(modals.map(m => m.title)) + '；三条出路 ' + JSON.stringify(sheets.map(s => s.alertText)) + '）');
  console.log('\n结果 ' + good + ' 过 / ' + bad + ' 红');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 演练自身出错', e && e.stack || e); process.exit(2); });
