// 从本快照的注册页、角色映射、状态和权限表生成覆盖台账；生成不等于验证通过。
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'));
const pages = require('./apppages')(app);
const role = require('../miniprogram/utils/role');
const slot = require('../miniprogram/utils/slot');
const state = require('../cloudfunctions/api/state12');
const perm = require('../cloudfunctions/api/permtable');
const apiText = fs.readFileSync(path.join(root, 'cloudfunctions/api/index.js'), 'utf8');
const match = apiText.match(/const BIZ_PARENT = (\{[\s\S]*?\n\});/);
if (!match) throw Error('BIZ_PARENT 定义未找到');
const parents = vm.runInNewContext('(' + match[1] + ')', Object.create(null), { timeout: 1000 });
const roles = Object.keys(role.ROLE_NAME);
const kinds = ['plan', 'order', 'custstock', 'request'];
const text = value => String(value == null ? '' : value).replace(/\|/g, '／').replace(/\n/g, ' ');
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map(r => '| ' + r.map(text).join(' | ') + ' |').join('\n');
function render() {
  const parts = ['# V1-4 路由 × 角色 × 状态台账（2026-10-04）',
    '基线：新快照 632124c。此文件由 lab/v14ledger.js 机械生成。登记覆盖与实际验证分开；不得把候选动作或已注册页面写成演练已闭环。只改服务端和 lab，页面问题另交审核。',
    '## 1. 恢复与提交契约',
    table(['场景', '入口／角色', '可以做什么', '目标／返回', '失败恢复', '验证状态'], [
      ['注册身份', 'welcome → register；所有未核准身份', '按服务端 status 判补资料、待批、拒绝或启用；不认缓存岗位为授权', '核准后按 slot 映射进入本岗首页', '保留已填资料；请求失败显示 error，可原页重试；不能当待批/无用户', '待逐状态演练'],
      ['通知／深链', 'welcome、detail、任务列表；当前认证身份', 'resolveBiz 核对象权限和当前版本；客户端 role/openid 不决定权限', '先父列表再详情；无权和不存在同一句、回所属列表', '数据库超时回可重试错误，不能放行旧版本；d700', '部分验证'],
      ['只读核权', 'resolveBiz；所有允许读取的岗位', '只回 ok/reason/currentId/parent，不接手业务、不下发正文', '详情真正打开时才允许既有 claimSt 接手逻辑', '不能因查询失败落成不存在；d701', '计划六状态 × 七岗已验'],
      ['结果未明', '全部写动作；依真实岗位与对象范围', '先 qReqResult；重试复用原 reqId/intentId/seenRev，不能换键猜失败', '确认成功才移卡/清表单；明确拒绝留当前页；未明留待核出口', '同内容断网重试、双击、换岗、冷启动和超过 TTL 分别验；reqverify 直调缺 reqId 单列', '未全覆盖'],
      ['返回与定位', '通知、待办、列表、关联单', '保留筛选、滚动、定位 ID；父页不重建时保留其 uid', '合法父栈 navigateBack；否则 backToParent 六步降级；闻喜库只回 wxtask', '栈满、目标失效、跳转失败要明确退路；不能无权详情继续压栈', 'd456 等需本快照复跑'],
      ['切岗位／换账号', '运维预览、退出预览、重新登录', '服务端认证不变；预览只改展示，不扩大权限', 'reLaunch 新岗物理首页；slot onShow 自愈', '清意图、旧业务数据、草稿身份及待提交内存；失败不继续显示旧岗', 'd469 等需复跑'],
      ['锁价锁货', 'plan 锁货批准／issuePickup；授权客户、经理、领导、库管', '库存占用按权威状态；数量改变先校验，不以页面乐观扣数', 'locked → 提货 → 对应出库详情；返回本岗列表', '出单中不能再次审批；F11 未明不释放占用、不重复占用', '链路待验'],
      ['预付／回款／发票', 'climit、detail、invoice、saleinvoice、settle；各自真实权限', '钱账动作沿用金额和累计采购额口径；各岗字段白名单', '办理后留原单或刷新来源列表；不切到别岗工作台', '读失败不变零、未明不记失败、删除与冲销不双记', '待链路／文件类补核'],
      ['改单／撤单／作废', 'request、approve、plan detail；对象范围和审批名单', '按时点只出可执行动作；状态以服务端重读、seenRev 防抢先', '审批后留原卡；关联新单需重新核权', '被抢先则刷新当前对象；已动货不自动撤账；回滚不凭页面判断', '待逐动作验证']]),
    '## 2. 七岗物理首页与父列表',
    table(['岗位', '首页逻辑 → 物理', '计划父列表', '出入库父列表', '存货父列表', '结算父列表', '授权依据'], roles.map(r => {
      const home = role.tabsOf(r)[0].path;
      return [r, home + ' → ' + slot.slotOf(home, r), ...['plan', 'order', 'cs', 'settle'].map(k => (parents[k] || {})[r] || '无此 resolver 落点'), 'api/index.js BIZ_PARENT + 各 q*Doc 权限；不是前端菜单判权'];
    })),
    '## 3. 业务 × 七岗 × 全状态登记格',
    '每格列当前权限表的候选动作；scope/when 必须再次满足才可执行。空格代表权限表没有该态动作，不代表对象可以阅读。旧客户存货不代替新的单位寄存权限；单位寄存另按其专用状态机补入。来源：api/permtable.js RULES、api/state12.js STATES、api/index.js BIZ_PARENT。',
    table(['业务', '岗位', '状态', '从哪进', '候选动作（范围；条件）', '点了去哪／返回', '读取失败／断网恢复', '是否逐格已验'], kinds.flatMap(k => roles.flatMap(r => Object.keys(state.STATES).map(s => {
      const parent = (parents[k === 'custstock' ? 'cs' : k] || {})[r] || (k === 'request' && ['boss', 'admin'].includes(r) ? '/pages/approve/index' : '未登记父页，必须单独验');
      const actions = perm.RULES.filter(x => x.kind === k && x.states.includes(s) && x.roles[r]).map(x => x.action + '(' + x.roles[r] + (x.when ? ';' + x.when : '') + ')');
      return [k, r, s, parent + '／通知→核权', actions.join('、') || '无候选写动作', '原对象详情；完成后留卡；返回 ' + parent, 'error 不假空；重查核权；写未明复用原键', '未逐动作验证'];
    })))),
    '## 4. 当前全部注册页面（含分包）',
    '以下不是访问白名单：页面守卫不等于服务端授权。每页均须继续核真实 action、角色、状态、返回恢复；index 引用 logic/组件的也不能只看外壳。',
    table(['注册页', '角色页签／槽位', '源码存在', '读取／写入和状态范围', '当前验证结论'], pages.map(p => {
      const pathname = '/' + p;
      const used = roles.filter(r => role.tabsOf(r).some(t => t.path === pathname || slot.slotOf(t.path, r) === pathname));
      return [p, used.join('、') || '子页／独立入口', fs.existsSync(path.join(root, 'miniprogram', p + '.js')) ? '是' : '否', '按页真实 action + 服务端权限；loading/ready/empty/error、F11 三态', '登记完成，行为未逐页验证'];
    })),
    '## 5. 当前发现的实施缺口（不能记已闭环）',
    table(['编号', '位置', '问题', '处理'], [
      ['V14-P01', 'api qPlanDoc/qOrderDoc/resolveBiz', '读超时冒充不存在；重提链超时成功回旧单', 'd700 修前红三处，最小服务端修复；相关回归待跑'],
      ['V14-P02', 'resolveBiz → q*Doc → claimSt', '路由核权提前接手业务，不再是只读', '仅内部第三参数 routeOnly 跳过 claimSt；客户端不能自行控制；d701 修前红'],
      ['V14-P03', 'pages/reqverify/index.js decide', 'call(reqVerifyDecide) 未带 reqId；服务端在 REQ_SKIP，不能等同 F11 编号回放', 'd706/d709 已补原处理人+同裁决+同原因+权威完成点重放；不同操作者不能冒认；审计失败等边界仍待核'],
      ['V14-P04', 'utils/submitFlow.js TTL/clearFlow', '原键只在内存，30 分钟或退出重进会丢；不能证明所有未明动作跨会话仍防重', '按动作权威业务键逐个验，不擅自持久化敏感表单；没稳定业务键的须服务端意图恢复'],
      ['V14-P05', 'api actQTaskIndex / actQTodo', '基线无五组索引，旧待办源读失败被吞成空', '已新增只读 qTaskIndex、权限后计数、稳定游标、失败未知；d707/d708/d710/d712。qTodo 13 处捕获失败关闭，d711；辅助读函数和页面接入仍未全核'],
      ['V14-P06', 'api resolveBiz cs 重提链', '基线五跳截断、分叉重提、循环可错误解析', 'd704 已验六跳、32 跳边界、33 跳关闭、分叉和循环关闭；不任取一张'],
      ['V14-P07', 'utils/todonav.js _nav', '直接 navigateTo，不走 go.js 栈满降级；重复点击与恢复上下文需实测', '页面/客户端改法单列审核派代码；未验证'],
      ['V14-P08', 'intent TYPES / BIZ_PARENT', '只有 order/plan/cs/settle，寄存、审批申请等新对象未统一登记', '索引沿审核来源契约补入现有对象；深链客户端适配未实施，预付/回款/发票不虚构为独立业务对象'],
      ['V14-P09', 'utils/backToParent.js', '既有 d456 只验未 switchTab，实际可 navigateTo/redirectTo 别岗首页', 'd703 最终页面栈实证红两处；已写信审核派客户端最小修复；本快照未改客户端'],
      ['V14-P10', 'unitstock taskProjection', '主单 completed 可漏掉单内关闭/补拍待批', 'd712 已验补拍/关闭待批、单位隔离、同人禁止、版本闸；默认详情与业务状态机不改']]),
    '## 5.1 本轮索引补核',
    table(['编号', '问题', '处理和证据'], [
      ['V14-P11', '寄存差异的任务索引未沿用原报告人／历史身份禁止自复核、非零冻结与类型闸', 'd714 修前红五处、修后七项通过；只修投影，不改实际业务接口'],
      ['V14-P12', '核实件旧 open 字段可覆盖已办完的权威根；未知入库核对状态冒充完成', 'd715 修前红、修后通过；只读根状态投影，不补写旧件'],
      ['V14-P13', '新任务接口遗漏客户总入口白名单，客户岗位根本调不通', 'd717 客户实调用例发现并修复；同公司员工审批、主申请仅提交人、单位范围和身份失败关闭已验'],
      ['V14-P14', '新索引字段不能沿用旧字段登记豁免', 'd716 六角色×八字段显式登记，严格白名单；闻喜库不接新出口'],
      ['V14-P15', '辅助待办曾存在旧50上限和读取失败假空', 'd713 当前复跑通过；修前反证、整件全量结果分别看原文，不以日志命名代替证据']]),
    '## 6. 数量与验收边界',
    '注册页面 ' + pages.length + ' 个；岗位 ' + roles.length + ' 个；统一状态 ' + Object.keys(state.STATES).length + ' 个；业务状态格 ' + (kinds.length * roles.length * Object.keys(state.STATES).length) + ' 个。登记数量仅作分母，不是通过数量。',
    '服务端演练、本地页面栈演练、微信渲染、真机、云端分别登记。全量 runall 未跑完必须写“未取得结果”。本文件不能作上线放行凭据。'];
  let rev = ''; try { rev = fs.readFileSync(path.join(__dirname, 'v14ledger_revision.md'), 'utf8').replace(/\n+$/, ''); } catch (e) {}   // 两审后修订节：手写，放在旁文件里，生成时原样接在末尾
  return parts.join('\n\n') + '\n' + (rev ? '\n' + rev + '\n' : '');
}
if (require.main === module) {
  const target = path.join(root, 'docs/V1-4-路由角色状态台账-20261004.md');
  fs.writeFileSync(target, render());
  console.log('登记：页面=' + pages.length + '，状态格=' + kinds.length * roles.length * Object.keys(state.STATES).length + '；未宣布闭环');
}
module.exports = { render, pages, parents, roles, kinds };
