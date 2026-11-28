# 一次性：从系统楷体抽 市、楼 两字轮廓，存成 1000 单位方格里的 path（y 向下）
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import glob, json
p = glob.glob('/System/Library/AssetsV2/PreinstalledAssetsV2/InstallWithOs/com_apple_MobileAsset_Font7/*/AssetData/Kaiti.ttc')[0]
c = TTCollection(p)
out = {}
for font in c.fonts:
    nm = font['name'].getDebugName(4)
    cm = font.getBestCmap()
    if ord('市') in cm and ord('楼') in cm:
        upm = font['head'].unitsPerEm; gs = font.getGlyphSet()
        for ch in '市楼':
            pen = SVGPathPen(gs, ntos=lambda v: ('%.0f' % v))
            sc = 1000. / upm
            gs[cm[ord(ch)]].draw(TransformPen(pen, (sc, 0, 0, -sc, 0, 880)))
            out[ch] = pen.getCommands()
        print(nm, upm); break
json.dump(out, open('_glyphs.json', 'w'), ensure_ascii=False)
print({k: len(v) for k, v in out.items()})
