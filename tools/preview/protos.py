"""Make the function prototypes the Arduino builder would add to a sketch, so the .ino builds
as plain C++ on the PC. Usage: python protos.py sketch.ino > protos.h"""
import re, sys
src = open(sys.argv[1]).read()
out = [l for l in src.splitlines() if l.startswith('#include')]
pat = re.compile(r'^((?:static\s+)?(?:inline\s+)?(?:const\s+)?[A-Za-z_][\w:]*[\s\*&]+)([A-Za-z_]\w*)\s*\(([^;{}]*)\)\s*\{', re.M)
for m in pat.finditer(src):
    ret, name, args = m.group(1).strip(), m.group(2), ' '.join(m.group(3).split())
    if name in ('if', 'for', 'while', 'switch', 'return', 'setup', 'loop'): continue
    if ret.startswith('return') or ret.startswith('else'): continue
    out.append(f'{ret} {name}({args});')
print('\n'.join(out))
