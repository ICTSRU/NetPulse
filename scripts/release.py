#!/usr/bin/env python3
"""Version & release helper — نبض الشبكة SRU NetPulse (ICTSRU/NetPulse)

  python scripts/release.py current                 -> current version (from backend/Code.gs)
  python scripts/release.py bump [--notes-file F]   -> next version (x.9 -> (x+1).0); updates every version mark + CHANGELOG
  python scripts/release.py ensure-changelog [--notes-file F]  -> adds a CHANGELOG entry for the current version if missing
  python scripts/release.py notes VERSION           -> prints the CHANGELOG section of VERSION
  python scripts/release.py package                 -> dist/SRU-NetPulse-vX.Y.zip containing folder SRU-NetPulse-vX.Y/
"""
import datetime, os, re, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEADER = '# Changelog — SRU NetPulse\n\n'
# file -> list of (regex, replacement template)
MARKS = {
    'backend/Code.gs': [(r"VERSION: '\d+\.\d' \}", "VERSION: '{v}' }}"),
                        (r'Version: \d+\.\d  \(\d{4}-\d\d-\d\d\)', 'Version: {v}  ({d})')],
    'index.html': [(r"VERSION: '\d+\.\d'", "VERSION: '{v}'"), (r'Frontend v\d+\.\d', 'Frontend v{v}')],
    'privacy.html': [(r'· v\d+\.\d</footer>', '· v{v}</footer>')],
    'README.md': [(r'SRU NetPulse · v\d+\.\d', 'SRU NetPulse · v{v}')],
}


def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
def wr(p, s): open(os.path.join(ROOT, p), 'w', encoding='utf-8').write(s)


def current():
    m = re.search(r"VERSION: '(\d+)\.(\d)' \}", rd('backend/Code.gs'))
    if not m: sys.exit('VERSION not found in backend/Code.gs')
    return m.group(1) + '.' + m.group(2)


def nxt(v):
    a, b = map(int, v.split('.'))
    return f'{a + 1}.0' if b == 9 else f'{a}.{b + 1}'


def read_notes(argv):
    if '--notes-file' in argv:
        f = argv[argv.index('--notes-file') + 1]
        if os.path.exists(f):
            lines = [l.strip() for l in open(f, encoding='utf-8') if l.strip()]
            return [l if l.startswith('-') else '- ' + l for l in lines]
    return []


def add_changelog(v, notes):
    s = rd('CHANGELOG.md')
    if re.search(r'^## v' + re.escape(v) + r'\b', s, re.M): return False
    entry = f'## v{v} — {datetime.date.today().isoformat()}\n' + '\n'.join(notes or ['- تحديث تلقائي.']) + '\n\n'
    s = s.replace(HEADER, HEADER + entry, 1) if s.startswith(HEADER) else HEADER + entry + s
    wr('CHANGELOG.md', s)
    return True


def bump(argv):
    new = nxt(current()); d = datetime.date.today().isoformat()
    for p, rules in MARKS.items():
        if os.path.exists(os.path.join(ROOT, p)):
            s = rd(p)
            for rx, tpl in rules: s = re.sub(rx, tpl.format(v=new, d=d), s)
            wr(p, s)
    add_changelog(new, read_notes(argv))
    print(new)


def notes(v):
    s = rd('CHANGELOG.md')
    m = re.search(r'^## v' + re.escape(v) + r'\b.*?$(.*?)(?=^## v|\Z)', s, re.M | re.S)
    print((m.group(1).strip() if m else '') or f'Release v{v}')


def package():
    v = current(); out = os.path.join(ROOT, 'dist'); os.makedirs(out, exist_ok=True)
    name = f'SRU-NetPulse-v{v}'
    zp = os.path.join(out, name + '.zip')
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        for base, dirs, files in os.walk(ROOT):
            dirs[:] = [d for d in dirs if d not in ('.git', 'dist', 'node_modules', '.github')]
            for f in files:
                if f in ('.clasp.json', '.clasprc.json', '_demo.html'): continue
                full = os.path.join(base, f)
                z.write(full, os.path.join(name, os.path.relpath(full, ROOT)))
    print(zp)


if __name__ == '__main__':
    a = sys.argv[1:]
    cmd = a[0] if a else 'current'
    if cmd == 'current': print(current())
    elif cmd == 'bump': bump(a)
    elif cmd == 'ensure-changelog': print('added' if add_changelog(current(), read_notes(a)) else 'exists')
    elif cmd == 'notes': notes(a[1])
    elif cmd == 'package': package()
    else: sys.exit(__doc__)
