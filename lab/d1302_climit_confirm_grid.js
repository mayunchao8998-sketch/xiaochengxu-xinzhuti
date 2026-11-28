// d1302 · 2026-10-10 Pa 路（Codex 0003 第二节 3，P039）：额度页「记一笔」——
// 不再在表单下用一行把动作和「调整后总额度」串成一句（climit.wxml:133 那条 fnote）；
// 改为点保存后出确认半屏，数格摆真实的调整前 / 调整后总额度；值未知（读失败、还在算、金额非法）不出预计总额。
// 防误操作内容保留（保存后不可修改、第一次记账核对旧批），确认后才发。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
(async () => {
  console.log('\n【d1302】额度页记一笔：确认半屏数格，调整前后真实值');
  const w = fs.readFileSync(path.join(MP, 'pages/climit/index.wxml'), 'utf8');
  ok(!/调整后总额度 ' \+/.test(w) && !/fbPreview/.test(w) && !/fbAfterWan/.test(w), '表单下不再有「动作＋调整后总额度」串句');
  const sh = (w.match(/<sheet[^>]*show="\{\{!!fbCf\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
  ok(!!sh, '有确认半屏（sheet show=fbCf）');
  // 10-19 eba613a9（问003 间距做偏七项改回定稿）：金额标签补单位成「金额（元）」，单位写进标签
  ok(/class="hstats[^"]*"[\s\S]*?<view class="hk">日期<\/view><view class="hn">\{\{fbCf\.date\}\}<\/view>[\s\S]*?<view class="hk">金额（元）<\/view><view class="hn">\{\{fbCf\.amt\}\}<\/view>/.test(sh), '半屏数格：日期 / 金额（元）（标签在上、数字在下，单位进标签）');
  ok(/wx:if="\{\{fbCf\.known\}\}"[\s\S]*?调整前总额度[\s\S]*?\{\{fbCf\.before\}\}[\s\S]*?调整后总额度[\s\S]*?\{\{fbCf\.after\}\}/.test(sh), '调整前 / 调整后总额度只在已知时出，数格');
  ok(/slot="foot"[\s\S]*?bindtap="fbConfirmSave"/.test(sh) && /bindtap="addBatch"/.test(w), '确认按钮在半屏底部，表单按钮仍是 addBatch');
  ok(!/·/.test(sh), '半屏不用「·」串数');

  const sent = [], toasts = [];
  let modals = 0;
  global.wx.showToast = o => toasts.push(o.title);
  global.wx.showModal = o => { modals++; o.success && o.success({ confirm: true }); };
  const pg = mkPage('pages/climit/index.js', {
    call: async (a, d) => { if (a === 'addFundBatch') { sent.push(d); return {}; } if (a === 'openIntent') return { intentId: 'I1' }; return { fundLimit: 4800000, fundBatches: [] }; },
    modal: o => { modals++; o.success && o.success({ confirm: true }); }, alert() {} });
  pg.load = () => {};
  const base = { loading: false, error: '', usageLoading: false, usageErr: '', totalWan: '480.000', fbLimit: 4800000, fbDate: '2026-10-10', canEdit: true, byBatch: true, openingOnly: false, batches: [] };
  pg.setData(base); pg._fbBase = 4800000;
  pg.onFbAmount({ detail: { value: '100000' } });
  pg.addBatch(); await flush();
  const c = pg.data.fbCf || {};
  ok(sent.length === 0 && modals === 0, '点保存先不发、不弹系统框（发 ' + sent.length + '，弹 ' + modals + '）');
  ok(c.known === true && c.before === '480.000' && c.after === '490.000' && c.date === '2026-10-10' && /100,000\.00/.test(c.amt || ''), '增加 10 万：调整前 480.000 / 调整后 490.000 万元（' + JSON.stringify(c) + '）');
  ok(/保存后不可修改/.test(c.text || ''), '防误操作原话保留');
  pg.fbConfirmSave(); await flush(); await flush();
  ok(sent.length === 1 && sent[0].amount === 100000 && sent[0].kind === 'pay' && !pg.data.fbCf, '确认后才发 +100000，半屏收起');

  // 冲减·更正
  pg.setData(Object.assign({}, base, { fbDir: 'sub', fbKind: 'reverse', fbOf: 'B1', fbOfText: '第 1 批', fbReason: '录错' })); pg._fbBase = 4800000;
  pg.onFbAmount({ detail: { value: '50000' } });
  pg.addBatch(); await flush();
  ok(pg.data.fbCf && pg.data.fbCf.after === '475.000', '更正 5 万：调整后 475.000');
  pg.fbCfClose();
  ok(!pg.data.fbCf && sent.length === 1, '关掉半屏不发');
  // 调批次：前后相等
  pg.setData(Object.assign({}, base, { fbDir: 'sub', fbKind: 'reclass', fbFrom: 'B2', fbTo: 'B1', fbFromText: '第 2 批', fbToText: '第 1 批', fbReason: '挪' })); pg._fbBase = 4800000;
  pg.onFbAmount({ detail: { value: '30000' } });
  pg.addBatch(); await flush();
  ok(pg.data.fbCf && pg.data.fbCf.before === pg.data.fbCf.after && pg.data.fbCf.after === '480.000', '调批次：调整前后相等');
  pg.fbCfClose();
  // 未知：已用还在算 / 读失败
  pg.setData(Object.assign({}, base, { fbDir: 'add', fbKind: '', usageErr: '已用暂不可用' })); pg._fbBase = 4800000;
  pg.onFbAmount({ detail: { value: '10000' } });
  pg.addBatch(); await flush();
  ok(pg.data.fbCf && pg.data.fbCf.known === false && !pg.data.fbCf.after, '总额度未知（已用读失败）→ 不出预计总额');
  pg.fbCfClose();
  pg.setData(Object.assign({}, base, { usageLoading: true })); pg._fbBase = 4800000;
  pg.addBatch(); await flush();
  ok(pg.data.fbCf && pg.data.fbCf.known === false, '还在算 → 不出预计总额');
  pg.fbCfClose();
  // 非法金额：不出半屏
  pg.setData(base); pg.onFbAmount({ detail: { value: 'abc' } });
  pg.addBatch(); await flush();
  ok(!pg.data.fbCf && toasts.pop() === '填金额', '金额非法 → 不出半屏，提示填金额');
  // 第一次记账：旧批核对保留
  pg.setData(Object.assign({}, base, { openingOnly: true, batches: [{ date: '2026-08-13', amountText: '4,800,000.00' }] })); pg._fbBase = 4800000;
  pg.onFbAmount({ detail: { value: '10000' } });
  pg.addBatch(); await flush();
  ok(pg.data.fbCf && /2026-08-13 打款 ¥4,800,000\.00/.test(pg.data.fbCf.text || ''), '第一次记账：上线前各批核对保留');
  console.log(bad === 0 ? '\n✅ d1302 全过' : ('\n❌ d1302 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
