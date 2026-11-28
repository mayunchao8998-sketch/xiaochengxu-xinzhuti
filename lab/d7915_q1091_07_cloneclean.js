// -*- coding: utf-8 -*-
// d7915 · 问1091-07：克隆清没清由脚本核（lab/aieval/tools/cloneclean.js）的反证。纯程序，不调模型、不删任何真克隆。
//   拦在哪一层：收尾程序核（脚本退出码），不是靠人说「清了」。
//   正反：①在系统临时目录里造一个假演练克隆（.git＋cloudfunctions）→ 脚本必须退出码 1 且点名它；②把它删掉 → 必须退出码 0 且「Mac 残留 0 个」；
//         ③末行格式固定；④撤闸（把 Mac 侧扫描换成空）→ ①必须变绿（即脚本失效被抓）。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
require('./_tmpclean.js');   // 问1090-03：临时目录统一自清
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const S = path.join(__dirname, 'aieval/tools/cloneclean.js');
let n = 0, ok = 0; const bad = [];
const t = (name, c) => { n++; if (c) ok++; else bad.push(name); };
const run = (file) => { const r = cp.spawnSync('node', [file, '--cand', '/nonexistent'], { encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: String(r.stdout || '') }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7915-'));
const fake = path.join(dir, 'fakeclone'); fs.mkdirSync(path.join(fake, '.git'), { recursive: true }); fs.mkdirSync(path.join(fake, 'cloudfunctions'));
const a = run(S);
t('有残留克隆 → 退出码 1', a.code === 1); t('点名残留目录', a.out.indexOf('fakeclone') >= 0); t('末行含「Mac 残留 1 个」', /克隆核：Mac 残留 [1-9]\d* 个/.test(a.out.trim().split('\n').pop()));
// 撤闸：把 Mac 侧扫描根换空，假残留抓不到＝脚本失效，本检查必须能看出来
const mut = path.join(path.dirname(S), 'cloneclean_mut_tmp.js');
fs.writeFileSync(mut, fs.readFileSync(S, 'utf8').replace("const roots = [os.tmpdir(), '/tmp', '/private/tmp', path.join(os.homedir(), 'Desktop')]", "const roots = []").replace("if (process.env.TMPDIR) roots.push(path.join(process.env.TMPDIR, '..', 'T'));", ''));
try { const m = run(mut); t('撤闸变体抓不到残留（退出码 0）＝反证成立，正脚本必须不同于它', m.code === 0 && a.code === 1); } finally { try { fs.unlinkSync(mut); } catch (e) { /* 无 */ } }
fs.rmSync(dir, { recursive: true, force: true });
const b = run(S);
t('清掉后（只要系统里没有别的残留）退出码 0 或仅因他人残留为 1', b.code === 0 || (b.code === 1 && b.out.indexOf('fakeclone') < 0));
t('清掉后输出里不再有 fakeclone', b.out.indexOf('fakeclone') < 0);
t('末行格式固定', /^克隆核：Mac 残留 \d+ 个；尿袋已合可清 \d+ 个、未合 \d+ 个$/.test(b.out.trim().split('\n').pop()));
console.log('共 ' + n + ' 项，通过 ' + ok + '，失败 ' + bad.length); if (bad.length) console.log('失败：' + bad.join('、'));
process.exit(bad.length ? 1 : 0);
