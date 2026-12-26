set -eu
mkdir -p dist/resources/app
rsync -a --exclude '.DS_Store' app/ dist/resources/app/
python3 - <<'PY'
from pathlib import Path
root=Path('dist')
with open('remove.nsh','w') as f:
 for x in sorted(root.rglob('*'),key=lambda i:-len(i.parts)):
  print(('RMDir' if x.is_dir() else 'Delete')+' "$INSTDIR'+chr(92)+str(x.relative_to(root)).replace('/',chr(92))+'"',file=f)
PY
NSISDIR="$PWD/nsis" nsis/mac/makensis -INPUTCHARSET UTF8 -V3 setup.nsi
