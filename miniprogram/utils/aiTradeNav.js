// AI 贸易入口跳转（T07）：全项目就这几个落点，路径形状固定。
const { go } = require('./go.js');
const LIST = '/pages/aitrade/list', DETAIL = '/pages/aitrade/detail', SETTINGS = '/pages/aitrade/settings', ASK = '/pages/aiask/index';
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
function toList(tab) { go('navigateTo', LIST + (tab === 'mine' || tab === 'inbox' || tab === 'watch' || tab === 'closed' || tab === 'following' ? '?tab=' + tab : ''), { what: '经营建议' }); }
function toDetail(taskId, unk) { if (!ID_RE.test(String(taskId || ''))) return; go('navigateTo', DETAIL + '?taskId=' + taskId + (unk ? '&unk=1' : ''), { what: '建议详情', hard: true }); }
// 10-04 待办 T07：问AI 带当前 taskId 去 23 问AI页（scope 'order'＝只限这一单，客户用）；页面接 taskId 由 23 号交付
// 问566：带 q（由调用方按建议标题现拼）就走 askgo 进页自动发；不带 q 仍走老路径（只进页）
function toAsk(taskId, scope, q) { if (!ID_RE.test(String(taskId || ''))) return; if (q) { require('./askgo.js').go(q, '问AI'); return; } go('navigateTo', ASK + '?taskId=' + taskId + (scope === 'order' ? '&scope=order' : ''), { what: '问AI' }); }
function toSettings() { go('navigateTo', SETTINGS, { what: '提醒设置' }); }
// 手册 02 §入口：各页统一调 openList，不手拼角色路由
module.exports = { openList: toList, toList: toList, toDetail: toDetail, toSettings: toSettings, toAsk: toAsk, LIST: LIST, DETAIL: DETAIL, SETTINGS: SETTINGS };
