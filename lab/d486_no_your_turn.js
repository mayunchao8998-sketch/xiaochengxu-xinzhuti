// d486 · 删「轮到你了」（2026-10-01 用户令：「这个轮到你了，待审批，不需要放这句话」）
// stview.wait()：轮到自己 → 空（状态行只剩「待审批」等短状态）；轮到别人 →「待岗位处理」/「待岗位 人 处理」（不带「等」字口语）
// 反证：R1 把 wait 改回「轮到你了」→ mine 那条红；R2 改回「等 岗位」→ 非 mine 那条红
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D486_MUT || '';
if (!process.env.D486_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D486_CHILD: '1', D486_MUT: mut }), encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status }; };
  const base = run(''); process.stdout.write(base.out); if (base.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  for (const [m, tag] of [['R1', '轮到自己又写「轮到你了」'], ['R2', '等别人又写「等 岗位」']]) {
    const r = run(m); const red = (r.out.match(/❌/g) || []).length; const miss = /RESULT id=0/.test(r.out);
    console.log((red > 0 && !miss ? '  ✅ ' : '  ❌ ') + m + ' ' + tag + '：' + (miss ? '没找到要改的那行' : red + ' 条红'));
    if (!(red > 0) || miss) FAIL++;
  }
  console.log(FAIL ? '\n❌ d486 有 ' + FAIL + ' 处不对' : '\n✅ d486 全过');
  process.exit(FAIL ? 1 : 0);
}

const SRC = path.join(ROOT, 'miniprogram/utils/stview.js');
let src = fs.readFileSync(SRC, 'utf8'), file = SRC;
const swap = (s, a, b) => { console.log('RESULT id=' + (s.indexOf(a) >= 0 ? 1 : 0)); return s.replace(a, b); };
if (MUT === 'R1') src = swap(src, "if (!st || st.done || !st.role || st.mine) return '';\n  return", "if (!st || st.done || !st.role) return '';\n  if (st.mine) return '轮到你了';\n  return");
if (MUT === 'R2') src = swap(src, "return '待' + st.roleName + (st.user ? ' ' + st.user + ' ' : '') + '处理';", "return '等 ' + st.roleName + (st.user ? ' ' + st.user : '');");
if (MUT) { file = path.join(path.dirname(SRC), '.d486-stview.js'); fs.writeFileSync(file, src); process.on('exit', () => { try { fs.unlinkSync(file); } catch (e) {} }); }
const STV = require(file);

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const st = (x) => Object.assign({ code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', user: '', done: false, mine: false }, x || {});

console.log('\n══ ① wait / line ══');
ok(STV.wait(st({ mine: true })) === '' && STV.line(st({ mine: true })) === '待审批', '轮到自己：等谁为空，状态行只剩「待审批」（' + STV.line(st({ mine: true })) + '）');
ok(STV.wait(st()) === '待领导处理' && STV.line(st()) === '待审批　待领导处理', '轮到别人：「待审批　待领导处理」（' + STV.line(st()) + '）');
ok(STV.wait(st({ role: 'sales', roleName: '业务经理', user: '物资贸易总部　杨晓锋' })) === '待业务经理 物资贸易总部　杨晓锋 处理', '带人：「待业务经理 单位　姓名 处理」');
ok(STV.wait(st({ done: true })) === '' && STV.wait(st({ role: '' })) === '' && STV.wait(null) === '', '终态 / 没人处理 / 没 st → 空');
ok(['', '待领导处理', '待客户处理'].every(w => w.indexOf('轮到') < 0 && !/^等 /.test(w)), '没有「轮到」、没有「等 」开头');

console.log('\n══ ② 源码 ══');
const Wn = s => s.replace(/\/\/.*$/mg, '');
ok(Wn(src).indexOf('轮到你了') < 0, 'stview 代码里不再有「轮到你了」字面量');
ok(['pages/detail/index.js', 'pages/unitstock/index.js'].every(p => Wn(fs.readFileSync(path.join(ROOT, 'miniprogram', p), 'utf8')).indexOf('轮到你了') < 0), '详情页、单位寄存货页也没有自己写的「轮到你了」');

console.log(FAIL ? '\n❌ d486 有 ' + FAIL + ' 处不对' : '\n✅ d486 子进程全过');
process.exit(FAIL ? 1 : 0);
