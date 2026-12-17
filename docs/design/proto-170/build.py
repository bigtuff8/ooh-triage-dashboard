"""Assemble the OOHDASH-170 design prototype from the REAL captured OOH page (fixture mode).
Usage: python build.py <captured.html> <styles.css> <proto.js> <out.html>"""
import re, sys

cap, css, js, out = sys.argv[1:5]
s = open(cap, encoding='utf8').read()
css_txt = open(css, encoding='utf8').read()
js_txt = open(js, encoding='utf8').read()

# 1. strip the app scripts, inline the real stylesheet
s = re.sub(r'<script[^>]*></script>\s*', '', s)
s = re.sub(r'<link rel="stylesheet"[^>]*>', '<style>\n' + css_txt + '\n</style>', s)
# 2. remove the fixture-only kill banner
s = re.sub(r'<div class="banner kill"[^>]*>.*?</div>', '', s, flags=re.S)
# 3. fictional site + operator (never real staff names)
s = s.replace('OOHDASH-140 Tuya Fixture Site', 'The Coach &amp; Horses').replace('8888', '6402')
s = s.replace('Greene King · Test Street, Test Town', 'Greene King · Farmhouse Inns · Station Road, Ashby')
s = s.replace('v1.7.9 · fixture data', 'v1.8.0 · design prototype')
s = s.replace('>TH<', '>AM<').replace('Test Handler', 'Alex Morgan')
s = s.replace('<title>OOH Dashboard — Lighthouse out-of-hours support</title>',
              '<title>OOHDASH-170 design prototype: turn all kitchen equipment on or off</title>')
# 4. after the build, kitchen equipment is switchable from here
s = s.replace('<span>Kitchen equipment</span><span class="tag grey">Monitored only</span>',
              '<span>Kitchen equipment</span><span class="tag green">Controllable from here</span>')
# 5. tiles: wire the two kitchen tiles to the prototype, add the NEW tile after Kitchen equipment
s = s.replace('onclick="startTileFlow(\'kitchen\')"', 'onclick="P170.start(\'kitchen\')"')
new_tile = ('<div class="tile p170-newtile" data-testid="tile-kitchen-all-off" onclick="P170.start(\'allOff\')">'
            '<div class="tt">🔌 My kitchen equipment is all off <span class="p170-new">NEW</span></div>'
            '<div class="td">Everything is off; the customer wants it back on</div></div>')
s = s.replace('Fryers, grills, glasswashers off / turning off</div></div>',
              'Fryers, grills, glasswashers off / turning off</div></div>' + new_tile, 1)
s = re.sub(r'onclick="startTileFlow\(\'[a-z]+\'\)"', 'onclick="return false"', s)
# 6. mount points: the tiles card + a slot for the flow panel in the real left column
s = s.replace('<div class="card">\n   \n   <h3>What is the customer reporting?</h3>',
              '<div id="p170-slot"></div><div class="card" id="p170-tilescard">\n   \n   <h3>What is the customer reporting?</h3>', 1)
assert 'p170-tilescard' in s, 'mount point not found'
# 7. prototype control bar (fixed, collapsible; sidebar/topbar offset by --proto-h)
bar_css = '''
:root{--proto-h:46px}
body{padding-top:var(--proto-h)}
.sidebar{top:var(--proto-h)}
.topbar{top:var(--proto-h)}
#p170-bar{position:fixed;top:0;left:0;right:0;height:var(--proto-h);z-index:100;background:#312E81;color:#fff;display:flex;align-items:center;gap:12px;padding:0 16px;font-size:13px}
#p170-bar select{font-size:13px;padding:4px 6px;border-radius:6px;max-width:440px}
#p170-bar button{font-size:12.5px;padding:4px 10px;border-radius:6px;border:1px solid #A5B4FC;background:#4338CA;color:#fff}
body.p170-collapsed{--proto-h:8px}
body.p170-collapsed #p170-bar > *:not(#p170-collapse){display:none}
body.p170-collapsed #p170-collapse{display:block;position:absolute;right:8px;top:0;height:8px;padding:0 10px;font-size:0}
.p170-new{display:inline-block;background:#594AE2;color:#fff;font-size:10px;font-weight:700;border-radius:4px;padding:0 5px;margin-left:4px;vertical-align:middle;line-height:16px}
.p170-newtile{border-color:#A5B4FC;background:#F5F3FF}
.p170-list{border:1px solid var(--border);border-radius:var(--radius-md);padding:10px 12px;margin:10px 0;background:#fff}
.p170-list-h{font-size:12px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}
.p170-row{display:grid;grid-template-columns:150px 120px 1fr;gap:8px;align-items:center;padding:4px 0;border-top:1px solid #F1F5F9;font-size:13.5px}
.p170-row:first-of-type{border-top:none}
.p170-why{color:var(--text-secondary);font-size:13px}
.p170-res{padding:3px 0;font-size:14px}
.p170-ic{display:inline-block;width:24px}
'''
s = s.replace('</style>', bar_css + '</style>', 1)
bar = ('<div id="p170-bar"><b>OOHDASH-170 design prototype</b><span>Scenario:</span><select id="p170-scen"></select>'
       '<button onclick="P170.pickScen()">Start scenario</button><button onclick="P170.home()">Back to the site</button>'
       '<span style="opacity:.8">Real OOH page, fixture capture. Fictional site and tickets. Nothing is sent.</span>'
       '<button id="p170-collapse" style="margin-left:auto">Hide bar</button></div>')
s = s.replace('<body>', '<body>\n' + bar, 1)
s = s.replace('</body>', '<script>\n' + js_txt + '\n</script>\n</body>', 1)
if not s.lstrip().lower().startswith('<!doctype'):
    s = '<!DOCTYPE html>\n' + s
open(out, 'w', encoding='utf8').write(s)
print('wrote', out, len(s))
