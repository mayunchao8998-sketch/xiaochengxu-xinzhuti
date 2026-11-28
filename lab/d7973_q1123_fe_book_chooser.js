// -*- coding: utf-8 -*-
// 演练 d7973 · 问1123 前端（收发存、流水台账导出、装订导出加「账」分段；提货页卡、任务中心行带账标）。
// 每条：断言照预览写；反证＝内存里把被测文本改回旧样子，同一断言必须变红（本仓不动）。
const { rd, ok, done } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const nm = x => x.replace(/>\s+</g, '><').replace(/\n\s*/g, ' ');
const path = require('path'), root = path.join(__dirname, '..', 'miniprogram');
const BU = require(path.join(root, 'utils/bookunits.js')), OU = require(path.join(root, 'utils/orgunits.js'));

// 一、pickItems：按 booksFor 收窄，单账不出
const lab = me => BU.pickItems(me).map(x => x.label).join('／');
const top = OU.TOP_UNIT;
t('运维＝自营／集采／本部', s => lab({ role: 'admin' }) === s, '自营／集采／本部', s => s.replace('集采', '集彩'));
ok(lab({ role: 'keeper', orgUnit: '' }) === '自营／集采／本部', '没填单位库管＝三段');
ok(lab({ role: 'keeper', orgUnit: '贸易分公司' }) === '自营／本部', '贸易库管＝只两段（自营／本部）');
ok(lab({ role: 'keeper', orgUnit: '集采分公司' }) === '' && BU.pickItems({ role: 'keeper', orgUnit: '集采分公司' }).length === 0, '集采库管＝单账，不出分段');
ok(BU.pickItems({ role: 'keeper', orgUnit: top }).length === 0, '本部库管＝单账，不出分段');
const adm = BU.pickItems({ role: 'admin' });
ok(adm[0].unit === '山晋自营' && adm[0].book === 'self' && adm[1].unit === BU.CS && adm[2].book === BU.HQ, 'unit 对 export 的 event.unit、book 对 api 的 e.book');
t('pickItems 单账返回空（不画分段、不传 unit）', s => /ks\.length < 2\) return \[\]/.test(s), rd('utils/bookunits.js'), s => s.replace('ks.length < 2', 'ks.length < 0'));

// 二、各页接线
const P = n => rd('pages/' + n);
t('sfc：注册 unitseg', s => /"unitseg"/.test(s), P('sfc/index.json'), s => s.replace('unitseg', 'xx'));
t('sfc 页顶不放账分段（问1123fe 退回二 C：预览里分段只在半屏内，页顶无依据）', s => !/<unitseg /.test(s), P('sfc/index.wxml'), s => s + '<unitseg items="{{bookItems}}" />');
t('binder 页内、收发存半屏、导出半屏都没有账分段（问1300-12：账只跟看板 curbook，页顶 bookbar 统一条除外）', s => s.indexOf('<unitseg ') < 0, P('binder/index.wxml'), s => s.replace('<view class="v9 page {{lite ? \'lite\' : \'\'}} {{mo}}">', '<view class="v9 page {{lite ? \'lite\' : \'\'}} {{mo}}"><unitseg items="{{bookItems}}" />'));
t('问1123-10 导出半屏：两个导出钮先开半屏（openBk），半屏里「导出」才真导出（exportBook），标题按本', s => /bindtap="openBk"/.test(s) && (s.match(/bindtap="openBk"/g) || []).length === 2 && !/data-book="(out|pickup)" bindtap="exportBook"/.test(s) && /title="\{\{bkBook === 'pickup' \? '导出提货单清单' : '导出出库单清单'\}\}"/.test(s) && /data-book="\{\{bkBook\}\}" bindtap="exportBook"/.test(s), P('binder/index.wxml'), s => s.replace(/bindtap="openBk"/g, 'bindtap="exportBook"'));
t('问1123fe 退回二 A：任务中心优先块账标右距 16rpx', s => /\.pri \.bl-ip\{margin-right:16rpx;\}/.test(s), P('taskcenter/index.wxss'), s => s.replace('.pri .bl-ip{margin-right:16rpx;}', ''));
t('问1123fe 退回二 D → 问1192 改定：流水／台账页分段条上下各 16', s => /\.lbook\{margin:16rpx 0;\}/.test(s) && !/margin:16rpx 0 8rpx/.test(s.match(/\.lbook\{[^}]*\}/)[0]), rd('pages/list/index.wxss'), s => s.replace('.lbook{margin:16rpx 0;}', '.lbook{margin:0 0 16rpx;}'));
t('sfc：导出多账才带 unit', s => /Object\.assign\(\{ type: 'sfc', start: this\.data\.start, end: this\.data\.end \}, this\._ub\(\)\)/.test(s) && /bookItems\.length > 1 && it \? \{ unit: it\.unit \}/.test(s), P('sfc/index.js'), s => s.replace('this._ub()', '{}'));
const bj = P('binder/index.js'), bw = nm(P('binder/index.wxml'));
t('binder：页内无账分段', s => (s.match(/<unitseg /g) || []).length === 0, bw, s => s + '<unitseg items="{{bookItems}}" />');
t('binder：收发存导出带 unit', s => /type: 'sfc', start: this\.data\.sfcStart, end: this\.data\.sfcEnd \}, this\._ub\(\)/.test(s), bj, s => s.replace("sfcEnd }, this._ub()", "sfcEnd }, {}"));
t('binder：装订导出带 unit（book 仍是出库／提货）', s => /type: 'binder', ym: this\.data\.ym, start: this\.data\.bkStart, end: this\.data\.bkEnd, book: book \}, this\._ub\(\)/.test(s), bj, s => s.replace("book: book }, this._ub()", "book: book }, {}"));
t('binder：读与标记按所点账（book）', s => /call\('qBinder', Object\.assign\(\{ ym: this\.data\.ym \}, this\._bk\(\)\)\)/.test(s) && /submitFlow\('markBinder', Object\.assign\([^)]*this\._bk\(\)\)/.test(s) && /submitFlow\('unmarkBinder', Object\.assign\([^)]*this\._bk\(\)\)/.test(s), bj, s => s.replace("call('qBinder', Object.assign({ ym: this.data.ym }, this._bk()))", "call('qBinder', { ym: this.data.ym })"));
t('binder：账只跟 curbook（无 onBookPick）、onBookChange 选后重读', s => !/onBookPick/.test(s) && /onBookChange\(e\) \{[^\n]*this\.load\(\)/.test(s), bj, s => s + '\n  onBookPick(e) { this.setData({ bookIdx: 1 }); },');
const lj = P('list/index.js');
t('list：导出半屏不另给账分段（问1300-11：导出跟看板当前账）', s => !/<unitseg /.test(s) && !/expBooks/.test(s), nm(P('list/index.wxml')), s => s.replace('<view class="er" bindtap="expDoc">', '<unitseg class="ubk" wx:if="{{expBooks.length > 1}}" items="{{expBooks}}" /><view class="er" bindtap="expDoc">'));
t('list：导出带看板当前账（流水、台账同走 exportNow）', s => /_exUnit\(\) \{ const bk = this\._bk\(\)\.book; if \(bk\) return bk;/.test(s) && /exportNow\(\) \{[\s\S]*?const u = this\._exUnit\(\); if \(u\) ex\.unit = u;[\s\S]*?exportXls\(ex\);/.test(s) && !/expBooks|onExpBook/.test(s), lj, s => s.replace('if (bk) return bk;', 'if (bk) return \'\';'));   // 问1305-03：账本取法收进 _exUnit，exportNow 与按日导单共用

// 三、账标：提货页卡、任务中心行；自营不带
t('提货页：待提货后挂账标', s => /<text class="bp-st">\{\{p\.stage\.t\}\}<\/text><text class="bl-ip" wx:if="\{\{p\.bk\}\}">\{\{p\.bk\}\}<\/text>/.test(s), P('planexport/index.wxml'), s => s.replace('wx:if="{{p.bk}}"', 'wx:if="{{false}}"'));
t('提货页：bk 取 SHORT[stockOwner]，自营空', s => /bk: require\('\.\.\/\.\.\/utils\/bookunits\.js'\)\.SHORT\[String\(p\.stockOwner \|\| ''\)\] \|\| ''/.test(s), P('planexport/index.js'), s => s.replace('SHORT[', 'SHORTx['));
t('任务中心：优先块与卡片客户名后带账标', s => (s.match(/class="bl-ip" wx:if="\{\{item\.bk\}\}"/g) || []).length >= 3, P('taskcenter/index.wxml'), s => s.replace(/wx:if="\{\{item\.bk\}\}"/g, 'wx:if="{{false}}"'));
t('任务中心：bk 取 SHORT[stockOwner]', s => /bk: require\('\.\.\/\.\.\/utils\/bookunits\.js'\)\.SHORT\[String\(r\.stockOwner \|\| ''\)\] \|\| ''/.test(s) && /bk: it\.bk \|\| ''/.test(s), P('taskcenter/index.js'), s => s.replace("bk: it.bk || ''", ''));
t('任务行下发 stockOwner（只读显示字段）', s => /rev: Number\(doc\.rev\) \|\| 0, stockOwner: me\.role === 'guest' \? '' : String\(doc\.stockOwner \|\| ''\)/.test(s), rd('../cloudfunctions/api/index.js'), s => s.replace("stockOwner: me.role === 'guest' ? '' : String(doc.stockOwner || ''), ", ''));
['planexport', 'taskcenter'].forEach(n => t(n + '：账标样式有定义', s => /\.bl-ip\{/.test(s), P(n + '/index.wxss'), s => s.replace(/\.bl-ip\{/g, '.zz{')));
done('d7973');
