// -*- coding: utf-8 -*-
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：撤修后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };
// 2026-11-15 问1081-44：胶囊字色 --cel-11 已由问1028／问1061-02 统一改 --cel-ink（青底字深灰）；wxss 经问1044 压缩去空格，反证锚点同步
// d4020 · 问287-03／03b 任务中心优先块三处：名称单独省略、「已等 N 小时」保住；「AI 挑选」青瓷染色玻璃；「优先」标题墨色；按下帧 hover-class＋「›」
const W = rd('pages/taskcenter/index.wxml'), J = rd('pages/taskcenter/index.js'), C = rd('pages/taskcenter/index.wxss');
const src = (J.match(/function pickTop\(list\) \{[\s\S]*?\n\}/) || [''])[0];
const pickTop = new Function(src + 'return pickTop;')();
const T = pickTop([{ party: '山西晋中建工集团有限责任公司第三分公司', type: '提货计划', status: '待你审批', icon: 'truck', day: '10-30', waitH: 30 }]);
ok(T[0].name === '山西晋中建工集团有限责任公司第三分公司' && T[0].tail === '提货计划已等 30 小时', '名称与「类型＋已等 N 小时」分字段，全称不吞尾巴');
// 问1081-44-03：钉到问1123 终态——名称／账标 bk／尾巴三字段，text 含 bk
anti('pickTop 拆名称／账标／尾巴', t => /name: who, bk: it\.bk \|\| '', tail: tail, type: it\.type, st: st, waitH: it\.waitH \|\| '', text: who \+ tail \+ \(it\.bk \? it\.bk : ''\)/.test(t), J, t => t.replace("bk: it.bk || '', ", ''));
ok(T[0].bk === '' && pickTop([{ party: '甲　乙', type: '提货计划', status: '待你审批', icon: 'truck', day: '10-30', bk: '本部' }])[0].bk === '本部', 'pickTop 账标 bk 透传（无则空串）');
// 问1259-02：两层清单——粗标题＝客户名，附注行＝类型＋状态＋账标，已等 N 小时进数格（标签在上、数字在下）
anti('wxml 两层：粗标题＋附注行＋已等数格', t => /<text class="pn">\{\{item\.name\}\}<\/text><view class="pw"><text>\{\{item\.type\}\}　\{\{item\.st\}\}<\/text><text class="bl-ip" wx:if="\{\{item\.bk\}\}">\{\{item\.bk\}\}<\/text><\/view>/.test(t) && /<text class="pwk">已等（小时）<\/text><text class="pwv">\{\{item\.waitH\}\}<\/text>/.test(t), W, t => t.replace('<text class="pwk">已等（小时）</text>', ''));
anti('粗标题可省略、附注不收缩不折行、数格右对齐', t => /\.pri \.pn\{[^}]*flex:0 1 auto[^}]*text-overflow:ellipsis[^}]*font-weight:600/.test(t) && /\.pri \.pw\{[^}]*flex:none[^}]*white-space:nowrap/.test(t) && /\.pri \.pwt\{[^}]*flex-direction:column[^}]*align-items:flex-end/.test(t), C, t => t.replace(/\.pri \.pw\{[^}]*\}/, '.pri .pw{ }'));
ok(T[0].type === '提货计划' && T[0].st === '等你审批' && T[0].waitH === 30, 'pickTop 带 type／st／waitH 分字段');
anti('AI 挑选胶囊青瓷字＋青瓷染色玻璃', t => /\.pri \.pk\{[^}]*color:var\(--cel-ink\)[^}]*rgba\(92,170,172,\.34\)/.test(t) && !/\.pri \.pk\{[^}]*color:var\(--sand-11\)/.test(t), C, t => t.replace(/(\.pri \.pk\{[^}]*)color:var\(--cel-ink\)/, '$1color:var(--sand-11)'));
anti('优先标题用墨色', t => /\.pri \.pt1\{[^}]*color:var\(--ink\)/.test(t), C, t => t.replace(/(\.pri \.pt1\{[^}]*)color:var\(--ink\)/, '$1color:var(--sand-11)'));
anti('按下帧：行挂 hover-class', t => /class="pr"[^>]*hover-class="prh"/.test(t), W, t => t.replace(' hover-class="prh"', ''));
anti('按下帧：行底变亮＋日期让位＋「›」出现', t => /\.pri \.prh\{[^}]*background:rgba\(255,255,255/.test(t) && /\.pri \.prh \.pd\{[^}]*display:none/.test(t) && /\.pri \.prh \.pa\{[^}]*display:block/.test(t) && /\.pri \.pa\{[^}]*svg\+xml/.test(t), C, t => t.replace('.pri .prh .pa{display:block;}', ''));
ok(!/\.pri \.pk\{[^}]*background:#(?:[0-9A-F]{6})[;}]/i.test(C.replace(/\.lite[^\n]*/g, '')), 'K 系列胶囊非实心色块');
done('d4020');
