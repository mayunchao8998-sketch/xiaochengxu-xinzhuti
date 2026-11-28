// d401 · 2026-09-27 代码：第 74 条前端（规格-74 §4）——settle 四个写动作走共用层编号
// ① 事件带 __fn 的发到 settle 云函数、__fn 不发出去、带 _fv 2 和 reqId；② settle 平铺回话原样交给页面；
// ③ 结果未明走共用层三条出路，页面拿到 { unknown:true } 收尾不再弹；④「再交一次」发回 settle（带 renewOf），不发到 api；
// ⑤ 六处页面（导入发货表、结算回填 ×3、发票核销 / 撤销 ×2 处）都改走编号，不再直调 callFunction('settle') 的这四个动作
const path = require('path'), fs = require('fs');
require('./mpload');   // 挂全局 wx / getApp
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const calls = [];
let reply = null;
global.wx.cloud.callFunction = async o => { calls.push(JSON.parse(JSON.stringify(o))); return { result: reply(o) }; };
const sheets = [];
global.wx.showActionSheet = o => { sheets.push(o); };
global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); o.success({ randomValues: b.buffer }); };
global.getCurrentPages = () => [];
const api = require(path.join(MP, 'utils/api.js'));
const SF = require(path.join(MP, 'utils/submitFlow.js'));
(async () => {
  console.log('\n【d401】74 settle 写动作走共用层编号');
  reply = o => ({ ok: true, applied: { ok: 3 }, matched: 3, summary: { okN: 3 } });
  let r = await SF.settleFlow('apply', { fileID: 'cloud://x/a.xlsx' });
  const c0 = calls[0] || {};
  ok(c0.name === 'settle' && c0.data && c0.data.action === 'apply' && c0.data._fv === 2 && /^[A-Za-z0-9_-]{16,64}$/.test(String(c0.data.reqId || '')) && c0.data.__fn === undefined,
    '★ 74f-1 发到 settle 云函数，带 _fv 2 和编号，__fn 不发出去（' + c0.name + '）');
  ok(r && r.result && r.result.ok === true && r.result.matched === 3 && r.result.applied && r.result.applied.ok === 3, '★ 74f-2 settle 平铺回话原样交给页面（{ result: … }，页面照旧取字段）');
  // 结果未明：settle 回 unknown → 共用层按编号查 api 的 qReqResult（查不到）→ 三条出路；页面拿到 unknown
  calls.length = 0; sheets.length = 0;
  reply = o => o.name === 'settle' ? { ok: false, unknown: true, msg: '还没确认是否提交上' } : { ok: true, data: { found: false } };
  r = await SF.settleFlow('invoiceApply', { fileID: 'cloud://x/inv.zip' });
  const rid = (calls[0] && calls[0].data && calls[0].data.reqId) || '';
  ok(r && r.result && r.result.ok === false && r.result.unknown === true, '★ 74f-3 结果未明：页面拿到 { unknown:true }（收尾不再弹）');
  ok(calls.some(c => c.name === 'api' && c.data.action === 'qReqResult' && c.data.id === rid) && sheets.length === 1 && /还没确认是否提交上/.test(sheets[0].alertText || ''), '74f-4 共用层按同一编号查了 api 的 qReqResult，弹出三条出路');
  // 再交一次：发回 settle，带 renewOf
  calls.length = 0;
  reply = o => ({ ok: true, applied: { cars: 2, items: 2, amount: 1 } });
  sheets[0].success({ tapIndex: 1 });
  await new Promise(res => setTimeout(res, 30));
  const rn = calls.find(c => c.data && c.data.renewOf === rid) || {};
  ok(rn.name === 'settle' && rn.data.action === 'invoiceApply' && rn.data.reqId && rn.data.reqId !== rid && rn.data.__fn === undefined, '★ 74f-5 「再交一次」发回 settle（新编号 + renewOf 原编号），不发到 api（' + (rn.name || '没发') + '）');
  // 明确拒了：页面照旧拿到 ok:false + 原话
  calls.length = 0;
  reply = o => ({ ok: false, msg: '三方对账没全平，不能核销。请先在对账页核对差异。' });
  r = await SF.settleFlow('invoiceApply', { fileID: 'cloud://x/inv2.zip' });
  ok(r && r.result && r.result.ok === false && /三方对账没全平/.test(r.result.msg || '') && !r.result.unknown, '74f-6 明确拒了：页面拿到 ok:false 和原话');
  // 页面：六处都走编号
  const rd = f => fs.readFileSync(path.join(MP, f), 'utf8').replace(/\/\/[^\n]*/g, '');
  const pages = ['pages/settle/index.js', 'pages/add-tool/logic-settle.js', 'pages/add-tool/sheets/settle-sheet/index.js', 'pages/invoice/index.js', 'pages/add-tool/sheets/invoice-sheet/index.js'];
  const direct = pages.concat(['pages/import/index.js']).filter(f => /name:\s*'settle'[\s\S]{0,80}action:\s*'(apply|invoiceApply|invoiceUnapply|shipImport)'/.test(rd(f)));
  ok(!direct.length, '★ 74f-7 页面不再直调 callFunction(settle) 的四个写动作（' + (direct.join('、') || '一处没有') + '）');
  const use = pages.map(f => (rd(f).match(/settleFlow\('(apply|invoiceApply|invoiceUnapply)'/g) || []).length);
  ok(use.join(',') === '1,1,1,2,2' && /submitFlow\('shipImport', \{[^}]*__fn: 'settle'/.test(rd('pages/import/index.js')), '74f-8 结算回填 3 处、发票核销 / 撤销 4 处走 settleFlow，导入发货表走 submitFlow 指 settle（' + use.join(',') + '）');
  ok(pages.every(f => /res\.unknown/.test(rd(f))) && /err\.unknown/.test(rd('pages/import/index.js')), '74f-9 每处都接住结果未明（不再另弹「失败」）');
  console.log(bad ? '❌ d401 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d401 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
