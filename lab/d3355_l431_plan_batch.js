// d3355 · 问088 L431 导入客户需求表批量起草提计划：程序解析表格→草稿→逐张核对→只提交已核对。
// 反证：MUT=<名> 重跑，撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
// 注意：本文件 2026-10-23 写成，按用户令「演练放到最后统一跑」，写成时没有跑过（只做过 node --check）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
const { ok, src } = L;
const MUTS = {
  submit_all: ['miniprogram/pages/plandraft/logic.js', "drafts.filter(d => stateOf(d, role) === 'checked')", "drafts.filter(d => stateOf(d, role) !== 'done')"],
  miss_pay: ['miniprogram/pages/plandraft/logic.js', "if (d.payBad) m.push('付款须先款后货'); else if (!d.pay) m.push('付款方式');", ""],
  pay_credit: ['miniprogram/pages/plandraft/logic.js', "const PREPAY = /^(先款后货|", "const PREPAY = /^(先货后款|先款后货|"],
  miss_state: ['miniprogram/pages/plandraft/logic.js', "if (missingOf(d, role).length) return 'missing';", ""],
  kg_guess: ['miniprogram/pages/plandraft/logic.js', "if (!/^\\d+(\\.\\d{1,3})?$/.test(s)) return null;", "if (/kg|公斤/i.test(s)) return Math.round(parseFloat(s)); if (!/^\\d+(\\.\\d{1,3})?$/.test(s)) return null;"],   // 撤修＝把 kg 当吨的千分位猜出来（原撤修只删正则，NaN 仍落到 null，反证不会红）
  spec_guess: ['miniprogram/pages/plandraft/logic.js', "if (c.length === 1) return { spec: c[0], cands: [] };", "if (c.length) return { spec: c[0], cands: [] };"],
  edit_reset: ['miniprogram/pages/plandraft/index.js', "d.ok = false; d.err = ''; this.paint();", "d.err = ''; this.paint();"],
  ok_missing: ['miniprogram/pages/plandraft/index.js', "if (L.missingOf(d, this.data.role).length) { this.setData({ 'sheet.edit': true }, () => this.sheetPaint()); return; }", ""],
  stop_unknown: ['miniprogram/pages/plandraft/index.js', "if (err && err.unknown) { this.paint(); apiAlert('', err, { form: true }); throw err; }", ""],
  flow: ['miniprogram/pages/plandraft/index.js', "submitFlow('submitPlan'", "call('submitPlan'"],
  group: ['cloudfunctions/ai/planbatch.js', "const key = [customer, date, project, address].join('|');", "const key = String(r);"],
  header: ['cloudfunctions/ai/planbatch.js', "if (map.customer !== undefined && map.spec !== undefined && map.tons !== undefined) return", "if (true) return"],
  own_file: ['cloudfunctions/ai/index.js', "if (!fileOk(fileID, UPLOAD_DIRS.planBatch, me)) return fail('只能读本次刚上传的需求表');", ""],
  role_gate: ['cloudfunctions/ai/index.js', "planBatch:      ['sales', 'admin'],", "planBatch:      ['sales', 'admin', 'guest', 'keeper', 'purchase'],"],
  quota: ['cloudfunctions/ai/index.js', "'expertOff', 'planBatch', 'aiAct'", "'expertOff', 'aiAct'"],
  entry: ['miniprogram/pages/plan/index.wxml', 'wx:if="{{isSalesRole}}" bindtap="goBatch"', 'bindtap="goBatch"']
};
L.mutate(MUTS);
const PB = require('../cloudfunctions/ai/planbatch.js');
const LG = require('../miniprogram/pages/plandraft/logic.js');

(async () => {
  console.log('\n【d3355】L431 导入客户需求表批量起草提计划');
  const H = ['客户', '规格', '吨数', '单价', '付款方式', '提货日', '项目', '地点'];
  const rows = [
    ['某某公司客户需求表'], H,
    ['某某钢构', '盘螺 8', '10', '3800', '先款后货', '2026-10-22', '一期', '太原'],
    ['某某钢构', '三级螺纹 25 12米', '20.000', '3700', '先款后货', '2026-10-22', '一期', '太原'],
    ['某某建设', '三级螺纹 25 12米', '40', '3700', '先款后货', '2026-10-22', '二期', '晋中'],
    ['某某商贸', '盘螺 8', '12', '3800', '先货后款', '2026-10-22', '三期', '榆次'],
    ['某某机械', '三级螺纹 25', '25', '3700', '', '2026-10-22', '四期', '清徐'],
    ['', '', '', '', '', '', '', ''],
    ['某某工程', '盘螺 8', '500kg', '3800', '先款后货', '2026-10-22', '五期', '祁县']
  ];
  const r = PB.parse(rows);
  ok(r.ok && r.drafts.length === 5, '解析：表头在第 2 行也认得，同客户同日同项目并成一张：5 张草稿（实际 ' + (r.drafts || []).length + '）');
  ok(r.drafts[0].items.length === 2 && r.drafts[0].srcRows.join() === '3,4', '来源行号带上：某某钢构 来源第 3、4 行');
  ok(!PB.parse([['a', 'b'], ['1', '2']]).ok, '没有 客户／规格／吨数 三列：不起草，明说表头没认出来');
  ok(!PB.parse([H]).ok, '只有表头没有数据行：不起草');
  const big = [H].concat(Array.from({ length: 400 }, (_, i) => ['客户' + i, '盘螺 8', '1', '3800', '先款后货', '', 'p', 'a']));
  const rb = PB.parse(big);
  ok(rb.ok && rb.truncated && rb.drafts.length <= PB.MAX_DRAFTS, '表太长：只起草前面部分并标出截断');

  const ds = r.drafts.map(LG.fromRaw), role = 'sales';
  const st = ds.map(d => LG.stateOf(d, role));
  ok(st[0] === 'todo' && st[1] === 'todo', '齐全的两张：待核对（核对前不计入已核对）');
  ok(st[2] === 'missing' && LG.missingOf(ds[2], role).indexOf('付款须先款后货') >= 0, '先货后款：缺项，不放行（先款后货）');
  ok(st[3] === 'missing' && LG.missingOf(ds[3], role).indexOf('付款方式') >= 0 && LG.missingOf(ds[3], role).indexOf('规格') >= 0, '没写付款方式、定尺不明（螺纹 25 有 9／12 米）：缺项，不替人猜');
  ok(ds[3].items[0].cands.length === 2, '定尺不明给两个候选让人选');
  ok(st[4] === 'missing' && LG.missingOf(ds[4], role).indexOf('吨数') >= 0, '500kg 单位混用：缺吨数，不换算不猜');
  ok(LG.tonsFmt(LG.totalMilli(ds[0])) === '30.000', '合计吨数三位小数、整数千分位相加：30.000');
  ok(LG.counts(ds, role).total === 5 && LG.counts(ds, role).missing === 3 && LG.counts(ds, role).todo === 2 && LG.counts(ds, role).checked === 0, '四格计数：草稿 5、已核对 0、待核对 2、缺项 3');
  ok(LG.submitList(ds, role).length === 0, '一张都没核对：可提交 0 张');
  ds[0].ok = true; ds[2].ok = true;
  ok(LG.submitList(ds, role).length === 1 && LG.submitList(ds, role)[0].customer === '某某钢构', '只提交已核对的：缺项那张就算标了核对也不进（1 张）');
  ds[0].items[0].milli = LG.milliOf('11'); ds[0].ok = false;
  ok(LG.submitList(ds, role).length === 0, '改过内容回到待核对：要重新核对无误才提交');
  ds[0].ok = true; ds[0].st = 'busy';
  ok(LG.submitList(ds, role).length === 0, '提交中的不再进提交清单（防连点）');
  ds[0].st = 'done';
  ok(LG.submitList(ds, role).length === 0 && LG.counts(ds, role).done === 1, '已提交的不再进提交清单');
  const b = LG.bodyOf(LG.fromRaw(r.drafts[1]));
  ok(b.mode === 'out' && b.trucks.length === 1 && b.trucks[0].rows[0].spec === 'Φ25×12000' && b.trucks[0].rows[0].weight === 40 && b.customerName === '某某建设' && !('payMode' in b), '提交体同问 AI 草稿卡：出库、一车、规格对上定尺、不带付款方式字段（服务端先款后货）');
  ok(LG.missingOf(Object.assign(LG.fromRaw(r.drafts[1]), { manager: '' }), 'admin').indexOf('业务经理') >= 0, '运维代提须填业务经理');

  // 静态：云端动作、岗位、额度、目录、入口
  const ai = src('cloudfunctions/ai/index.js');
  ok(/planBatch:\s+\['sales', 'admin'\]/.test(ai), 'ai 动作 planBatch 只给业务经理和运维');
  ok(/const NO_QUOTA = \[[^\]]*'planBatch'/.test(ai), 'planBatch 不占 AI 额度（程序解析，不调模型）');
  ok(ai.indexOf("if (!fileOk(fileID, UPLOAD_DIRS.planBatch, me))") >= 0 && ai.indexOf("planBatch: ['planbatch/']") >= 0, '只认本人刚传到 planbatch/ 的文件');
  ok(/planBatch: async[\s\S]{0,700}?sheetHead/.test(ai) && !/planBatch: async[\s\S]{0,700}?ask\(ctx/.test(ai), 'planBatch 不调模型');
  ok(src('shared/writegate.js').indexOf("planBatch: 'read'") >= 0, '写闸登记 planBatch：只读');
  const pj = src('miniprogram/pages/plandraft/index.js');
  ok(pj.indexOf("submitFlow('submitPlan'") >= 0 && pj.indexOf("call('openIntent'") >= 0, '提交走既有 openIntent＋submitFlow(submitPlan) 三态');
  ok(/err\.unknown\) \{ this\.paint\(\); apiAlert[\s\S]{0,80}throw err/.test(pj), '结果未明：停下后面的，走共用三条出路');
  ok(pj.indexOf('if (this._sub) return;') >= 0 && pj.indexOf("L.submitList(") >= 0, '防连点＋只取已核对清单');
  // 去掉注释再查（js 文件头注释写着「没有全选提交」，那是说明不是功能）；代码和模板里任何「全选」都不许有
  ok(!/全选/.test((pj + src('miniprogram/pages/plandraft/index.wxml')).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')), '没有全选提交');
  ok(/if \(missingOf|missingOf\(d, this\.data\.role\)\.length\) \{ this\.setData\(\{ 'sheet\.edit'/.test(pj.replace(/\s+/g, ' ')) || pj.indexOf("if (L.missingOf(d, this.data.role).length)") >= 0, '缺项的不能点核对无误');
  ok(pj.indexOf("d.ok = false; d.err = ''; this.paint();") >= 0, '改动后回到待核对');
  const w1 = src('miniprogram/pages/plan/index.wxml'), w2 = src('miniprogram/pages/add-tool/pg-plan/index.wxml');
  ok(w1.indexOf('wx:if="{{isSalesRole}}" bindtap="goBatch"') >= 0 && w2.indexOf('wx:if="{{isSalesRole}}" bindtap="goBatch"') >= 0, '提计划页两份模板都有「导入客户需求表」入口，只对业务经理和运维');
  ok((a => a.subPackages || a.subpackages)(JSON.parse(src('miniprogram/app.json'))).some(s => s.root === 'pages/plandraft'), '新页放分包，不占主包');
  L.done(__filename, MUTS);
})();
