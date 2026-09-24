// d233b · F11 三态话术补漏（设计复核 202 的 5 类；审核 09-24 派；设计草稿，给代码抄进 lab/）
//   ① 结果未明不写「失败」：list 标记开票、climit 加额度 / 改额度、customer 绑定公司、prices 批量存价
//   ② 原话别丢：verify-sheet（取 err.message）、saleinvoice / saleinvoice-sheet 的 fail()（服务端给的业务原话照显示）
//   ③ api.alert：表单类「还没确认」带「填的内容都还在」，按钮类不带（真 api.js 实跑）
//   ④ 成功带单号 + 下一岗位：改计划、提货开单、库管确认、结算回填、改单申请、撤回申请
//   ⑤ 两句说明句删掉：提计划完成卡「批了自动生效…能看到进度」、账号资料成功弹窗「等领导批准后姓名才会改…」
// 读法：①②④⑤ 读代码（按动作名找调用点、切出它的 then / catch 块）；③ 加载真 utils/api.js、桩掉 wx.showModal 实跑。先红后绿。
// TODO（代码定名后改）：api.alert 表单标记的传法（这里假定第三个参数 { form: true }）
const path = require('path'), fs = require('fs');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const read = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 从调用点往下切：then 块（到 .catch 为止）和 catch 块（.catch 之后 12 行）
function blocks(file, action, nth) {
  const L = read(file).split('\n');
  const idx = L.map((l, i) => (new RegExp("submitFlow\\('" + action + "'").test(l) ? i : -1)).filter(i => i >= 0);
  const i = idx[nth || 0];
  if (i === undefined) return { found: false, then: '', catch: '' };
  const tail = L.slice(i, i + 60).join('\n');
  const c = tail.indexOf('.catch(');
  return { found: true, then: c >= 0 ? tail.slice(0, c) : tail, catch: c >= 0 ? tail.slice(c, c + 900) : '' };
}
const unknownOk = cat => /alert\(|failed\(|\bfail\(|\.unknown/.test(cat);   // 走 api.alert（或自己先判 unknown）

(function () {
  console.log('\n【d233b】F11 三态话术补漏');

  console.log('\n① 结果未明不写「失败」');
  [['pages/list/index.js', 'markSaleInvoice', 0, 'list 标记开票'], ['pages/climit/index.js', 'addFundBatch', 0, 'climit 加额度记录'], ['pages/climit/index.js', 'setFundLimit', 0, 'climit 改额度'],
   ['pages/customer/logic.js', 'setCompany', 0, 'customer 绑定公司']].forEach(([f, a, n, name]) => {
    const b = blocks(f, a, n);
    const selfModal = /modal\(\{\s*title:\s*'[^']*(失败|没保存成功|没.成功)'/.test(b.catch) && !/\.unknown/.test(b.catch);
    ok(b.found && unknownOk(b.catch) && !selfModal, name + '：catch 走 api.alert（或先判 unknown），不自弹「…失败」' + (b.found ? '' : '（没找到调用点）'));
  });
  {
    const src = read('pages/prices/index.js');
    const m = src.match(/let okN = 0, failN = 0[\s\S]{0,1600}?run\(0\)/);
    const seg = m ? m[0] : '';
    ok(!!seg && /unknown/.test(seg) && /(没确认|还没确认)/.test(src), 'prices 批量存价：结果未明单独计数、写「还没确认 N 天」，不算进「失败 N 天」');
  }

  console.log('\n② 原话别丢');
  {
    const b = blocks('components/verify-sheet/index.js', 'verifyOrder', 0);
    ok(b.found && /message/.test(b.catch), 'verify-sheet：错误取 err.message（submitFlow 抛的错只有 message），服务端原话照显示，不一律「没核上，再试一次」');
    const s1 = read('pages/saleinvoice/index.js'), s2 = read('components/saleinvoice-sheet/index.js');
    const failFn = t => ((t.match(/\n\s*fail\(err\)\s*\{[\s\S]*?\n\s*\},?\n/) || [''])[0]);
    const good = t => { const f = failFn(t); return !!f && /message/.test(f) && /unknown|还没确认/.test(f) && /isBiz|[一-龥]\]\/\.test|业务/.test(f); };
    ok(good(s1), 'saleinvoice fail()：服务端业务原话照显示；结果未明说「还没确认是否提交上」；只有部署类错才说「服务暂不可用」');
    ok(good(s2), 'saleinvoice-sheet fail()：同上');
  }

  console.log('\n③ api.alert：表单类带「填的内容都还在」，按钮类不带（真 api.js）');
  {
    const shown = [];
    // 2026-09-24 返修 13：结果未明改成两条出路（动作面板，alertText 当标题行）——桩把它折回 { title, content } 核同一句
    global.wx = Object.assign(global.wx || {}, { showModal: o => shown.push(o), showActionSheet: o => { const t = String(o.alertText || '').split('，'); shown.push({ title: t[0], content: t.slice(1).join('，'), itemList: o.itemList }); }, reLaunch() {}, getAccountInfoSync: () => ({ miniProgram: {} }) });
    global.getApp = global.getApp || (() => ({ globalData: {} })); global.getCurrentPages = () => [];
    try { delete require.cache[require.resolve('../miniprogram/utils/api.js')]; } catch (e) {}
    const AP = require('../miniprogram/utils/api.js');
    const U = Object.assign(new Error('还没确认是否提交上'), { unknown: true });
    AP.alert('提交失败', U, { form: true });   // TODO 表单标记的传法
    const a = shown.pop() || {};
    AP.alert('确认失败', U);
    const b = shown.pop() || {};
    AP.alert('确认失败', new Error('可用不足'));
    const c = shown.pop() || {};
    ok(a.title === '还没确认是否提交上' && a.content === '填的内容都还在', '表单类：标题「还没确认是否提交上」，内容「填的内容都还在」（现在：' + a.title + ' / ' + (a.content || '空') + '）');
    ok(b.title === '还没确认是否提交上' && !b.content, '按钮类：同一个标题，内容空');
    ok(c.title === '确认失败' && c.content === '可用不足', '明确没成：各页标题 + 服务端原话（不回归）');
    const addSrc = read('pages/add/index.js'), csSrc = read('pages/custstock/index.js');
    ok(!/modal\(\{\s*title:\s*'还没确认是否提交上'/.test(addSrc) && !/alert\('还没确认是否提交上',\s*'填的内容都还在'\)/.test(csSrc),
      'add、custstock 不再各写一份，走 api.alert 表单类（一处定全站）');
  }

  console.log('\n④ 成功带单号 + 下一岗位');
  const CODE = /code|schemeCode|\.no\b|origLine|单号/;
  const NEXT = /等\s*'?\s*\+|'等 |等领导|等库管|等业务经理|等闻喜库|等客户|nextRoleName|stview|st\.wait|等 ' \+/;
  [['pages/plan/index.js', 'updateMyPlan', 0, '改计划'], ['utils/planActs.js', 'issuePickup', 0, '提货开单'], ['pages/planexport/index.js', 'keeperConfirmBill', 0, '库管确认'],
   ['pages/detail/index.js', 'settleSale', 0, '结算回填'], ['pages/request/index.js', 'applyRequest', 0, '改单申请'], ['utils/planActs.js', 'applyPlanWithdraw', 0, '撤回申请']].forEach(([f, a, n, name]) => {
    const b = blocks(f, a, n);
    const t = b.then;
    ok(b.found && CODE.test(t) && NEXT.test(t), name + '：成功提示带单号和「等 下一岗位」' + (b.found ? '（现在：' + ((t.match(/(okSign|finish|play|showToast)\([^)]{0,60}/) || [''])[0]) + '）' : '（没找到调用点）'));
  });

  { // 2026-09-24 代码补：④ 实跑 utils/stview.doneLine（state12 推下一态）
    const SV = require('../miniprogram/utils/stview.js');
    const a = SV.doneLine('已确认', 'SJTH-1', 'order', { mode: 'out', exported: true, wbConfirmed: true }), b = SV.doneLine('已回填', 'SJTH-1', 'order', { mode: 'out', saleSettleStatus: 'settled' });
    const c = SV.doneLine('已出提货申请单', 'JH-1', 'plan', { status: 'approved', exported: false }), d = SV.doneLine('已申请撤回', 'JH-1', 'request', { status: 'pending' });
    ok(a === '已确认 · SJTH-1 · 等 业务经理' && b === '已回填 · SJTH-1 · 已完成' && c === '已出提货申请单 · JH-1 · 等 库管' && d === '已申请撤回 · JH-1 · 等 领导', '④ 实跑：' + [a, b, c, d].join(' ｜ '));
  }
  console.log('\n⑤ 两句说明句删掉（1.16）');
  ok(!/批了自动生效|里能看到进度/.test(read('pages/plan/index.js')), '提计划完成卡：不再有「批了自动生效，在「我的计划」里能看到进度」');
  ok(!/等领导批准后姓名才会改|批之前单据上仍显示原来的名字/.test(read('pages/register/index.js')), '账号资料成功弹窗：不再有「等领导批准后姓名才会改……」');

  console.log(bad ? '\n❌ d233b 有 ' + bad + ' 处不对' : '\n✅ d233b 全部通过');
  process.exit(bad ? 1 : 0);
})();
