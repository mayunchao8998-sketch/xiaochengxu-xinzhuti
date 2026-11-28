# 全项目跳转体检（马超 2026-09-13：「检查其他地方有没有这种问题」）
# 查四类静默失败：
#   ① 跳到 app.json 里没有的页面        → 点了毫无反应
#   ② 对 tabBar 页用 navigateTo          → 微信直接忽略，点了毫无反应
#   ③ 对非 tabBar 页用 switchTab         → 同上（杨晓锋卡在启动页就是这条）
#   ④ switchTab 带参数                   → 参数被丢掉，页面拿不到
import re, os, json, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'miniprogram')
app = json.load(open(os.path.join(ROOT, 'app.json'), encoding='utf8'))
PAGES = set(app.get('pages', [])) | set(sp['root'].strip('/') + '/' + p for sp in (app.get('subpackages') or app.get('subPackages') or []) for p in sp.get('pages', []))   # 含分包（09-28）
TABS  = set(x['pagePath'] for x in app.get('tabBar', {}).get('list', []))
bad = []
def scan(f):
    rel = os.path.relpath(f, ROOT)
    src = open(f, encoding='utf8').read()
    for m in re.finditer(r"wx\.(navigateTo|redirectTo|reLaunch|switchTab)\(\{\s*url:\s*'([^']+)'(\s*\+)?", src):
        how, url, cont = m.group(1), m.group(2), m.group(3)
        line = src[:m.start()].count('\n') + 1
        if cont: continue          # '/pages/x/index?id=' + id 这类拼接，地址在运行时才定，静态查不了
        page = url.lstrip('/').split('?')[0]
        where = '%s:%d' % (rel, line)
        if page not in PAGES:
            bad.append(('页面不存在', where, how + ' → ' + url)); continue
        if how == 'switchTab':
            if page not in TABS: bad.append(('页签页才能 switchTab', where, url))
            if '?' in url:       bad.append(('switchTab 带参数会被丢掉', where, url))
        elif how in ('navigateTo', 'redirectTo') and page in TABS:
            bad.append((how + ' 打不开页签页', where, url))
# 按钮绑了不存在的方法 = 点了毫无反应
def scan_bind(page):
    js = os.path.join(ROOT, page + '.js'); wxml = os.path.join(ROOT, page + '.wxml')
    if not (os.path.exists(js) and os.path.exists(wxml)): return
    src = open(js, encoding='utf8').read(); mk = open(wxml, encoding='utf8').read()
    for m in re.finditer(r'(?:bind|catch)(?:tap|change|input|confirm|blur|focus|longpress|load|error|scrolltolower)="([A-Za-z_][\w]*)"', mk):
        fn = m.group(1)
        if not re.search(r'(^|\s)' + fn + r'\s*[:(]', src):
            bad.append(('按钮绑的方法不存在', page + '.wxml', fn))
for p0 in PAGES: scan_bind(p0)

for base, _, files in os.walk(ROOT):
    if 'node_modules' in base: continue
    for fn in files:
        if fn.endswith('.js'): scan(os.path.join(base, fn))
if bad:
    for kind, where, what in bad: print('[%s] %s  %s' % (kind, where, what))
print('---- 跳转体检：%d 处 ----' % len(bad))
sys.exit(1 if bad else 0)
