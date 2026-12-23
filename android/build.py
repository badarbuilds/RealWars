"""Build a locally signed test APK from the current web bundle without Gradle."""
import argparse
import hashlib
import urllib.request
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUTPUT = ROOT / "dist" / "RealWars.apk"


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def google_artifact(path, sha256):
    """Pin both downloaded and pre-cached Google Maven dependencies."""
    cache = Path.home() / ".android" / "realwars-cache"
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / Path(path).name
    if target.exists():
        data = target.read_bytes()
    else:
        print("Downloading", path)
        url = "https://dl.google.com/dl/android/maven2/" + path
        with urllib.request.urlopen(url, timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        raise ValueError(f"Unexpected SHA-256 for {path}. Check the cache at {target}.")
    if not target.exists():
        target.write_bytes(data)
    return target


def package(platform, tools, key, ecj, work):
    java = "java"
    exe = ".exe" if os.name == "nt" else ""
    aapt = tools / ("aapt2" + exe)
    align = tools / ("zipalign" + exe)
    signer = [java, "-jar", tools / "lib/apksigner.jar"]
    # ARCore SDK use is subject to https://developers.google.com/ar/develop/terms
    arcore = google_artifact(
        "com/google/ar/core/1.46.0/core-1.46.0.aar",
        "c4eac78a54a3b23aa03e87a8c0ac5c69027df735b155316cbfd72fe2f5c899ea",
    )
    annotations = google_artifact(
        "androidx/annotation/annotation/1.3.0/annotation-1.3.0.jar",
        "97dc45afefe3a1e421da42b8b6e9f90491477c45fc6178203e3a5e8a05ee8553",
    )
    sdk = work / "arcore"
    with zipfile.ZipFile(arcore) as aar:
        aar.extractall(sdk)
    libraries = [sdk / "classes.jar", annotations]
    unsigned, aligned = work / "unsigned.apk", work / "aligned.apk"
    resources, ar_resources = work / "resources.zip", work / "ar-resources.zip"
    generated = work / "generated"
    generated.mkdir()
    run(aapt, "compile", "--dir", HERE / "res", "-o", resources)
    run(aapt, "compile", "--dir", sdk / "res", "-o", ar_resources)
    run(aapt, "link", "-I", platform, "--manifest", HERE / "AndroidManifest.xml",
        "--java", generated, "--extra-packages", "com.google.ar.core",
        "-o", unsigned, resources, ar_resources)

    sources = sorted(HERE.glob("*.java")) + sorted(generated.rglob("*.java"))
    classes, dex = work / "classes", work / "dex"
    classes.mkdir()
    dex.mkdir()
    compiler = [java, "-jar", ecj] if ecj else ["javac"]
    run(*compiler, "-source", "8", "-target", "8", "-encoding", "UTF-8",
        "-bootclasspath", os.pathsep.join([str(platform), str(tools / "core-lambda-stubs.jar")]),
        "-classpath", os.pathsep.join(map(str, libraries)), "-d", classes, *sources)
    run(java, "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8",
        "--min-api", "26", "--lib", platform, "--output", dex,
        *sorted(classes.rglob("*.class")), *libraries)
    with zipfile.ZipFile(unsigned, "a", zipfile.ZIP_DEFLATED) as apk:
        apk.write(dex / "classes.dex", "classes.dex")
        for so in sorted((sdk / "jni").glob("*/*.so")):
            apk.write(so, "lib/" + so.relative_to(sdk / "jni").as_posix(), zipfile.ZIP_STORED)
        for f in ["index.html", "bundle.js", "THREE-LICENSE.txt", "APACHE-LICENSE.txt", "MODEL-CREDITS.md"]:
            apk.write(ROOT / f, "assets/" + f)
        public = ROOT / "public"
        for item in sorted(public.rglob("*")):
            if item.is_file():
                path = item.relative_to(public).as_posix()
                if not item.resolve().is_relative_to(public.resolve()) or "assets/" + path in apk.namelist():
                    raise ValueError("Unsafe or duplicate public path: " + path)
                apk.write(item, "assets/" + path)
    run(align, "-f", "-P", "16", "4", unsigned, aligned)
    if not key.exists():
        key.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        run("keytool", "-genkeypair", "-keystore", key, "-alias", "realwars-test",
            "-dname", "CN=RealWars Test Build", "-keyalg", "RSA", "-keysize", "3072",
            "-validity", "10000", "-storepass", "android", "-keypass", "android")
        key.chmod(0o600)
    signed = work / "RealWars.apk"
    run(*signer, "sign", "--ks", key, "--ks-key-alias", "realwars-test",
        "--ks-pass", "pass:android", "--v4-signing-enabled", "false", "--out", signed, aligned)
    run(*signer, "verify", "--verbose", signed)
    run(align, "-c", "-P", "16", "4", signed)
    OUTPUT.parent.mkdir(exist_ok=True)
    shutil.copyfile(signed, OUTPUT)
    print("Verified test APK:", OUTPUT)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, default=os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT"))
    parser.add_argument("--platform", type=Path, help="Path to android.jar")
    parser.add_argument("--tools", type=Path, help="Android build-tools directory")
    parser.add_argument("--ecj", type=Path, help="Optional Eclipse compiler JAR instead of javac")
    parser.add_argument("--key", type=Path, default=Path.home() / ".android/realwars-test.p12")
    args = parser.parse_args()
    if not args.sdk and not (args.platform and args.tools):
        parser.error("Set ANDROID_HOME, pass --sdk, or specify --platform and --tools.")
    with tempfile.TemporaryDirectory() as folder:
        package(args.platform or args.sdk / "platforms/android-35/android.jar",
                args.tools or args.sdk / "build-tools/35.0.0", args.key, args.ecj, Path(folder))
