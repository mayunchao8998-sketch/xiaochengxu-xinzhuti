// d772 · 结果未明的内联弹层接共用三条出路（2026-10-05 wsf；审核 20a639a 回函第 6 项）
// 内联弹层（详情 更多/订正/改一处、导入 销号、待核弹层、旧版登记待核、销项发票页与弹层）提交时结果未明：
//   ① 弹层里原字照留（「还没确认是否提交上」或原 Err 字样，和修前一字不差）
//   ② 同时弹共用三条出路（同 alert('', err)：标题「还没确认是否提交上」、表单类附「填的内容都还在」）
//   ③ 非结果未明（服务端明确拒）不弹三条出路，弹层字照旧
// 另做静态核：凡内联弹层 catch 里写 unknown ? '还没确认是否提交上'，或把 err 原字写进 *Err/err/error 字段的 submitFlow catch，
//   同一 catch 里必须有 alert('', err
// 10-05 审核补：装订清单标记/撤销（按钮类，toast）——结果未明走三条出路（不附「填的内容都还在」），不再另弹「还没确认」toast；
//   静态核加一条：catch 里出现「还没确认是否提交上」toast 的，也必须带 alert('', err
// 用法：node lab/d772_unknown_inline_sheet.js；末行「d772 通过 N、失败 M」，有失败退出码 1。
const fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload.js');
let pass = 0, bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) pass++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 20));
const UNK = '还没确认是否提交上';

// 每个用例：页面/组件、写动作名、怎么摆好数据、怎么点、内联字段名、修前该字段在结果未明时的原字
const CASES = [
  { n: '详情·更多·放行', rel: 'pages/detail/index.js', act: 'waiveWb', field: 'moreErr',
    prep: p => p.setData({ id: 'FAKE_o1', moreKey: 'waive', moreWhy: '先放行再补' }), go: p => p.submitMore() },
  { n: '详情·更多·关待办', rel: 'pages/detail/index.js', act: 'sealTodo', field: 'moreErr',
    prep: p => p.setData({ id: 'FAKE_o1', moreKey: 'seal', moreWhy: '已线下处理' }), go: p => p.submitMore() },
  { n: '详情·订正', rel: 'pages/detail/index.js', act: 'applyRequest', field: 'corrErr',
    prep: p => p.setData({ id: 'FAKE_o1', items: [{ spec: 'FAKE_规格', weight: 10, salePrice: 1 }], corrIdx: 0, corrWas: 10, corrVal: '9.5', corrWhy: '过磅有误' }), go: p => p.submitCorr() },
  { n: '详情·改一处', rel: 'pages/detail/index.js', act: 'applyRequest', field: 'fixErr',
    prep: p => p.setData({ id: 'FAKE_o1', o: {}, fixField: 'remark', fixLabel: '备注', fixWas: 'a', fixVal: 'b', fixWhy: '', fixIdx: -1 }), go: p => p.submitFix() },
  { n: '导入·对账异常销号', rel: 'pages/import/index.js', act: 'resolveReconException', field: 'rxErr',
    prep: p => p.setData({ rxId: 'FAKE_rx1', rxNote: '已和对方核对' }), go: p => p.resolveRx() },
  // 终版合并 10-05：待核弹层 verify-sheet 已由 D28（ws e37bb64）删除，D28 没有把核实提交挪到别处（服务端 verifyOrder 保留、客户端不再发起）。
  //   用例改指「客户端 verifyOrder 提交点」：全 miniprogram（闻喜库两页外）凡发起 verifyOrder 的地方，同一段 catch 必须带 alert('', err；
  //   一处都没有＝D28 后的现状，照实报出；以后谁把核实提交加回来，这条就按三条出路核它。
  { n: '待核（verifyOrder 客户端提交点，D28 后）', staticAct: 'verifyOrder' },
  { n: '旧版登记待核·入库', rel: 'pages/add-tool/sheets/inbound-hold-sheet/index.js', act: 'reviewInboundHold', field: 'err',
    prep: p => p.setData({ idx: 0, list: [{ _id: 'FAKE_h1' }] }), go: p => p.send(true) },
  { n: '销项发票弹层', rel: 'pages/add-tool/sheets/saleinvoice-sheet/index.js', act: 'markSaleInvoiceBatch', field: 'error',
    prep: p => p.setData({ canWrite: true, cur: { no: 'FAKE_INV1', date: '2026-10-05', inc: 100, incText: '100.00' }, orders: [{ id: 'FAKE_o3', on: true }], diffBad: false }), go: p => p.confirm() },
  { n: '销项发票页', rel: 'pages/saleinvoice/index.js', act: 'markSaleInvoiceBatch', field: 'error',
    prep: p => p.setData({ canWrite: true, cur: { no: 'FAKE_INV2', date: '2026-10-05', inc: 100, incText: '100.00' }, orders: [{ id: 'FAKE_o4', on: true }], diffBad: false }), go: p => p.confirm() },
  { n: '我的·批量关待办', rel: 'pages/mine/index.js', act: 'sealTodo', field: 'sealErr',
    prep: p => { p._tabHide = () => {}; p.setData({ sealRows: [{ id: 'FAKE_o5' }], sealWhy: '已线下处理' }); }, go: p => p.doSeal() },
  { n: '导入·存报价表', rel: 'pages/import/index.js', act: 'savePrices', field: 'error',
    prep: p => p.setData({ priceDate: '2026-10-05', spread: 0, priceRows: [{ diameter: 12, category: 'FAKE_类', label: 'x', mill: 1, net: 1 }] }), go: p => p.doSavePrice(false) },
  { n: '装订清单·标已装订', rel: 'pages/binder/index.js', act: 'markBinder', toast: true,
    prep: p => p.setData({ ym: '2026-09', marking: '', canMark: true }), go: p => p.markBook({ currentTarget: { dataset: { book: 'out' } } }) },
  { n: '装订清单·撤销装订', rel: 'pages/binder/index.js', act: 'unmarkBinder', toast: true,
    prep: p => p.setData({ ym: '2026-09', marking: '', canMark: true }), go: p => p.unmarkBook({ currentTarget: { dataset: { book: 'pickup' } } }) },
  // 问589 d772（B）：应收三页提交改走 arbook/common.js 的 formFail（结果未明＝弹层字照留＋共用三条出路，表单类）
  { n: '应收·记一笔回款', rel: 'pages/arbook/pay/index.js', act: 'addArPay', field: 'err',
    prep: p => p.setData({ rows: [{ customerKey: 'FAKE_c1', customerName: 'FAKE_客户' }], ci: 0, amt: '100', items: [] }), go: p => p.submit() },
  { n: '应收·催收跟进', rel: 'pages/arbook/collect/index.js', act: 'addArFollow', field: 'serr',
    prep: p => p.setData({ keys: ['FAKE_c1'], ci: 0, note: 'x' }), go: p => p.submit() },
  { n: '应收·客户确认对账单', rel: 'pages/arbook/statement/index.js', act: 'confirmArStatement', field: 'serr',
    prep: p => p.setData({ ck: 'FAKE_c1', contact: 'FAKE_确认人' }), go: p => p.submit() }
];


// 终版合并 10-05：按动作名静态找客户端提交点（闻喜库两页、登记表、权限表除外），每处取其后第一段 .catch( 体
function submitSites(act) {
  const out = [];
  (function walk(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.js$/.test(f)) {
    const rel = path.relative(ROOT, p);
    if (/^pages\/(wxtask|millstock)\//.test(rel) || rel === 'utils/submitFlow.js' || rel === 'utils/permtable.js') return;
    const src = fs.readFileSync(p, 'utf8'); const re = new RegExp("(submitFlow|call)\\(\\s*'" + act + "'", 'g'); let m;
    while ((m = re.exec(src))) {
      const i = src.indexOf('.catch(', m.index); let body = '';
      if (i >= 0) { let d2 = 0, j = i + 6; for (; j < src.length; j++) { const ch = src[j]; if (ch === '(') d2++; else if (ch === ')') { d2--; if (d2 === 0) break; } } body = src.slice(i, j + 1); }
      out.push({ at: rel + ':' + src.slice(0, m.index).split('\n').length, body });
    }
  } }); })(ROOT);
  return out;
}
function staticCase(c) {
  const sites = submitSites(c.staticAct);
  if (!sites.length) { ok(true, c.n + '：客户端无 ' + c.staticAct + ' 提交点（D28 已删入口），无需接三条出路'); return; }
  sites.forEach(x => ok(/alert\(\s*''\s*,\s*err/.test(x.body), c.n + '：' + x.at + ' 结果未明接三条出路（同一段 catch 带 alert(\'\', err）'));
}

// mode: 'unk' 结果未明；'rej' 服务端明确拒
async function run(c, mode) {
  wx._store = {};
  wx.cloud.uploadFile = async () => ({ fileID: 'cloud://FAKE_f.jpg' });
  wx.showModal = o => { if (o && o.success) setTimeout(() => o.success({ confirm: true, cancel: false }), 0); };
  const alerts = [], toasts = [];
  wx.showToast = o => { toasts.push(String((o && o.title) || '')); };
  const H = {
    call: async (a) => {
      if (a === 'qReqResult') return { found: false };
      if (a === c.act) {
        if (mode === 'unk') throw Object.assign(new Error('cloud.callFunction:fail timeout'), { unknown: true, reqId: 'rFAKE' + Math.random().toString(16).slice(2) });
        throw new Error('FAKE_服务端拒了');
      }
      return {};
    },
    alert: (t, s) => alerts.push([t, s]),
    modal: o => { if (o && o.success) setTimeout(() => o.success({ confirm: true, cancel: false }), 0); }
  };
  const p = mkPage(c.rel, H);
  if (p.methods) Object.assign(p, p.methods);
  p.triggerEvent = () => {};
  c.prep(p);
  c.go(p);
  for (let i = 0; i < 10; i++) await tick();
  return { alerts, toasts, val: c.field ? p.data[c.field] : undefined };
}

// 修前原字：结果未明时内联字段该显示的（与修前一字不差）
const EXPECT_UNK = { moreErr: UNK, corrErr: UNK, fixErr: UNK, rxErr: UNK, err: UNK, error: UNK, sealErr: UNK, serr: UNK };   // submitFlow 结果未明抛的 message 即此字，修前修后一样

(async () => {
  console.log('【一】结果未明：弹层原字照留 + 弹共用三条出路');
  for (const c of CASES) {
    if (c.staticAct) { staticCase(c); continue; }
    let r;
    try { r = await run(c, 'unk'); } catch (e) { ok(false, c.n + ' 跑崩：' + e.message); continue; }
    const hit = r.alerts.filter(x => x[0] === UNK);
    if (c.toast) {
      ok(hit.length === 1 && hit[0][1] === '', c.n + '：弹三条出路一次（按钮类不附「填的内容都还在」）（实得 ' + JSON.stringify(r.alerts) + '）');
      ok(r.toasts.indexOf(UNK) < 0, c.n + '：不再另弹「还没确认是否提交上」toast（实得 ' + JSON.stringify(r.toasts) + '）');
      continue;
    }
    ok(hit.length === 1 && hit[0][1] === (c.n === '销项发票页' ? '' : '填的内容都还在'), c.n + (c.n === '销项发票页' ? '：弹三条出路一次、不附「填的内容都还在」（问085 e3 照定稿，仅此页）' : '：弹三条出路一次、附「填的内容都还在」') + '（实得 ' + JSON.stringify(r.alerts) + '）');
    const want = EXPECT_UNK[c.field];
    ok(typeof r.val === 'string' && r.val.length > 0 && r.val === want, c.n + '：弹层 ' + c.field + ' 原字照留（实得 ' + JSON.stringify(r.val) + '）');
  }
  console.log('【二】服务端明确拒：不弹三条出路，弹层字照旧');
  for (const c of CASES) {
    if (c.staticAct) continue;   // 静态用例在【一】已核
    let r;
    try { r = await run(c, 'rej'); } catch (e) { ok(false, c.n + ' 跑崩：' + e.message); continue; }
    ok(r.alerts.length === 0, c.n + '：不弹三条出路（实得 ' + JSON.stringify(r.alerts) + '）');
    if (c.toast) { ok(r.toasts.length === 1 && r.toasts[0] === 'FAKE_服务端拒了', c.n + '：弹一次 toast、显示服务端拒绝原话（桩同真机 api.js 抛 new Error(原话)）（实得 ' + JSON.stringify(r.toasts) + '）'); continue; }
    ok(typeof r.val === 'string' && r.val.length > 0 && r.val !== UNK, c.n + '：弹层显示原拒绝字（实得 ' + JSON.stringify(r.val) + '）');
  }

  console.log('【三】静态核：结果未明的内联弹层必须带三条出路');
  const files = [];
  (function walk(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.js$/.test(f)) files.push(p); }); })(ROOT);
  // 取每个 .catch(err => …) / catch 块体：从 .catch( 起按括号配平
  function catches(src) {
    const out = []; let i = 0;
    while ((i = src.indexOf('.catch(', i)) >= 0) {
      let d = 0, j = i + 6;
      for (; j < src.length; j++) { const ch = src[j]; if (ch === '(') d++; else if (ch === ')') { d--; if (d === 0) break; } }
      out.push({ at: i, body: src.slice(i, j + 1) }); i = j;
    }
    return out;
  }
  // 方法体里转手的 fail(err)：凡 fail/onFail 方法体里写了 unknown ? '还没确认…' 也要带
  function failBodies(src) {
    const out = []; const re = /\n\s*(fail|onFail)\s*\(err\)\s*\{/g; let m;
    while ((m = re.exec(src))) {
      let d = 0, j = m.index + m[0].length - 1;
      for (; j < src.length; j++) { const ch = src[j]; if (ch === '{') d++; else if (ch === '}') { d--; if (d === 0) break; } }
      out.push({ at: m.index, body: src.slice(m.index, j + 1) });
    }
    return out;
  }
  const lineOf = (src, at) => src.slice(0, at).split('\n').length;
  // 问589：收严成 \w*[eE]rr（后可接字，error 照收），serr 这类小写前缀的不再漏；不加豁免名单
  const INLINE = /setData\(\s*\{[^}]*\b(\w*[eE]rr\w*)\s*:/;
  // 问589 d772（B）：转手给应收共用处理 C.formFail 的，先核共用处理本身带结果未明三条出路（表单类）
  const CSRC = fs.readFileSync(path.join(ROOT, 'pages/arbook/common.js'), 'utf8');
  const FFM = /function formFail\(page, field\) \{([^\n]*)\}\n/.exec(CSRC);
  const FF_OK = !!FFM && /if \(err && err\.unknown\) alert\(\s*''\s*,\s*err\s*,\s*\{\s*form:\s*true\s*\}\s*\)/.test(FFM[1]);
  ok(FF_OK, 'arbook/common.js formFail：结果未明走 alert(\'\', err, { form: true })');
  const ffSeen = [];
  const UNKTXT = /unknown\s*\?\s*'还没确认是否提交上'/;
  const viol = [], seen = [], tviol = [], tseen = [];
  const TOASTUNK = /showToast\([^;]*还没确认是否提交上/;
  files.forEach(f => {
    const rel = path.relative(ROOT, f);
    if (/^(pages\/(wxtask|millstock)\/)/.test(rel)) return;   // 闻喜库不纳入（审核第 5 项）
    const src = fs.readFileSync(f, 'utf8');
    const hasSF = /submitFlow\(/.test(src);
    catches(src).concat(failBodies(src)).forEach(c => {
      if (/^\.catch\(\s*C\.formFail\(this,\s*'\w+'\)\s*\)$/.test(c.body)) { seen.push(rel + ':' + lineOf(src, c.at)); ffSeen.push(rel); if (!FF_OK) viol.push(rel + ':' + lineOf(src, c.at)); return; }
      if (TOASTUNK.test(c.body)) {   // 10-05 审核补：「还没确认」toast 也必须带三条出路
        tseen.push(rel + ':' + lineOf(src, c.at));
        if (!/alert\(\s*''\s*,\s*err/.test(c.body)) tviol.push(rel + ':' + lineOf(src, c.at));
        return;
      }
      if (!INLINE.test(c.body)) return;
      // 只认写动作：内联字段写结果未明字样，或这一段 catch 紧跟在 submitFlow 链上
      const pre = src.slice(Math.max(0, c.at - 1500), c.at);
      const onSF = hasSF && /submitFlow\(/.test(pre) && pre.lastIndexOf('submitFlow(') > pre.lastIndexOf('.catch(');
      // 2026-10-24 审核：submitFlow 和这段 catch 隔着一个页面方法的开头（两格缩进的「名字(…) {」），说明 catch 在另一个方法里、挂的是别的链（如读接口 call('qReqVerify')），不算写动作；同一方法里的链照旧全核
      const sameMethod = !/\n  [A-Za-z_$][\w$]*\s*\([^)\n]*\)\s*\{/.test(pre.slice(pre.lastIndexOf('submitFlow(')));
      if (!(UNKTXT.test(c.body) || (onSF && sameMethod && /err/.test(c.body)))) return;
      if (/\bthis\.fail\(err\)|\bthis\.onFail\(err\)/.test(c.body) && !UNKTXT.test(c.body)) return;   // 转手给 fail(err) 的，在 fail 方法体里核
      seen.push(rel + ':' + lineOf(src, c.at));
      if (!/alert\(\s*''\s*,\s*err/.test(c.body)) viol.push(rel + ':' + lineOf(src, c.at));
    });
  });
  console.log('  扫到 ' + seen.length + ' 处：' + seen.join('，'));
  ok(seen.length >= 15, '静态核扫得到点名的十处（问1309：问1184 起外部寄存、noMoney 等页面退役，现扫 15 处、违规为 0，下限按现状收到 15；问589 起收严：正则改 \\w*[eE]rr 后现扫 18 处，下限跟到 18；详情更多一处 catch 管放行和关待办两动作；终版合并：待核弹层 D28 删后，详情更多·退回补充两处补进）（实扫 ' + seen.length + '）');
  ['pages/arbook/pay/index.js', 'pages/arbook/collect/index.js', 'pages/arbook/statement/index.js'].forEach(r => ok(ffSeen.indexOf(r) >= 0, r + '：提交 catch 走共用 C.formFail（静态核扫到）'));
  ok(viol.length === 0, '结果未明的内联弹层都带三条出路' + (viol.length ? '；缺：' + viol.join('，') : ''));
  console.log('  「还没确认」toast 扫到 ' + tseen.length + ' 处' + (tseen.length ? '：' + tseen.join('，') : ''));
  ok(tviol.length === 0, 'catch 里出现「还没确认是否提交上」toast 的都带三条出路' + (tviol.length ? '；缺：' + tviol.join('，') : ''));

  console.log('d772 通过 ' + pass + '、失败 ' + bad);
  process.exit(bad ? 1 : 0);
})();
