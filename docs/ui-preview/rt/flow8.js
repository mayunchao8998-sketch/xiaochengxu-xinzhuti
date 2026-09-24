const base = { gx: 0, gy: 0, on: true, ready: true, live: true, input: '', small: false, quicks: [{ key: 'a', label: '今天进了几车？' }, { key: 'b', label: '螺纹 12 还有多少' }], greet: null, welcome: [] };
const me = (id, t) => ({ id, who: 'me', text: t });
const ans = { id: 'a1', who: 'ai', kind: 'answer', text: 'Φ20 螺纹钢现货合计 214.900 吨、573 件。其中 12 米 186.400 吨，9 米 28.500 吨。', grid: [], rows: [], used: '库存', foot: true };
module.exports = { title: 'x', intro: '', rows: [['', '', 'guest', [['aiask#t', '思考中'], ['aiask#p', '打字中'], ['aiask#d', '答完'], ['aistats', '岗位额度']]]],
  guest: {
    'aiask#t': { nav: 'AI 助手', data: { ...base, msgs: [me('u1', '螺纹 20 现在还有多少？')], thinking: true, thinkText: '正在查系统数据', spin: true, thinkOk: false, typing: false } },
    'aiask#p': { nav: 'AI 助手', data: { ...base, msgs: [me('u1', '螺纹 20 现在还有多少？'), { ...ans, foot: false }], thinking: false, typing: true, typeId: 'a1', rigId: 'a1', typeText: 'Φ20 螺纹钢现货合计 214.900 吨、573 件。其中 12 米 18' } },
    'aiask#d': { nav: 'AI 助手', data: { ...base, msgs: [me('u1', '螺纹 20 现在还有多少？'), ans], thinking: false, typing: false, rigId: 'a1', actsId: 'a1', nodN: 1 } },
    aistats: { nav: 'AI 使用统计', scroll: 700, data: { gx: 0, gy: 0, win: '14', loading: false, error: '', admin: true,
      kpi: [{ k: '调用次数', v: '1,286', sub: '近 14 天 · 日均 92' }, { k: '成功率', v: '97.8%', sub: '失败 28 次' }],
      rows: [{ k: '小钢问答', n: 812, ok: '98.9%' }],
      roles: [
        { role: 'boss', name: '领导', limit: false, limitText: '不限', usedText: '今日已用 6 次 · 0.8 万 token' },
        { role: 'keeper', name: '库管', limit: false, limitText: '不限', usedText: '今日已用 12 次 · 1.2 万 token' },
        { role: 'sales', name: '业务经理', limit: true, limitText: '100 次 · 30 万 token', usedText: '今日已用 82 次 · 24.1 万 token', warn: true },
        { role: 'purchase', name: '物采', limit: true, limitText: '100 次 · 30 万 token', usedText: '今日已用 9 次 · 2.0 万 token' },
        { role: 'guest', name: '客户', limit: true, limitText: '20 次 · 3 万 token', usedText: '今日已用 20 次 · 3.0 万 token', full: true },
        { role: 'wenxi', name: '闻喜库', limit: true, limitText: '20 次 · 3 万 token', usedText: '今日已用 2 次 · 0.2 万 token' }],
      cfg: { enabled: true, guestEnabled: false }, busy: '', metrics: ['调用次数：云函数 ai 被调用的次数，含失败'] } },
  } };
