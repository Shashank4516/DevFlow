"""Reads the drawings as JSON (see build.mjs) and writes them as a colour font (COLR/CPAL)."""
import json
import sys

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

UNITS = 1000
ADVANCE = 1400
# 48 drawing units become 1.25em, centred on the height of capital letters.
SCALE = 1250 / 48
LEFT = (ADVANCE - 1250) / 2
TOP = 350 + 625


def draw(paths):
    pen = TTGlyphPen(None)
    flipped = TransformPen(Cu2QuPen(pen, max_err=1.0), (SCALE, 0, 0, -SCALE, LEFT, TOP))
    for path in paths:
        parse_path(path, flipped)
    return pen.glyph()


emoji = json.load(sys.stdin)
glyphs = {".notdef": TTGlyphPen(None).glyph()}
cmap, layers, colors = {}, {}, []
for item in emoji:
    code = ord(item["char"])
    base = f"u{code:X}"
    cmap[code] = base
    # What a browser without colour fonts shows: the outline of the bot.
    glyphs[base] = draw([layer["d"] for layer in item["layers"][:1]])
    merged = []
    for layer in item["layers"]:
        if merged and merged[-1][0] == layer["fill"]:
            merged[-1][1].append(layer["d"])
        else:
            merged.append((layer["fill"], [layer["d"]]))
    layers[base] = []
    for i, (fill, paths) in enumerate(merged):
        if fill not in colors:
            colors.append(fill)
        glyphs[f"{base}.{i}"] = draw(paths)
        layers[base].append((f"{base}.{i}", colors.index(fill)))

font = FontBuilder(UNITS, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({name: (ADVANCE, font.font["glyf"][name].xMin if glyph.numberOfContours else 0) for name, glyph in glyphs.items()})
font.setupHorizontalHeader(ascent=950, descent=-250)
font.setupNameTable({"familyName": "DevFlow Bots", "styleName": "Regular"})
font.setupOS2(sTypoAscender=950, sTypoDescender=-250, usWinAscent=950, usWinDescent=250)
font.setupPost()
font.font["COLR"] = buildCOLR(layers, version=0)
font.font["CPAL"] = buildCPAL([[tuple(int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,) for c in colors]])
font.font.flavor = "woff2"
font.save(sys.argv[1])
print(f"{len(emoji)} emoji, {len(colors)} colours ->", sys.argv[1])
print("unicode-range:", ", ".join(f"U+{code:X}" for code in sorted(cmap)))
