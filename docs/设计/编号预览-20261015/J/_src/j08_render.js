// J08 出图第一步：用真 wxml/wxss 渲染「现在」帧（lab/mpload + lab/e5b_expand），再往里注入新增的玻璃胶囊，写出 6 份 html（正常 + lite 各 3 帧）。
// 用法：node j08_render.js <输出目录>   只读小程序代码，不改任何文件。
const path = require('path'), fs = require('fs'), Module = require('module');
const ROOT = '/Users/machao/Desktop/小程序-新主体', L = ROOT + '/lab';
process.env.NODE_PATH = [path.join(L, 'node_modules'), path.join(L, 'vendor/node_modules')].join(path.delimiter); Module._initPaths();
const { mkPage } = require(L + '/mpload'); const { pageHtml } = require(L + '/e5b_expand');
const aiText = require(ROOT + '/miniprogram/utils/aiText.js');
const OUT = path.resolve(process.argv[2]); fs.mkdirSync(OUT, { recursive: true });
const HEAD = 'file://' + ROOT + '/miniprogram/images/ai-rig/ai-head.png';

// 新胶囊：形状、玻璃材质照 components/ai-entry（.en / .ic / .ih），一行玻璃、不套卡；.lite 为实色降级
function btn(label, lite, mt, mb) {
  const glass = lite
    ? 'background:#FAF8F4;border:1px solid #D9D5CC;box-shadow:none;'
    : 'background:linear-gradient(180deg,rgba(255,255,255,.78) 0%,rgba(255,255,255,.56) 55%,rgba(255,255,255,.46) 100%);backdrop-filter:blur(30px) saturate(1.5);-webkit-backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 2px 0 rgba(255,255,255,1),inset 0 0 0 2px rgba(255,255,255,.78),0 0 0 1px rgba(120,108,92,.18),0 18px 36px -14px rgba(60,50,40,.22);';
  return '<div class="j8btn" style="display:flex;align-items:center;height:88px;margin-top:' + (mt || 20) + 'px;margin-bottom:' + (mb || 0) + 'px;padding:0 28px 0 14px;box-sizing:border-box;border-radius:44px;' + glass + '">'
    + '<div style="position:relative;overflow:hidden;width:60px;height:60px;border-radius:30px;margin-right:20px;flex-shrink:0;background:rgba(92,106,108,.10)"><img src="' + HEAD + '" style="position:absolute;width:150%;height:200%;left:-26%;top:-12.6%"></div>'
    + '<div style="flex:1;font-size:30px;font-weight:600;color:#2A251C;white-space:nowrap">' + label + '</div>'
    + '<div style="font-size:36px;color:#766F65;margin-left:16px">›</div></div>';
}
const me = r => ({ _id: 'x', name: '示例', role: r, status: 'active' });
const W = (name, html) => fs.writeFileSync(path.join(OUT, name + '.html'), html);

for (const lite of [false, true]) {
  const sfx = lite ? '_lite' : '';
  // ---- 提计划页（业务经理从 salesplan 进来 / 客户页签页，入口卡态）----
  const pp = mkPage('pages/plan/index.js', { me: me('sales'), call: async () => ({}), modal() {}, alert() {} });
  const planData = Object.assign({}, pp.data, { isSalesRole: true, isStaff: true, loading: false, lite, mode: '', error: false,
    plans: [
      { _id: 'p1', schemeCode: 'JH-202610-0412', dot: 'da', canChange: true, w: '43.500', meta: '待确认 · 10-16 提交' },
      { _id: 'p2', schemeCode: 'JH-202610-0398', dot: 'dg', canChange: true, w: '28.000', meta: '已批准 · 提货申请单 TH-202610-0107' }
    ] });
  const ph = pageHtml('pages/plan/index', planData, false);
  W('plan_now' + sfx, ph);
  const marker = '多车</div></div>';
  if (ph.indexOf(marker) < 0) throw new Error('plan: 找不到入口行');
  W('plan_new' + sfx, ph.replace(marker, marker + btn('问 AI 整理成草稿', lite)));

  // ---- 对账页（发票核对出结果、有差异态；物采可写，领导同页只读）----
  const ip = mkPage('pages/invoice/index.js', { me: me('purchase'), call: async () => ({}), modal() {}, alert() {} });
  const ivData = Object.assign({}, ip.data, { canWrite: true, lite, loading: false, error: '', fileName: '示例建龙发票包.zip',
    head: { subject: '示例建龙钢铁有限公司', period: '2026-10-01 ~ 2026-10-15', invCount: 2, pdfCount: 2, totalInc: '120,000.00' },
    checks: { internalOk: true, noMatch: false, lineVsMeta: '0.00', metaVsHandover: '0.00', batchOk: false, invInc: '120,000.00', stInc: '117,500.00', dInc: 2500, dIncText: '2,500.00', diffCount: 2 },
    invoices: [{ no: 'FAKE_FP-0001', date: '2026-10-08', inc: '60,000.00', tax: '6,902.65' }, { no: 'FAKE_FP-0002', date: '2026-10-15', inc: '60,000.00', tax: '6,902.65' }],
    rows: [
      { spec: 'Φ16×12000', sshort: 'Φ16×12000', invQty: '9.000', stQty: '8.800', dQty: 0.2, invInc: '36,000.00', stInc: '35,200.00', dInc: 800, dQtyText: '0.200', dIncText: '800.00', status: 'qtyDiff', bad: true },
      { spec: 'Φ20×12000', sshort: 'Φ20×12000', invQty: '21.000', stQty: '20.500', dQty: 0.5, invInc: '84,000.00', stInc: '82,300.00', dInc: 1700, dQtyText: '0.500', dIncText: '1,700.00', status: 'qtyDiff', bad: true }
    ], showRows: true, noSettleData: false, unsettled: 0, verdict: 'warn', applied: null, applying: false });
  const ih = pageHtml('pages/invoice/index', ivData, false);
  W('inv_now' + sfx, ih);
  const vm = ih.match(/<div class="verdict g3 warn"[^>]*>.*?<\/div>/);
  if (!vm) throw new Error('invoice: 找不到结论条');
  W('inv_new' + sfx, ih.replace(vm[0], vm[0] + btn('问 AI 差在哪', lite, 16, 20)));

  // ---- 问 AI 页：点了以后的样子 ----
  const base = JSON.parse(fs.readFileSync(L + '/render_out/ai_t/_data/p23n_aiask_chat.json', 'utf8')).data;
  const ap = mkPage('pages/aiask/index.js', { me: me('sales'), call: async () => ({}), modal() {}, alert() {} });
  const askBase = Object.assign({}, base, { lite, quicks: [], role: 'sales', rigId: '', actsId: '', leftCalls: 20 });
  // 提计划草稿：用户一句 + AI 草稿表（用页面真 mkForm 生成，规格/吨数 AI 填、单价不猜）
  const dr = { rows: [{ spec: 'Φ16×12000', weight: '28.000', pieces: '56' }, { spec: 'Φ20×12000', weight: '15.500', pieces: '28' }], customerName: '示例客户甲', projectName: '示例项目一期', address: '示例市示例路 1 号', planDate: '2026-10-18' };
  const form = ap.mkForm(dr); form.staff = true; form.salesManager = '示例业务经理';
  const dmsgs = [
    { id: 'u1', who: 'me', text: '帮我把这次提货整理成一份计划草稿', idk: 'x' },
    { id: 'a1', who: 'ai', kind: 'draft', text: '已按你的话整理出一份提货申请草稿。', blocks: aiText.parse('已按你的话整理出一份提货申请草稿。').blocks, lines: [], draft: dr, form, done: true, foot: true, idk: 'x' }
  ];
  W('ask_draft' + sfx, pageHtml('pages/aiask/index', Object.assign({}, askBase, { msgs: dmsgs }), false));
  // 对账：回答用数格列差额，差额格挂可能对应的采购单（出处胶囊）
  const txt = '发票含税比结算多 2,500.00 元，差在 Φ16×12000 和 Φ20×12000 两个规格。';
  const rmsgs = [
    { id: 'u1', who: 'me', text: '这批发票和结算差在哪', idk: 'x' },
    { id: 'a1', who: 'ai', kind: 'answer', text: txt, blocks: aiText.parse(txt).blocks, done: true, foot: true, idk: 'x', used: '发票核对记录、结算单', readAt: '10-16 09:41',
      grid: [
        { k: '发票含税', v: '120,000.00', u: '', src: [] },
        { k: '结算含税', v: '117,500.00', u: '', src: [] },
        { k: '差额', v: '2,500.00', u: '', src: [{ code: 'FAKE_CG-0412', id: 'c1', t: 1, kind: 'order' }, { code: 'FAKE_CG-0419', id: 'c2', t: 1, kind: 'order' }] },
      ], rows: [], tbv: null, tbl: [], files: [], options: [], cands: [], lim: '', long: false, links: [], tsig: '', ttl: '' }
  ];
  // 数格里的数超长（≥9 个字）就整行统一缩字号、不换行，格间留空隙（落地时 aiask 的 .gc .gv 要跟着改，见交回）
  const rh = pageHtml('pages/aiask/index', Object.assign({}, askBase, { msgs: rmsgs }), false)
    .replace(/<div class="gv"/g, '<div class="gv" style="font-size:30px;white-space:nowrap;letter-spacing:-.5px"');
  W('ask_rec' + sfx, rh);
}
console.log('渲染 html 已写入', OUT, fs.readdirSync(OUT).length, '份');
process.exit(0);
