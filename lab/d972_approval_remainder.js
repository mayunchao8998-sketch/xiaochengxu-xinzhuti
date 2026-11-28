// A-G1 截图余项：毛利数格、最近驳回淡染圆点；同时防止改坏已定的详情内「不同意」。
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
globalThis.wx = { showToast() {}, showModal() { throw new Error('detail action must use the glass confirm host'); } };
for (const f of ['miniprogram/components/pg-approve/index.wxml', 'miniprogram/components/pg-approve/index.wxml']) {
  const s = read(f).replace(/<!--[^]*?-->/g, '');
  // 2026-10-25 问113-L03：毛利改数格（标签在上、数字在下）：gk／gk-l／gk-n 取代 c1g-row／c1g-label／c1g-num，仍要求独立标签＋独立数值格
  ck(/class="gk"/.test(s) && /class="gk-l">毛利（元）/.test(s) && /class="gk-n">\{\{p\.pl\.grossText\}\}/.test(s), f + ' 毛利以独立标签＋数值格呈现');
  ck(!/毛利\s*[:：]/.test(s), f + ' 毛利行不使用冒号');
}
const aw = read('miniprogram/pages/approve/index.wxml').replace(/<!--[^]*?-->/g, '');
const ax = read('miniprogram/pages/approve/index.wxss');
ck(/rlast-dot/.test(aw) && /rlast-text/.test(aw), '上次驳回原因含独立圆点和文字容器');
ck(/\.rlast\s*\{[^}]*background/.test(ax) && /\.rlast-dot\s*\{/.test(ax), '上次驳回整行淡染且有圆点样式');
const detail = read('miniprogram/pages/detail/index.js');
ck(/if \(act === 'approve'.*?_planDo\('approve'\)[\s\S]*?else if \(act === 'reject'.*?_planDo\('reject'\)/.test(detail), '批准／驳回深链仍落详情并只触发对应确认流程');
const ww = read('miniprogram/pages/detail/index.wxml').replace(/<!--[^]*?-->/g, '');
const dj = read('miniprogram/pages/detail/index.js');
ck(/key: 'denyWd', label: '不同意'/.test(dj) && /case 'denyWd': return PA\.denyWithdraw/.test(dj), '撤回申请「不同意」仍在详情操作区');
ck(/actconfirm-mask/.test(ww) && /actconfirm-sheet/.test(ww) && /actConfirmOpen/.test(dj), '详情批准／驳回确认使用独立玻璃半屏');
const pa = require('../miniprogram/utils/planActs.js');
let captured = null;
const host = { isBusy: () => false, confirm: (opt, done) => { captured = { opt, done }; }, busy() {}, reload() {}, ok() {} };
pa.approve({ _id: 'FAKE', schemeCode: 'P', w: 1, rev: 1 }, host);
ck(captured && captured.opt.title === '批准 P　1.000 吨？' && captured.opt.confirmText === '批准' && typeof captured.done === 'function' && !('success' in captured.opt), '详情批准半屏沿用原确认文案且回调不进渲染数据');
captured = null;
pa.reject({ _id: 'FAKE', schemeCode: 'P', w: 1, rev: 1 }, host);
ck(captured && captured.opt.title === '驳回原因' && captured.opt.placeholderText === '驳回原因' && captured.opt.confirmText === '驳回', '详情驳回半屏沿用原必填文案');
const { mkPage } = require('./mpload');
const detailPage = mkPage('pages/detail/index.js', {});
let submitted = null;
detailPage.openActConfirm({ editable: true, title: '驳回原因' }, r => { submitted = r; });
detailPage.onActConfirmInput({ detail: { value: '原因文本' } });
detailPage.submitActConfirm();
ck(submitted && submitted.confirm === true && submitted.content === '原因文本' && detailPage.data.actConfirmOpen === false, '详情半屏确认把原输入和确认状态交回共享动作');
submitted = null;
detailPage.openActConfirm({ title: '批准？' }, r => { submitted = r; });
detailPage.closeActConfirm();
ck(submitted === null && detailPage.data.actConfirmOpen === false, '取消确认只关闭、不触发审批提交');
if (bad) process.exit(1);
