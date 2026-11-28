// 问563：领导审批页「山晋智能体建议」入口行——运维（后端岗位 admin）和领导都要见；简报为空时行照出，只收数字。
// 反证：D5929_MUT=boss（把 for 改回只认 boss）/ ifbrief（宿主又挂 wx:if brief）/ strict（组件回到逐字相等）都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D5929_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
let comp = fs.readFileSync(path.join(R, 'components/ai-entry/index.js'), 'utf8');
if (MUT === 'strict') comp = comp.replace("!self.forOk(r.role)", "r.role !== self.properties.for");
const pages = ['components/pg-approve/index.wxml', 'components/pg-approve/index.wxml'].map(p => fs.readFileSync(path.join(R, p), 'utf8'));
function mkComp(role, local, st) {
  let def; const store = { user_role: local };
  const C = { mineCount: () => Promise.resolve(st) };
  const sb = { Component: d => { def = d; }, wx: { getStorageSync: k => store[k] }, require: n => /aiTradeCount/.test(n) ? C : /draft/.test(n) ? { aiKey: () => 'k' } : { lite: () => false }, console };
  vm.runInNewContext('const require=this.require;' + comp, sb);
  const self = { properties: { for: 'boss,admin' }, data: {}, setData(o) { Object.assign(this.data, o); } };
  Object.keys(def.methods).forEach(k => { self[k] = def.methods[k]; });
  return { self, go: () => def.methods.refresh.call(self) };
}
(async () => {
  for (const [role, st, want, why] of [
    ['boss', { state: 'ok', n: 2, role: 'boss', label: '待我决定', scopeLabel: '全公司' }, true, '领导有数'],
    ['admin', { state: 'ok', n: 0, role: 'admin', label: '待处理', scopeLabel: '' }, true, '运维（后端岗位 admin）也出'],
    ['admin', { state: 'fail' }, true, '运维取数失败行照出'],
    ['sales', { state: 'ok', n: 1, role: 'sales', label: '待我核实' }, false, '业务经理不出'],
    ['keeper', { state: 'ok', n: 1, role: 'keeper', label: '待核数量' }, false, '库管不出'],
  ]) {
    const { self, go } = mkComp(role, role, st); await go();
    ok(!!self.data.show === want, '组件：' + why);
    if (want && st.state === 'ok' && st.n === 0) ok(self.data.cap === '', '组件：0 条只收数字、行在');
  }
  for (let i = 0; i < pages.length; i++) {
    const m = pages[i].match(/<ai-entry[^>]*>/); const t = m ? m[0] : '';
    let h = t; if (MUT === 'boss') h = h.replace('boss,admin', 'boss'); if (MUT === 'ifbrief') h = h.replace('<ai-entry', '<ai-entry wx:if="{{brief}}"');
    ok(/for="boss,admin"/.test(h) && !/wx:if/.test(h), '宿主模板 ' + i + '：运维领导都认、不挂 wx:if brief');
  }
  const idx = fs.readFileSync(path.join(R, 'pages/planapprove/logic.js'), 'utf8');
  ok(/onBriefOpen\(\)[^\n]*else require\('\.\.\/\.\.\/utils\/aiTradeNav\.js'\)\.openList\(\)/.test(idx), '简报为空时点入口走建议列表');
  console.log(fail ? 'd5929 红 ' + fail : 'd5929 全绿'); process.exit(fail ? 1 : 0);
})();
