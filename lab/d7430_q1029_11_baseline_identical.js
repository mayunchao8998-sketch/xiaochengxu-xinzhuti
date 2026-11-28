// -*- coding: utf-8 -*-
// d7430 · 问1029-11（问462 配置入库）：没有指针、或指针指向「空覆盖」的 t1 时，送模型的文字与代码基线逐字一致——
//   ①toolsFor 描述、②toolsel.create 的展开名单和目录文字、③agentSystem 守则全文，各岗位×30 句问法（含错字、追问、点名工具）全比；
//   ④没有指针时 resolve 不读库、直接基线；⑤离线导出的 t1（tools/toolcfg_export.js 全量描述＋目录）编译后与基线也逐字一致。
// 反证 D7430_MUT：drift＝compile 偷偷改一条目录，必须变红；exp＝导出时少一个工具，必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7430_MUT || '';
const c = L.counter();
const { load } = require('./load');
load('cloudfunctions/ai/index.js');
const A = require(path.join(L.AI, 'assistant.js')), TS = require(path.join(L.AI, 'toolsel.js'));
let TC = require(path.join(L.AI, 'toolcfg.js'));
if (MUT === 'drift') TC = require(L.mutCopy(L.AI, 'toolcfg.js', "const catalog = Object.assign({}, TS.CATALOG, L.catalog || {});", "const catalog = Object.assign({}, TS.CATALOG, { getStock: '偷改', getArrivals: '偷改', getSales: '偷改', getOutbound: '偷改', getCustomer: '偷改', getPrices: '偷改' }, L.catalog || {});", 'd7430'));
const QS = ['螺纹钢库存还有多少', '昨天发了几车', '销良怎么样', '指道价是多少', '毛力多少', '这个月出货情况', '某某客户欠款多少', '帮我提个计划', '价格走势', '期货今天怎么样', '到货了多少', '厂库还剩几吨', '业务经里的销量', '采够价', '12×12的出货情况', '你好', '导出库存表', '待办有哪些', '额度还剩多少', '运费', '保奔价', '那呢', '只看螺纹', '为啥这么低', '哪些客户成交价低于指导价', '审批通过率', '价格模拟', 'getStock', '近一周涨跌', '均家'];
const HIST = [{ role: 'user', content: '螺纹钢库存还有多少' }, { role: 'assistant', content: '有 100 吨' }];
const ser = v => JSON.stringify([v.map(t => [t.name, t.description, t.parameters]), v.index || '']);
const cmp = (cfg, tag) => {
  let diff = 0, n = 0;
  L.ROLES.forEach(role => {
    const me = { role };
    const base = A.toolsFor(role, me), ov = A.toolsFor(role, me, cfg);
    n++; if (JSON.stringify(base) !== JSON.stringify(ov)) diff++;
    QS.forEach(q => [[], HIST].forEach(h => {
      const a = TS.create(role, base, q, h, { stock: '' }), b = TS.create(role, ov, q, h, { stock: '' }, cfg);
      n++; if (ser(a.view()) !== ser(b.view()) || JSON.stringify([...a.vis]) !== JSON.stringify([...b.vis]) || JSON.stringify(a.plan) !== JSON.stringify(b.plan)) diff++;
    }));
    n++; if (A.agentSystem(me) !== A.agentSystem(me, { tc: cfg })) diff++;
    n++; if (A.agentSystem(me, { slim: true, dataOnly: true, helpFree: true }) !== A.agentSystem(me, { slim: true, dataOnly: true, helpFree: true, tc: cfg })) diff++;
  });
  c.ok(diff === 0, tag + '：6 岗位 × 30 句问法 × 有无历史，工具说明／展开名单／目录／守则全文与基线逐字一致（比对 ' + n + ' 组，不一致 ' + diff + '）');
};
(async () => {
  cmp(TC.compile({}), '①②③ 空覆盖（t1 空层）');
  const r0 = await TC.resolve(undefined, { _id: 'u1' }, async () => { c.ok(false, '没有指针却读了库'); return null; });
  c.ok(r0.ver === '' && r0.c === null && r0.fallback === false, '④没有指针：直接基线，不读库（ver=' + r0.ver + '）');
  const r1 = await TC.resolve({ active: '', next: '', prev: '' }, { _id: 'u1' }, async () => { c.ok(false, 'active 为空却读了库'); return null; });
  c.ok(r1.ver === '' && r1.c === null, '④b active 为空串：同样直接基线');
  // ⑤ 导出的 t1
  const outFile = path.join(L.ROOT, 'lab', '__d7430_t1.json');
  const exp = cp.spawnSync(process.execPath, [path.join(L.ROOT, 'tools/toolcfg_export.js')], { encoding: 'utf8', timeout: 120000 });
  c.ok(exp.status === 0, '⑤导出脚本正常退出（' + exp.status + '）');
  let doc = null; try { doc = JSON.parse(exp.stdout); } catch (e) {}
  c.ok(!!doc && doc.ver === 't1' && Object.keys(doc.layers.tools).length === Object.keys(A.TOOLS).length, '⑤导出 t1：每个工具都在（' + (doc ? Object.keys(doc.layers.tools).length : 0) + ' 个）');
  if (MUT === 'exp') { delete doc.layers.tools[Object.keys(doc.layers.tools)[0]]; }
  const env = L.env();
  const v = TC.validate(doc, env, null);
  c.ok(v.ok, '⑤t1 通过服务端校验' + (v.ok ? '' : '：' + v.errs.slice(0, 3).join('；')));
  if (v.ok) cmp(TC.compile(v.doc.layers, v.doc.sha), '⑤t1 全量导出编译后');
  c.ok(!!doc && Object.keys(doc.layers.tools).length === Object.keys(A.TOOLS).length, '⑤b 导出的工具个数与代码一致');
  if (!MUT) L.needRed(c, __filename, 'D7430_MUT', ['drift', 'exp']);
  c.end();
})().catch(e => { console.log('失败 异常：' + (e && e.stack || e)); process.exit(1); });
