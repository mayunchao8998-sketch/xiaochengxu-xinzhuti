// -*- coding: utf-8 -*-
// 问217-4：原因类文字必须有出处（通用版）。模型回答里「因为／由于／原因是／是因为」引出的归因句，原因部分在本轮工具结果（和用户问句）里找不到依据，
// 整句删掉，换成一句「原因没法确定，不乱猜。」（同一回答只换一次）。纯程序，不调模型，不改数字。
// 与 claimcheck 的分工：claimcheck 只管审批／周报类问句；这里不分问句类别，所有模型作答都过。
// 放行的口径性原因（业务规矩本身，不是对某笔数据的猜测）：先款后货、先进先出、未来单不算在库、领导审批后才核减。
'use strict';
const SENT = /[^。！？!?；;\n]+[。！？!?；;]?/g;
const MARK = /(?:是因为|因为|由于|原因是|原因在于|归因于)([^，。；,;！？!?\n]{2,})/;
const POLICY = /先款后货|先进先出|FIFO|未来单|审批.{0,4}(?:后|才)|库房.{0,4}(?:填|数)|没有数据|没数据|查不到|没查到|没有记录|不在.{0,4}名下|权限|没有权限|没填|没有填|还没结算|未结算/;
const NOTE = '原因没法确定，不乱猜。';
// 问953：这句固定话只在用户问了原因／问题时才有意义；没问原因的问句（「本月出了多少货」）里，无据归因句整句撤掉就好，不留一句没头没尾的「原因没法确定」
const ASKWHY = /为什么|为啥|原因|怎么回事|咋回事|怎么会|怎么这么|咋这么|什么问题|有问题|问题吗|怎么搞的|为何/;
// 问666 ②：归因闸只管「对业务数据现象的原因猜测」。模型说明「自己这次没取到数」是因为查询／系统环节（步数到限、未配置、超时…）的，说的是取数过程，不是对业务数的猜测，不算归因句，整句保留
const GAPSAY = /没取到|取不到|没取得|没拿到|没查到|查不到|没读到|读不到|没看到|未取到|没有取到|没数据|无数据|没配置|未配置|没接入|未接入/;
const PROCESS = /查询|步数|系统|配置|工具|接口|超时|限流|预算|缓存|接入|没有开通|未开通/;

const basisOf = outs => (outs || []).filter(o => o && !o.denied).map(o => (o.result ? JSON.stringify(o.result) : '') + (o.args ? JSON.stringify(o.args) : '')).join('\n');
function supported(sentence, basis) {
  const m = MARK.exec(sentence);
  if (!m) return true;
  const clause = m[1];
  if (POLICY.test(clause)) return true;
  if (GAPSAY.test(sentence.slice(0, m.index) + clause) && PROCESS.test(clause)) return true;   // 问666 ②
  const runs = clause.match(/[一-龥]{4,}/g) || [];
  if (!runs.length) return basis.indexOf(clause.trim().slice(0, 4)) >= 0 || clause.trim().length < 4;   // 太短没法对：按有无工具依据里的原词
  return runs.every(r => basis.indexOf(r.slice(0, 4)) >= 0);
}
// 返回 { text, n }：n＝删掉的归因句数
function fix(text, outs, q) {
  const t = String(text || '');
  if (!MARK.test(t)) return { text: t, n: 0 };
  const basis = basisOf(outs) + '\n' + String(q || '');
  let n = 0, noted = false;
  const kept = (t.match(SENT) || []).map(s => {
    if (supported(s, basis)) return s;
    n++;
    if (noted || !ASKWHY.test(String(q || ''))) return '';
    noted = true;
    return NOTE;
  }).join('');
  return { text: n ? kept.replace(/\n{3,}/g, '\n\n').trim() : t, n: n };
}
module.exports = { fix, supported, NOTE, MARK, ASKWHY };
