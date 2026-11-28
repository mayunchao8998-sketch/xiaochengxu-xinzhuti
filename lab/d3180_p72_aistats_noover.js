// d3180 · 问088 P72 返修：aistats 页横向溢出。.nc 带 min-width:max-content，长内容会把页面撑宽（320 宽实测 scrollW 1018）。
// 断言：数格行 .nq 自身 overflow-x:auto 且 max-width:100%（宽了在行内横滑）；.page 不许横滑；.nc 的 max-content 仍在（数字不被截断）。
// 反证 D3180_MUT=1：读改前（ae88878e）的 wxss，必须红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs');
const MUT = process.env.D3180_MUT || '';
const root = path.join(__dirname, '..');
const f = 'miniprogram/pages/aistats/index.wxss';
const CSS = MUT ? cp.execFileSync('git', ['show', 'ae88878e:' + f], { cwd: root, encoding: 'utf8' }) : fs.readFileSync(path.join(root, f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 取某选择器（独占一条）的全部声明，后出现的覆盖先出现的
const decl = sel => { const re = new RegExp('(?:^|\\}|\\*/)\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, o = ''; while ((m = re.exec(CSS))) o += m[1] + ';'; return o; };
const nq = decl('.nq');
ok(/overflow-x\s*:\s*(auto|scroll)/.test(nq), 'P72 .nq 自身可横滑（overflow-x:auto）');
ok(/max-width\s*:\s*100%/.test(nq), 'P72 .nq 宽度封顶 100%，不被子项撑出页面');
const pg = decl('.page');
ok(/overflow-x\s*:\s*hidden/.test(pg) && /max-width\s*:\s*100vw/.test(pg), 'P72 .page 不许横滑：overflow-x:hidden 且 max-width:100vw');
ok(/max-width\s*:\s*100%/.test(decl('.lrow .lsub')), 'P72 .lrow .lsub 封顶 100%（flex:0 0 auto 不再冲出行）');
const nc = decl('.nc');
ok(/min-width\s*:\s*max-content/.test(nc), '反向：.nc 仍保最小宽 max-content（数字不被截断）');
ok(!/overflow-x\s*:\s*(auto|scroll|hidden)/.test(nc), '反向：.nc 自己不设 overflow（滑动在 .nq 容器上）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
