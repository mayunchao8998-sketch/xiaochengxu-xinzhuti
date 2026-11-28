// d4013 · 问282：AI 使用统计四个小数格标签带单位（次／个／条）；错题、错题详情、AI 权限三页回改前，无改动
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：注入回退后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const J = rd('pages/aistats/index.js');
anti('64a 标签单位', t => ['成功（次）', '字段（个）', '车牌不符（次）', '审批（次）', '已到期（条）', '共（条）'].every(k => t.indexOf("l: '" + k + "'") >= 0), J, t => t.replace("l: '共（条）'", "l: '共'"));
ok(/l: '字段（个）', v: s\.a2\.ai\.total == null \? '—' : sep\(s\.a2\.ai\.total\)/.test(J) && !/l: '字段', v:/.test(J), '字段值不再带「个」，单位在标签里，千分位');
ok(!/l: '(成功|字段|车牌不符|审批|已到期|共)', v:/.test(J.replace(/sub: [^\n]*/g, '')), '这一类（六处）无遗漏的无单位标签');
// 64d/64e/64f：与 51fbf8b1 一致（定稿＝改前版式，无点名小项）
const cp = require('child_process');
// 2026-11-01 续合并3 裁定：零差异改为「对 51fbf8b1 的差异逐行＝5c539022（问205-72 读失败文案＋重试）＋5532c57d（问351 分段控件白玻璃等）两笔已授权提交的差异」，多一行少一行都红
const CWD = path.join(__dirname, '..');
const dl = args => cp.execSync('git diff -U0 ' + args, { cwd: CWD, maxBuffer: 1 << 26 }).toString().split('\n').filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l));
const same = f => { try { return JSON.stringify(dl('51fbf8b1 -- ' + f)) === JSON.stringify(dl('5c539022^ 5c539022 -- ' + f).concat(dl('5532c57d^ 5532c57d -- ' + f))); } catch (e) { return false; } };
// 2026-10-31 只换锚点，判据不变：问282-64d／64e 审核已定以定稿（灰容器分段、灰底小标签）为准，wrong.wxml／wrong.wxss／detail.wxss 改由 d4022 钉；其余仍与 51fbf8b1 零差异
// 2026-11-15 问1081-44：五份里 wrong.js／detail.wxml／aigrant 两份 wxml／wxss 在 5c539022、5532c57d 之后又经已编号授权提交改过
//   （问385 G2 253ff3e43、问1024-02 b75b7456e、问1044 1aa9f4589／9da5bbf9b／64b1e7b0c／35b300c30／4835fb03f、问806 912127662／052658620／82c7f5bf4、问395 e7fe8fe20、问377 ca876f951、问576 92d7e579c、问1028 252099d76／718a9d346、问1061-02 83002f214），
//   逐行差异法追不上；改为这四份按现状内容钉 sha256（再有任何改动即红，只更严），aigrant/index.js 仍走原差异法。
const PIN = {
  'pages/aiexam/wrong.js': 'b0fca59a1481de067dae63a1e483fe323f152912b97886c94442aaeb79236926',
  'pages/aiexam/detail.wxml': '21d1c61bd6a4bd280ad5932145c9332f62a4355678a7e894338347ef6b6cad2b',
  'pages/aigrant/index.wxml': '2728177d509835d14d1debd9cf6d062b6f028a69511817d7bc3aedacc25d14d8',
  'pages/aigrant/index.wxss': '36dc7c91f43c2781fe7afa2b35ce2a95724ed450d681b92e350a0ce5ccf52aba'
};
const sha = f => require('crypto').createHash('sha256').update(fs.readFileSync(path.join(MP, f))).digest('hex');
Object.keys(PIN).forEach(f => ok(sha(f) === PIN[f], '定稿内容钉死（sha256），' + f));
// 问1081-44-04：aigrant/index.wxss 对 1143 之前（83002f214）的差异恰好且只有三处颜色令牌（.err／.ck／.an），多一字节即红
{ const d = dl('83002f214 -- miniprogram/pages/aigrant/index.wxss');
  ok(JSON.stringify(d) === JSON.stringify([
    '-.err{padding:64rpx 0;text-align:center;color:var(--sand-11);font-size:var(--fs-2);}', '+.err{padding:64rpx 0;text-align:center;color:var(--red-11);font-size:var(--fs-2);}',
    '-.ck{font-size:var(--fs-1);color:var(--sand-11);}', '+.ck{font-size:var(--fs-1);color:var(--c-ink3);}',
    '-.an{font-size:var(--fs-3);font-weight:600;color:var(--sand-12);}', '+.an{font-size:var(--fs-3);font-weight:600;color:var(--c-indigo);}']), 'aigrant/index.wxss 对 83002f214 的差异＝只有 1143 三处颜色令牌'); }
ok(same('miniprogram/pages/aigrant/index.js'), '定稿＝改前版式，pages/aigrant/index.js 对 51fbf8b1 的差异＝5c539022＋5532c57d 的差异');
done('d4013');
