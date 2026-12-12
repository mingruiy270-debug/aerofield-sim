"""Package the current standalone game with Android SDK Build Tools. No Gradle or server."""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
mobile = root / 'mobile'
sdk = root / 'tmp/android-tools'
exe = '.exe' if os.name == 'nt' else ''
jdk = Path(os.environ.get('JAVA_HOME', sdk / 'jdk/jdk17.0.21_1')) / 'bin'
tools = Path(os.environ.get('AERO_BUILD_TOOLS', sdk / 'tools/android-15'))
platform = Path(os.environ.get('AERO_ANDROID_JAR', sdk / 'platform/android-35/android.jar'))
source = root / 'dist/index.html'
keys = root / 'local-android-key'
output = root / 'release/AeroField-Yang.apk'
store = keys / 'yang.p12'
password = keys / 'signing-password.txt'
alias = 'aerofield'

def run(*args, env=None):
    subprocess.run([str(x) for x in args], env=env, check=True)

def signing_environment():
    keys.mkdir(mode=0o700, exist_ok=True)
    if not store.exists() and not password.exists():
        with password.open('x', encoding='ascii') as f:
            f.write(secrets.token_urlsafe(36))
        password.chmod(0o600)
    if not password.exists():
        raise RuntimeError('Restore the signing password before building an update.')
    env = {**os.environ, 'AERO_STORE_PASS': password.read_text(encoding='ascii').strip()}
    if not store.exists():
        if output.exists():
            raise RuntimeError('Original signing key missing. Restore it before releasing an update.')
        run(jdk / ('keytool'+exe), '-genkeypair', '-keystore', store, '-storetype', 'PKCS12',
            '-alias', alias, '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
            '-dname', 'CN=Yang, O=Aero Field', '-storepass:env', 'AERO_STORE_PASS',
            '-keypass:env', 'AERO_STORE_PASS', '-noprompt', env=env)
    return env

def build(work):
    output.parent.mkdir(exist_ok=True)
    assets, res, classes, dex = (work/name for name in ('assets','res','classes','dex'))
    for d in (assets, res/'drawable-nodpi', classes, dex):
        d.mkdir(parents=True)
    shutil.copyfile(source, assets/'index.html')
    shutil.copyfile(mobile/'icons/field-512.png', res/'drawable-nodpi/launcher.png')
    java, aapt = jdk/('java'+exe), tools/('aapt2'+exe)
    apksigner = [java, '-jar', tools/'lib/apksigner.jar']
    run(aapt, 'compile', '--dir', res, '-o', work/'res.zip')
    # Keep aapt2's file inputs in a temporary directory for non-ASCII workspaces.
    shutil.copyfile(platform, work/'android.jar')
    shutil.copyfile(mobile/'android/AndroidManifest.xml', work/'AndroidManifest.xml')
    run(aapt, 'link', '-o', work/'app.apk', '-I', work/'android.jar', '--manifest',
        work/'AndroidManifest.xml', '-A', assets, work/'res.zip')
    run(jdk/('javac'+exe), '-encoding', 'UTF-8', '--release', '8', '-classpath', platform,
        '-d', classes, mobile/'android/MainActivity.java')
    run(java, '-cp', tools/'lib/d8.jar', 'com.android.tools.r8.D8', '--lib', platform,
        '--min-api', '26', '--output', dex, *classes.rglob('*.class'))
    with ZipFile(work/'app.apk', 'a', compression=ZIP_DEFLATED) as apk:
        apk.write(dex/'classes.dex', 'classes.dex')
    run(tools/('zipalign'+exe), '-f', '4', work/'app.apk', work/'aligned.apk')
    run(*apksigner, 'sign', '--ks', store, '--ks-key-alias', alias, '--ks-pass',
        'env:AERO_STORE_PASS', '--v4-signing-enabled', 'false', '--out', work/'signed.apk',
        work/'aligned.apk', env=signing_environment())
    run(*apksigner, 'verify', '--verbose', work/'signed.apk')
    run(tools/('zipalign'+exe), '-c', '4', work/'signed.apk')
    with ZipFile(work/'signed.apk') as apk:
        if apk.read('assets/index.html') != source.read_bytes():
            raise RuntimeError('Embedded HTML differs from dist/index.html')
    shutil.copyfile(work/'signed.apk', output)
    print('APK:', output, output.stat().st_size, 'bytes')

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='aerofield-') as tmp:
        build(Path(tmp))
