"""Pack the validated bundle including executable modes."""
from pathlib import Path
import sys, zipfile, hashlib
bundle=Path(sys.argv[1])
platform=sys.argv[2]
arch={'Windows':'x64','Linux':'x64','macOS':'arm64-x86_64'}[platform]
out=Path(f'analogBEAST-0.1.1-{platform}-{arch}.zip')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
    for f in bundle.rglob('*'):
        if f.is_file(): z.write(f,f.relative_to(bundle.parent))
    for f in ['LICENSE','README.md','sdk/LICENSE.txt',*Path('web/fonts').glob('*.LICENSE')]:
        z.write(f)
    if platform=='Windows':
        for f in Path('deps/Microsoft.Web.WebView2').glob('*'):
            if f.name.lower().startswith(('license','notice','thirdparty')) and f.is_file(): z.write(f,'WebView2/'+f.name)
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    assert any('analogBEAST.vst3/Contents/' in name for name in z.namelist())
print(out,hashlib.sha256(out.read_bytes()).hexdigest())
