// 09-24 预览（设计）：C8 退回补充 / 标异常；F6 通知单改版、作废。假数据。
const base = { view: 'det', idTitle: '客户存货入库 · KC-RK0923-03', idSub: '测试甲建设有限公司 · 1 车 · 晋测·A3721', ver: 1,
  st: '待库管确认 · 轮到你了', stTone: '', st2: '闻喜库已传齐 · 09-24 10:12', ban: '', ban2: '', banTone: '', banGo: '',
  rows: [{ k: 'Φ20×12 计划', v: '64 件 · 25.600 吨' }, { k: 'Φ20×12 闻喜库实点', v: '62 件' }, { k: '货位', v: 'A-02' }],
  vers: [], pin: '确认入库', pinTone: '', more: '', stop: false,
  moreList: [{ t: '重新下载通知单' }, { t: '退回补充' }, { t: '标为异常', red: true }],
  toList: [{ t: '闻喜库重拍', on: true }, { t: '客户补资料' }],
  types: [{ t: '资料缺失' }, { t: '件数差异', on: true }, { t: '重量异常' }, { t: '车辆不匹配' }, { t: '照片不清' }],
  plates: [], note: '', how: [{ t: '电话', on: true }, { t: '当面' }], who: '' };
const d = (nav, o) => ({ nav, back: true, scroll: 0, data: Object.assign({}, base, o || {}) });
const cfg = { title: '09-24 预览 C8 / F6', rows: [] };
const add = (key, label, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, '', key, frames.map(([k, , c]) => [k, c])]); };
add('c', 'C8', [
  ['mockD#c1', d('客户存货', { more: 'list' }), '库管 ·「更多」里的入口'],
  ['mockD#c2', d('客户存货', { more: 'back', note: '车尾照片看不清件数标签，请重拍' , plates: [] }), '退回补充 · 退给闻喜库'],
  ['mockD#c3', d('客户存货', { more: 'exc', note: '' }), '标为异常 · 说明没写置灰'],
  ['mockD#c4', d('客户存货', { st: '异常 · 轮到你了', stTone: 'red', st2: '', ban: '件数差异：Φ20×12 实点 62 件，计划 64 件', ban2: '仓储部 · 李建军 · 09-24 10:40', banTone: '', pin: '解除异常', pinTone: '' }), '库管 · 异常横幅'],
  ['mockD#c5', d('我的存货', { ver: 0, idSub: '测试甲建设有限公司 · 1 车 · 晋测·A3721', st: '退回补充 · 轮到你了', stTone: '', st2: '退回原因：资料缺失：司机证件号不全', rows: [{ k: 'Φ20×12', v: '64 件 · 25.600 吨' }], pin: '补资料重提' }), '客户 · 被退回'],
  ['mockD#c6', d('我的存货', { ver: 0, st: '异常 · 库管核实中', stTone: 'red', st2: '', rows: [{ k: 'Φ20×12', v: '64 件 · 25.600 吨' }], pin: '' }), '客户 · 异常（不见内部原因）'],
  ['mockD#c7', d('客户存货', { lo: true, st: '异常 · 轮到你了', stTone: 'red', st2: '', ban: '件数差异：Φ20×12 实点 62 件，计划 64 件', ban2: '仓储部 · 李建军 · 09-24 10:40', pin: '解除异常' }), '降级帧']]);
const v1 = [{ n: 1, s: '有效', tone: 'ok', t: '09-23 16:05' }];
add('f', 'F6', [
  ['mockD#f1', d('客户存货', { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', st: '闻喜库执行中', st2: '', rows: [], vers: v1, pin: '' }), '第 1 版有效'],
  ['mockD#f2', d('客户存货', { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', st: '待变更确认 · 轮到你了', st2: '', ban: '第 1 版已作废，现场还没确认停用', ban2: '确认前第 2 版不能导出', rows: [],
    vers: [{ n: 1, s: '作废中 · 等现场停用', tone: 'amber', t: '09-23 16:05' }, { n: 2, s: '未导出', tone: 'none', t: '' }], pin: '现场已停用' }), '作废中'],
  ['mockD#f3', d('客户存货', { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', st: '待变更确认 · 轮到你了', st2: '', ban: '第 1 版已作废，现场还没确认停用', ban2: '确认前第 2 版不能导出', rows: [],
    vers: [{ n: 1, s: '作废中 · 等现场停用', tone: 'amber', t: '09-23 16:05' }, { n: 2, s: '未导出', tone: 'none', t: '' }], pin: '现场已停用', stop: true, who: '闻喜库 · 赵刚' }), '点「现场已停用」'],
  ['mockD#f4', d('客户存货', { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', ver: 2, st: '闻喜库执行中', st2: '', rows: [],
    vers: [{ n: 1, s: '已作废', tone: 'gone', t: '09-24 09:20' }, { n: 2, s: '有效', tone: 'ok', t: '09-24 09:26' }], pin: '' }), '第 2 版生效'],
  ['mockD#f5', d('客户存货', { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', ver: 2, st: '闻喜库执行中', st2: '', ban: '差异待核：晋测·65338 按第 1 版上传', ban2: '闻喜库 · 赵刚 · 09-24 09:31 · 已留存，未入账', banGo: '去核对', rows: [],
    vers: [{ n: 1, s: '已作废', tone: 'gone', t: '09-24 09:20' }, { n: 2, s: '有效', tone: 'ok', t: '09-24 09:26' }], pin: '' }), '旧版提交 · 进差异'],
  ['mockD#f6', d('客户存货', { lo: true, idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338', st: '待变更确认 · 轮到你了', st2: '', ban: '第 1 版已作废，现场还没确认停用', ban2: '确认前第 2 版不能导出', rows: [],
    vers: [{ n: 1, s: '作废中 · 等现场停用', tone: 'amber', t: '09-23 16:05' }, { n: 2, s: '未导出', tone: 'none', t: '' }], pin: '现场已停用' }), '降级帧']]);
module.exports = cfg;
