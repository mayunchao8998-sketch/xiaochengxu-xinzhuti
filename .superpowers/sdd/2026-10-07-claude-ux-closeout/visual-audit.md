# 24–29 页剩余视觉缺口（只读代码复核）

## 10-08 修复更新

下述六处均已在隔离副本补入代码，d992/d974 验证通过：millstock 结构与lite、结果未明保留输入、invoice成功数格、saleinvoice按钮类未明、两提货外壳去lite高光。下文保留修前证据，不再作为未修项。真机逐页渲染未取得结果，不能据静态/桩测试宣称最终视觉验收完成。

本次只比规格、预览 HTML 与实际 WXML/WXSS/JS；没有控制 Mac、运行全量、读取 secret 或改产品代码。下面是能由当前源码直接确认的差异，不以旧演练断言作为证据。未列出不等于真机视觉已验证。

1. **建龙厂库存的新版结构未落入代码。** `docs/设计/逐页规格-20261002/25-millstock.md` 的参照与结构要求深玻璃标题块、列名只在卡头一次、三列数字右对齐。实际 `miniprogram/pages/millstock/index.wxml:5` 的 hero 仍是裸标题；`:43` 卡头只有品类，`:48–50` 每一规格又重复厂内 400E／厂内 500E／太原。`index.wxss:10` hero 无深玻璃底，`:57` row 后仍纵向排数字。改法：只调整标题承载面、将三列列名上提品类卡头、规格行改为左规格右三格，数值与权限不变。注意：progress.md 仍把 millstock 记为冻结，主代理需按本轮用户范围判断是否可实施。

2. **建龙厂库存的 lite 两帧没有接入。** 同规格要求主页与核对页纯色、无模糊/高光/阴影。实际 `millstock/index.wxml:1` 只有 page，无 lite 根类；`index.js:15–21` 无 lite 数据，`:35` onLoad 也不检测；`index.wxss:44` 内容卡仍开启 blur，整份文件无 lite 规则。改法：接既有 board4.lite()，根类绑定 lite，覆盖 hero/card/occard/输入/半屏的实色与无阴影末态，不改数据路径。

3. **建龙厂库存结果未明仍只出红字。** 同规格待审核定第 1 条与结果未明帧要求 `alert('',e,{form:true})` 共用三条出路。实际 `millstock/index.js:131` 与 `:230` catch 只 setData impErr/ocrErr；`submitFlow()` 自身只向调用方抛 unknown（自动 alert 只存在于另一入口 settleFlow，`utils/submitFlow.js:174`）。改法：unknown 接共用 alert 的 form:true，保留输入及忙态收尾，普通业务错误继续原位显示。

4. **发票对账核销成功仍为双数字串。** `26-invoice.md` 明确数字一律数格；`miniprogram/pages/invoice/index.wxml:114` 仍是 `{{applied.cars}} 张采购已对建龙票 · 含税 ¥{{applied.amountText}}`。改法：成功结果卡拆「采购已对建龙票」张数与「含税」金额两格，保留 nothing/already 分支原文，不改核销逻辑。

5. **销项发票回填结果未明误用表单标题。** `24-saleinvoice.md` 明确回填属按钮类，不加「填的内容都还在」。实际 `miniprogram/pages/saleinvoice/index.js:140` fail() 对 unknown 传 form:true，而回填 catch `:246` 也进 fail()。改法：回填 unknown 用共用默认按钮口径；本页不存在需要 form:true 的本地输入提交，可移除此参数，保留三条出路。

6. **提货两外壳 lite 仍保留深头高光层。** `28-planexport.md`/`28-pickup-tool.md` lite 要求无高光/阴影。实际两份 `index.wxss:419`（附近） `.bp-hd::before` 是渐变高光层，而 `:435` lite 只覆盖头部背景及 box-shadow，没有隐藏伪元素；app.wxss 也没有对应 bp-hd lite 覆盖。改法：两外壳同步加 `.lite .bp-hd::before{display:none}`，应同步生成源/现有生成流程，避免后续生成漂移。

29 号入口已在 `pages/list/index.wxml:185` 与 `index.js:291/:438` 接入；谓词含 boss 与 scopeTag，未发现该入口的确认缺口。其余本轮查过的页面未列出确证差异；没有将规格中的「待代码核」全部机械视为缺口。
