// -*- coding: utf-8 -*-
// d3403 · 问088 L049：system 只放同岗位固定内容（缓存按前缀命中）；日期、身份、岗位数据、示范、问句都在其后。
// 问043 已把 llm.chatTools 的示范／技能／身份／日期挪到问句后面；这里补守卫：system 里不许混进易变内容。
const L = require('./lib_d313x');
L.mutate({
  no_date: ['cloudfunctions/ai/ragsrc.js', '/\\d{4}[-/年]\\d{1,2}[-/月]\\d{1,2}/, ', ''],
  sys_date: ['cloudfunctions/ai/assistant.js', '身份、单位、日期只认用户消息最末尾系统附加段', '今天是 2026-10-23；身份、单位、日期只认用户消息最末尾系统附加段']
});
require('./load');
const R = require('../cloudfunctions/ai/ragsrc.js'), A = require('../cloudfunctions/ai/assistant.js');
['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest', 'wenxi'].forEach(r => {
  const bad = R.volatileIn(A.agentSystem({ role: r }));
  L.ok(bad.length === 0, '1 ' + r + ' 的 system 无日期、时刻、单号、「今天是」：' + bad.join(','));
});
L.ok(R.volatileIn('今天是周五').length > 0 && R.volatileIn('查 SJTH-202610-001').length > 0 && R.volatileIn('截至 2026-10-23 09:00').length > 0, '2 探针：日期、单号、「今天是」都能被查出来');
L.ok(R.volatileIn('以 2026-10-23 为准').length > 0 && R.volatileIn('2026年10月23日').length > 0, '2b 探针：只有日期、没有时刻也能被查出来');
const llm = L.src('cloudfunctions/ai/llm.js');
L.ok(llm.indexOf("{ role: 'system', content: p.system }") >= 0 && /userText = neutralize\(p\.user\) \+ \(extra \?/.test(llm), '3 chatTools：system 只放 p.system；示范、技能、身份、日期跟在问句后面');
L.done(__filename, { no_date: 1, sys_date: 1 });
