// d4010 · 问285-01／问287-03／问305：任务中心「优先」块（AI 挑选）＋顶部分类胶囊；「该我办的」仍是改前整套卡片
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：注入回退后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const W = rd('pages/taskcenter/index.wxml'), J = rd('pages/taskcenter/index.js'), C = rd('pages/taskcenter/index.wxss');
anti('优先块结构（优先、AI 挑选、直排行、点行走 open）', t => /class="gl pri"/.test(t) && />优先</.test(t) && />AI 挑选</.test(t) && /wx:for="\{\{top\}\}"[^>]*bindtap="open"/.test(t), W, t => t.replace('class="gl pri"', 'class="gl pri0"'));
ok(/<view class="gl c1 t-set jc1"/.test(W) && /<view class="gl c1 t-\{\{item\.tone\}\}"/.test(W), '问305：该我办的仍是改前整套卡片（AI 任务卡、全信息卡）');
// pickTop 行为：超时的排前、最多 4 条、一句话＝客户＋类型＋状态；不编数
const src = (J.match(/function pickTop\(list\) \{[\s\S]*?\n\}/) || [''])[0];
const pickTop = new Function(src + 'return pickTop;')();
const L = [{ party: '甲公司　X', type: '提货计划', status: '待你审批', icon: 'truck', day: '10-30', i: 0 }, { party: '乙公司', type: '提货计划', status: '待你审批', icon: 'truck', day: '10-30', waitH: 30 },
  { party: '', type: '申请', status: '待你审批', icon: 'check', day: '10-29' }, { party: '丙', type: '出库单', status: '待你确认', icon: 'scale', day: '10-29' }, { party: '丁', type: '出库单', status: '待你确认', icon: 'scale', day: '10-28' }, { ops: 'rd', title: '运维卡' }];
const T = pickTop(L);
ok(T.length === 4 && T[0].text === '乙公司提货计划已等 30 小时' && T[0].i === 1, '超时的排第一，句式「客户＋类型已等 N 小时」');
ok(T[1].text === '甲公司提货计划等你审批' && T[3].text === '丙出库单等你确认', '其余保持原顺序，「待你」改「等你」');
ok(T.every(x => x.i !== 5) && pickTop([]).length === 0, '运维专属卡不入优先块；空列表不出块');
anti('优先块只在该我办出（top 随组）', t => /top: cur === 'mine' \? pickTop\(lst\) : \[\]/.test(t), J, t => t.replace("cur === 'mine' ? pickTop(lst) : []", 'pickTop(lst)'));
ok(!/优先[^"'<]*(说明|提示)/.test(W), '无说明性灰字');
ok(/\.pri \.pr\{[^}]*min-height:136rpx/.test(C) && /\.pri \.ph\{[^}]*min-height:88rpx/.test(C), '热区 ≥88rpx');
ok(/\.tile\{[^}]*border-radius:52rpx/.test(C), '分类胶囊为胶囊形（问304 通过稿）');
done('d4010');
