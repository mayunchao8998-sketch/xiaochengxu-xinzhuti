// 每个PNG一行，状态必须有独立证据，禁止按页面数量宣称预览落实数量。
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const dir = 'docs/设计/逐页规格-20261002/预览';
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? walk(path.join(d, x.name)) : x.name.endsWith('.png') ? [path.join(d, x.name)] : []); }
const entries = walk(path.join(root, dir)).sort().map(f => {
  const name = path.relative(path.join(root, dir), f);
  let status = '待逐张核对', evidence = '', route = '';
  if (name.startsWith('_src/')) status = '素材，不作为页面预览实施';
  else if (name.startsWith('_作废/')) status = '已作废，不实施';
  else if (/^20-寄存(?:差异处理|提议关闭|提议补拍|补核数量)\.png$/.test(name)) {
    status = '二十二帧代码与规格核对通过，真机未验';
    evidence = '四补帧共22态已看，补中性半屏、数量卡、等宽按钮和安卓实底无影；d1087/88/89读取旧操作/身份/差异失败/取整为零/未明保输入，d1090拍照返回保留；d447服务端308权限格通过，d446回归。辅助HTML实际CSS通过，真机拍照和键盘未验';
    route = 'pages/unitstock/detail、utils/unitStock、components/sheet';
  }
  else if (name === '04-流水与台账页.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '七态已看，29号更晚对账入口补丁优先；d1084缺包/旧错/离页、d1085台账残缺与换公司串包红后绿；d1086手算0.250吨750元和三页45行筛选15/23绿；标签上行及lite实际CSS红后绿；d493/d482/d522回归。d472缺外部真实备份未取得结果，不以合成样本冒充原演练';
    route = 'pages/list/index';
  } else if (name === '29-本单位销售收款对账入口.png') {
    status = '两帧代码与规格核对通过，真机未验';
    evidence = '两态已看；修次动作白底白字/Excel误主色及lite残影，辅助HTML红后绿；d1082入口未授权直调/安卓降级红后绿，d522入口+服务端日期含反证、d519范围导出回归；未改实际导出列权限';
    route = 'pages/list/index';
  } else if (name === '22-AI贸易六岗入口.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '五宿主入口+我的两种入口七态已看；名称/范围原同行挤压改上下层，长单位ellipsis留待办；d1083范围错写公司/安卓/非法计数/同岗换身份晚包红后绿，d528接线及闻喜库零接入回归，辅助HTML实际上下层/750宽/lite红后绿。我的整页另列待核';
    route = 'components/ai-entry/index、utils/aiTradeCount、pages/mine/index及五宿主';
  } else if (/^28-planexport(?:\.png|-分图[AB]\.png)$/.test(name)) {
    status = '十三帧代码与规格核对通过，真机未验';
    evidence = '总图及A/B十三态已看；d1078证件确认防重/安卓漏降级、d1080确认实发防重及三态红后绿；d1079显式深玻璃成功数格卡，旧宿主默认不变，d1081导出三态及手算双数格；d1043/d1045/d163/d180回归；辅助HTML主次胶囊/lite残影红后绿，pgmod一致。真机多车长弹窗未验';
    route = 'pages/planexport/index、pages/pickup-tool/index、pages/pickup-tool/exportsign/index';
  } else if (name === '23-inventory.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '七帧图已看；d1075读数完整/安卓/乱序、d1076同身份旧数与换身份失败/工具封闭、d1077清单异步离页与残缺结果红后绿；d531回归绿，辅助HTML并排等宽/旧内容淡化/lite阴影漏项红后绿。不改库存资金口径，真机未验';
    route = 'pages/inventory/index';
  } else if (name === '28-agreement.png') {
    status = '五帧代码与规格核对通过，真机未验';
    evidence = '已查看整张预览；lab/d1009_agreement_preview.js；/tmp/closeout-d1009-preview-20261008.txt';
    route = 'pages/agreement/index';
  } else if (name === '28-browse.png') {
    status = '六帧代码与规格核对通过，真机未验';
    evidence = '已查看整张预览；lab/d1010_browse_preview.js；/tmp/closeout-d1010-preview-20261008.txt';
    route = 'pages/browse/index';
  } else if (name === '25-market.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '已查看整张预览；d1011修前红修后绿；d104、d113原有回归通过；/tmp/closeout-d1011-preview-20261008.txt';
    route = 'pages/market/index';
  } else if (/^26-aistats/.test(name)) {
    status = '十三帧代码与规格核对通过，真机未验';
    evidence = '已查看总图及分图A/B（同一组十三帧，不是三个独立页面）；d1012、d1017修前红修后绿；d1018操作态；d122、d200原有回归通过';
    route = 'pages/aistats/index';
  } else if (name === '27-vehicle.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '已查看整张预览；d1013照片车次索引修前红修后绿；d1014七帧契约；d493原有回归';
    route = 'pages/vehicle/index';
  } else if (name === '24-lookup.png') {
    status = '六帧代码与规格核对通过，真机未验';
    evidence = '已查看整张预览；d1015提示位置修前红修后绿；d1016六帧代码契约';
    route = 'pages/lookup/index';
  } else if (name === '26-sfc.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '整图已查看；d1022状态、日期、防重、无权；lab/audit/sfc_render_layout.js修前红修后绿，页底主胶囊、次胶囊、撤回形针浏览器布局通过；d115原有回归';
    route = 'pages/sfc/index';
  } else if (/^27-binder/.test(name)) {
    status = '十帧代码与规格核对通过，真机未验';
    evidence = '已查看分图A～D（同一组十帧）；d1020/d1021修前红修后绿，空态DOM不套卡与v2玻璃图标浏览器验证，d493回归通过；总图与分图不算五套设计';
    route = 'pages/binder/index';
  } else if (/^25-millstock(?:\.png|-分图\.png)$/.test(name)) {
    status = '十一帧代码与规格核对通过，真机未验';
    evidence = '总图和分图同一组十一态已看；补中性日历、货堆空图、主胶囊和安卓lite；d1071乱序日期/件数红后绿、d1072只读/写入中关表红后绿，实际HTML日历/空图/主页核对lite绿；d76原有回归通过，四个采购操作夹具补显式canWrite=true，新增d1072保留只读反证，不删测试。共用F11保留原输入';
    route = 'pages/millstock/index';
  } else if (name === '23-profit.png') {
    status = '四帧代码与规格核对通过，真机未验';
    evidence = '四态整图已看；补报价上行标签/左齐、失败占位不出数、安卓降级；d1073/74红后绿，d530换皮/d987权威FIFO分配和超量闸回归通过，实际HTML布局/lite通过。图中旧业务经理成本可见示例不覆盖10-04用户B权限，业务经理仍只取在库吨/指导价';
    route = 'pages/profit/index';
  } else if (name === '23-import.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '整图七帧已看（文档起草称六，实际含独立lite共七）；选择/识别/分组差异/完成/失败/F11/lite，补OCR核对固定坞；d1070安卓漏降级、差异残缺冒充空、处理中重选/重置红后绿，d532/d160/d403回归，实际CSS固定坞次主顺序/左齐/lite通过';
    route = 'pages/import/index';
  } else if (name === '23-aiask.png') {
    status = '八帧代码与规格核对通过，真机未验';
    evidence = '八帧已看；推荐三行分组/箭头、草稿多车吨数悬浮坞、lite输入条发送/思考/回答实底；d1067安卓与配置身份串回/残缺推荐红后绿，d1068多车合计红后绿，d1069非法价件红后绿，d529/d119/d430原有回归；辅助HTML通过，F11共用层不新造未明结果';
    route = 'pages/aiask/index';
  } else if (name === '14-入库录入页.png' || name === '14-入库录入页-lite.png') {
    status = 'A版八帧及lite代码与规格核对通过，B版未采用不实施，真机未验';
    evidence = '总图及lite已看；实际车号56/重量48/照片152/坞136/主键96、信息格顺序与带入嵌套、lite验证；d1064键盘联动和输入滚到坞上方，d1065残缺读数/乱序、d1066增量半截读数红后绿；d1035/d491/d493回归，pgmod一致。未实施预览中的未采纳B版';
    route = 'pages/add/index、pages/add-tool/index';
  } else if (name === '22-AI贸易列表.png' || name === '22-AI贸易执行结果.png') {
    status = '十八帧代码与规格核对通过，真机未验';
    evidence = '列表八帧和执行结果十帧已看；补新版空态图标，d1059残缺列表/翻页并发/重进清身份/安卓降级红后绿；d1060执行结果残缺不冒充空/186.400吨、12.000待核、2.866万元手算；d523/d533回归。d533旧残缺夹具不再写空，与服务端有效空对象/空数组区分；HTML顺序/宽度/lite通过';
    route = 'pages/aitrade/list、utils/aiTradeResults';
  } else if (name === '22-AI贸易设置.png') {
    status = '四帧代码与规格核对通过，真机未验';
    evidence = '整图四态已看；d1058安卓漏降级/残缺回包/拒绝未落失败红后绿；d525普通岗/客户/运维/通知授权/偏好回弹/签名技术配置回归，HTML分组/扫描胶囊/宽度/lite实际样式通过';
    route = 'pages/aitrade/settings';
  } else if (/^27-register(?:\.png|-状态与资料\.png|-全员选单位\.png)$/.test(name)) {
    status = '二十二帧代码与规格核对通过，真机未验';
    evidence = '三张同一页二十二态已看；d1055确认防重、d1056身份乱序/申请读取失败关闭/未读完不写红后绿，d1057审批/驳回/停用/单位/三态/加入；实际CSS读取失败图标/去额外海报/状态左齐/胶囊/lite和两半屏中性头红后绿；d516/d517/k02回归。共享sheet仅显式neutral接入，默认宿主不变';
    route = 'pages/register/index、components/sheet/index';
  } else if (name === '24-outimport.png') {
    status = '十帧代码与规格核对通过，真机未验';
    evidence = '整图十帧已看；d1052残缺解析/处理中重选、d1053非有限数/非法件数/意图重置、d1054三态/防重/取消/对外付款；实际DOM错误行位置/三格等宽/底坞/lite玻璃降级红后绿；d532/d160/d188/d403回归';
    route = 'pages/outimport/index';
  } else if (/^27-request(?:\.png|-分图[ABCD]\.png)$/.test(name)) {
    status = '十二帧代码与规格核对通过，真机未验';
    evidence = '总图及A～D同组十二帧已看；实际DOM补完成键卡外/数格/胶囊/错误行，d1046读数和已办守卫、d1047三态与确认、d1048补不了防重、d1049有限数校验、d1051读单/差异/封账/资料/草稿清掉撤销；d96/d425/d426回归。封账不动账字段仍按既有服务端白名单，不因图例只画三项删除业务能力';
    route = 'pages/request/index';
  } else if (/^28-pickup-tool(?:\.png|-分图[AB]\.png)$/.test(name)) {
    status = '十一帧代码与规格核对通过，真机未验';
    evidence = '总图及A/B同一组十一帧已看；d1041数格/胶囊/stale、实际CSS布局两列88/44及错误行在列表前；d1042确认防重、d1043双列表完整读取/乱序、d1045开单三态、d1050补司机缺项/保存/未明；d493/d163回归，pgmod一致；返回来源保留原架构，真机未验';
    route = 'pages/pickup-tool/index、pages/pickup-tool/logic.js';
  } else if (name === '27-welcome.png') {
    status = '十帧代码与规格核对通过，真机未验';
    evidence = '整张十帧已查看；印章原图/深底/玻璃/lite已有，d1039坏二维码阻断登录修前红修后绿，d1040七身份态/网络旧卡互斥/跳转失败，d58各岗位真实首页与d425返回回归';
    route = 'pages/welcome/index';
  } else if (name === '26-invoice.png') {
    status = '十帧代码与规格核对通过，真机未验';
    evidence = '整张十帧已查看；d1036页面/半屏残缺解析假对平修前红修后绿，d1037只读处理器关闭，d1038核销结果/未明/防重/展开；实际CSS页底fadeb与悬浮核销布局修前红修后绿；d110/d26/d401回归';
    route = 'pages/invoice/index、pages/add-tool/sheets/invoice-sheet/index';
  } else if (name === '28-add-tool.png') {
    status = '七帧代码与规格核对通过，真机未验';
    evidence = '整张七帧已查看；d1035实调共用logic确认、取消、防重、缺凭证、成功、失败、未明；批准纯文本数量逐行落实至index.js并pgmod生成，主体14号仍另列待核，长摘要真机截断未验';
    route = 'pages/add-tool/index、pages/add-tool/logic.js';
  } else if (/^24-saleinvoice(?:\.png|-只读与状态\.png)$/.test(name)) {
    status = '十四帧代码与规格核对通过，真机未验';
    evidence = '已查看A图八帧与B图六帧；d1031页面/半屏空购买方误预勾及确认防重修前红修后绿，d1032只读缺包/空态/无权图示与乱序、d1033重选/重开迟到读数、d1034回填流程；d109/d203/d233/d233b/d76/d426回归';
    route = 'pages/saleinvoice/index、pages/add-tool/sheets/saleinvoice-sheet/index';
  } else if (name === '26-dayin.png') {
    status = '六帧代码与规格核对通过，真机未验';
    evidence = '整图与六帧规格已核；d1007/d1024/d1027修前红修后绿；d1029真实price.js手算12300元、六态、详情来源与权限；身份失败和旧请求串回已修';
    route = 'pages/dayin/index';
  } else if (/^25-prices(?:\.png|-分图\.png)$/.test(name)) {
    status = '十三帧代码与规格核对通过，真机未验';
    evidence = '已查看总图与分图（同一组十三帧）；d1028缺失回包/乱序/重试/只读守卫修前红修后绿，d1030提交成功失败未明；浏览器补价胶囊卡外布局修前红修后绿；d128/d233b/d122回归';
    route = 'pages/prices/index';
  } else if (/^27-reqverify(?:\.png|-分图)/.test(name)) {
    status = '十一帧代码与规格核对通过，真机未验';
    evidence = '已查看分图A～D；d1006、d1025修前红修后绿，d1026状态契约；d706/d709原有权威回归；总图与分图为同一组';
    route = 'pages/reqverify/index';
  }
  return { name, status, route, evidence };
});
const counts = {};
for (const e of entries) counts[e.status] = (counts[e.status] || 0) + 1;
const lines = ['# 114张预览逐图落实台账', '', '仅“代码与规格核对通过”计入代码核对数，不等于微信真机验收，也不代表本版已经上线。总图与分图仍逐文件列出，重复关系待核。', '', '| 预览文件 | 当前状态 | 页面 | 证据 |', '|---|---|---|---|', ...entries.map(e => `| ${e.name} | ${e.status} | ${e.route} | ${e.evidence} |`), '', '统计：' + JSON.stringify(counts), ''];
const dest = path.join(root, '.superpowers/sdd/2026-10-07-claude-ux-closeout/preview-114-ledger.md');
fs.writeFileSync(dest, lines.join('\n'));
console.log(JSON.stringify({ files: entries.length, counts, dest }));
