# iOS and iPadOS 27 UI Kit 原文摘录（Figma 连接器读取，仅 Alert 一件）

日期：2026-09-29　来源：Figma 库「iOS and iPadOS 27」（库内组件路径 design_systems/iOS and iPadOS 27/components/Alert，库更新时间 2026-09-15）
读取方式：把组件导入用户的空白草稿后读属性，读完已删除实例。以下均为读到的值，未加推断。

## Alert（组件集，2 个变体：Button Layout=Side-by-Side / Stacked；默认变体宽 300、高 419）
- 外形：圆角 34。
- 材质分两层（组件内两个图层）：
  - 「Fill + Shadow」：白色填充 70% 不透明 ＋ 灰(#BFBFBF)10% 叠色；投影 模糊 48、y 偏移 8、黑 25%；另有 3 条 0.5～1.25 的线性加深细边（色值约 #DBDBDB）。
  - 「Glass Effect」：Figma 的 GLASS 效果，半径 16；三条内阴影（线性加深/线性减淡）；效果绑定的变量名：Liquid Glass/Opacity、Refraction、Frost - Medium、Splay - Medium and Large、Light Angle、Depth - Medium and Large、Dispersion。变量的具体数值本次未读到。
- 内部：标题 SF Pro Semibold 17、正文 SF Pro Regular 17，颜色变量 Labels/Primary；输入框背景圆角 26，填充变量 Fills/Secondary（约 #787880，16% 不透明）；单个输入框高 52。
- 按钮：高 48、圆角 100（胶囊）、宽 272；主按钮底色变量 Accents/Blue（#0088FF）、文字 Grays/White；次按钮底色 Fills/Secondary；「Destructive」文字红色 #FF383C；取消文字 Labels/Primary。
- 内边距：内容宽 272，外框 300，即左右各 14。

## 已确认能读到、但本次未读的组件（库内存在，带 componentKey）
Tab Bar - iPhone（971f4862d60ea7fb60429ff57f4e51dc42758f6a）、Tab Bar - iPhone Duo、Toolbar - Top - iPad、Text Field（40780a8428f474dbd66cff48d0aa7b8b91d2a969）、Status bar - iPhone 17 Pro、Accessory Bar 系列、Grouped Table Footer、Index Bar、Progress Bar 系列等。

## 未读到（不得当作已核）
颜色/字体/圆角/间距的变量表（变量与样式的搜索返回空，需在带实例的节点上读绑定值）；导航栏、列表、按钮独立组件、Sheet、Action Sheet 的数值；Liquid Glass 各变量的取值；「内容卡应用哪种材质」的原文规定（组件属性只显示 Alert 自己用了「白填充＋玻璃」，不是通用规定）。

## 状态
读取到一半被 Figma 连接器额度拦下（Starter 计划的调用次数上限）。额度恢复或升级后可继续；继续方案：按上面 componentKey 逐个导入并读，同样读完即删。

## 证据等级说明（Codex 复核后加注）
本文件是「项目记录的 UI Kit 读取结果」，无 Figma 导出/截图，**本次未独立复验**（Codex 与后续审核均未重新读取原节点）。其余 UI Kit 组件继续【未验】；Liquid Glass 变量名已读、数值未核。
