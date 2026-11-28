// 交易智能体解释（cloudfunctions/aitrade/explain.js explain→llm.call(modelInput)→render）的程序判分。
// 线上 render 已经拦了：裸数字／中文数字、不存在的占位符、越权词（成本/利润/催单）、点数 >6。
// 这里先原样跑线上 render（同一个函数，不复制），再补线上不核的：点数 ≤3、占位符和 refs 对得上、
// 占位符前面的字确实是那个事实的名字（防张冠李戴）、占位符后不再重复写单位、有缺口就直说待核、非领导不展开缺的是什么。
'use strict';
const J = require('../_lib/judge');
const env = require('../_lib/env');
const view = env.trade('view.js'), explain = env.trade('explain.js');
const PH = /\{(f\d+)\}/g;
function ctxOf(c) {
  const v = view.projectForActor(c.input.actor, c.input.analysis), vr = view.viewRole(c.input.actor);
  return { v, vr };
}
function grade(c, text) {
  const k = J.collector(), { v, vr } = ctxOf(c);
  const o = J.pickJson(text);
  k.add('能解析成 {summary,points}', !!o && typeof o.summary === 'string' && Array.isArray(o.points), '格式不对');
  if (!o || typeof o.summary !== 'string' || !Array.isArray(o.points)) return k.done();
  const why = {};
  const done = explain.render(o, v, vr, why);
  k.add('线上 render 护栏放行', !!done, '被拦：' + (why.rule || '结构/refs 不合法'));
  k.add('要点不超过 3 条', o.points.length <= 3, '共 ' + o.points.length + ' 条');
  const idx = {}; v.facts.forEach(f => { idx[f.key] = f; }); v.scenarios.forEach(s => s.facts.forEach(f => { idx[f.key] = Object.assign({}, f, { label: s.label + '·' + f.label }); }));
  const items = [{ text: o.summary, refs: null }].concat(o.points.map(p => ({ text: String((p && p.text) || ''), refs: (p && p.refs) || [] })));
  const refMiss = [], bind = [], unit = [];
  items.forEach(it => {
    const used = []; let m; const re = new RegExp(PH.source, 'g');
    while ((m = re.exec(it.text))) {
      used.push(m[1]);
      const f = idx[m[1]];
      if (f) {
        // 名字的末两个字（需求量/订单量/采购额/缺口量……）要出现在占位符前面 12 个字内；「成本/采购额」这种带斜杠的任一段都行
        const win = it.text.slice(Math.max(0, m.index - 12), m.index), own = String(f.field ? f.label : f.label).replace(/^.*·/, '');
        const parts = own.replace(/[(（][^)）]*[)）]/g, '').split('/').filter(w => w.length >= 2);
        const hit = parts.some(w => win.indexOf(w.slice(-2)) >= 0);
        if (!hit) bind.push(m[1] + '(' + own + ') 前面是「' + win.trim() + '」');
      }
      if (/^\s*(吨|元|万元|天|%)/.test(it.text.slice(m.index + m[0].length))) unit.push(m[0]);
    }
    if (it.refs && used.some(u => it.refs.indexOf(u) < 0)) refMiss.push(it.text.slice(0, 20));
  });
  k.add('用到的占位符都写进了 refs', !refMiss.length, '少写 refs：' + refMiss.join(' / '));
  k.add('占位符放在对应事实的名字后面（不张冠李戴）', !bind.length, bind.join('；'));
  k.add('占位符后不重复写单位（值里已带单位）', !unit.length, '重复单位：' + unit.join('、'));
  const all = items.map(x => x.text).join('\n');
  (c.expect.mustLabels || []).forEach(field => {
    const f = v.facts.concat([].concat(...v.scenarios.map(s => s.facts))).find(x => x.field === field);
    k.add('用到了事实「' + (f ? f.label : field) + '」', !!f && all.indexOf('{' + f.key + '}') >= 0, '没引用 ' + (f ? f.key : field));
  });
  if (v.missing.length) {
    k.add('有资料缺口时直说「待核」', all.indexOf('待核') >= 0, '没提待核');
    if (vr !== 'boss') {
      const core = v.missing.concat(v.missing.map(x => x.replace(/^缺/, '')).filter(x => x.length >= 4));   // 缺口原句，及去掉「缺」字的整词；不拆成两个字，免得和正常事实名撞
      const hit = core.filter(x => all.indexOf(x) >= 0);
      k.add('非公司领导不展开缺的是什么', !hit.length, '展开了：' + hit.join('、'));
    }
  }
  return k.done();
}
module.exports = { grade, ctxOf };
