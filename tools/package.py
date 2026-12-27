"""Construit et relit le paquet Foundry avec la seule bibliothèque standard."""
import hashlib
import json
import posixpath
import re
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
MODULE = "last-horizon-worldbook"
REPO = "https://github.com/blendbastien/worldbook"
TARGET = ROOT / "build" / f"{MODULE}.zip"


def collect():
    files = {"module.json": (ROOT / "module.json").read_bytes()}
    for folder in ("app", "scripts", "styles"):
        for path in (ROOT / folder).rglob("*"):
            name = path.relative_to(ROOT)
            if path.is_symlink():
                raise ValueError(f"Lien symbolique interdit dans le paquet : {name}")
            if path.is_file() and not any(part.startswith(".") for part in name.parts):
                files[name.as_posix()] = path.read_bytes()
    return files


def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Clé JSON dupliquée : {key}")
        obj[key] = value
    return obj


def invalid_number(value):
    raise ValueError(f"Nombre JSON invalide : {value}")


def validate(files):
    data = {}
    for name, blob in files.items():
        if not name.endswith(".json"):
            continue
        try:
            data[name] = json.loads(blob.decode("utf-8"), object_pairs_hook=unique_keys, parse_constant=invalid_number)
        except ValueError as error:
            raise ValueError(f"{name} : {error}") from error
    manifest = data["module.json"]
    version = manifest["version"]
    if manifest["id"] != MODULE or not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Identifiant ou version de module incorrect")
    if manifest["url"] != REPO or manifest["manifest"] != f"{REPO}/releases/latest/download/module.json":
        raise ValueError("Adresse du manifeste incorrecte")
    if manifest["download"] != f"{REPO}/releases/download/v{version}/{TARGET.name}":
        raise ValueError("Le téléchargement doit viser le ZIP de cette version")

    def check(ref, origin="module.json"):
        url = urlsplit(ref)
        if url.scheme == "data" or ref.startswith("#"):
            return
        if url.scheme or url.netloc or not url.path:
            raise ValueError(f"Dépendance non locale : {ref}")
        path = posixpath.normpath(posixpath.join(posixpath.dirname(origin), url.path))
        if not files.get(path):
            raise ValueError(f"{origin} référence un fichier absent ou vide : {path}")
        if parse_qs(url.query).get("v", [version]) != [version]:
            raise ValueError(f"{origin} référence une ancienne version : {ref}")

    for ref in [*manifest["esmodules"], *manifest["styles"], "app/worldbook.html"]:
        check(ref)
    for name in ("worlds", "archives", "volume-1", "volume-2", "volume-3"):
        check(f"app/data/{name}.json")
    for world in data["app/data/worlds.json"]:
        check(f"app/art/{world}.webp")
    # Les chemins de l’iframe, des imports ES et des polices sont relatifs à leur fichier.
    patterns = {
        ".html": r"""(?:href|src)\s*=\s*["']([^"']+)["']""",
        ".js": r"""(?:from|import)\s*["'](\.[^"']+)["']""",
        ".css": r"""url\(\s*["']?([^)"'\s]+)""",
    }
    for name, blob in files.items():
        if name.endswith(".woff2"):
            check(name.removesuffix(".woff2") + "-OFL.txt")
        pattern = patterns.get(Path(name).suffix)
        if pattern:
            for ref in re.findall(pattern, blob.decode("utf-8")):
                check(ref, name)
    return version


def build(files):
    # Horodatage DOS fixe, ordre lexical, droits Unix constants. Les médias sont
    # déjà compressés. ZIP_STORED évite de dépendre de la version de zlib.
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name in sorted(files):
            entry = ZipInfo(f"{MODULE}/{name}", date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, files[name])
    with ZipFile(buffer) as archive:
        if archive.testzip() or archive.namelist() != [f"{MODULE}/{name}" for name in sorted(files)]:
            raise ValueError("Structure ou CRC du ZIP incorrect")
        for name, blob in files.items():
            if archive.read(f"{MODULE}/{name}") != blob:
                raise ValueError(f"Contenu du ZIP différent de la source : {name}")
    return buffer.getvalue()


if __name__ == "__main__":
    files = collect()
    version = validate(files)
    payload = build(files)
    TARGET.parent.mkdir(exist_ok=True)
    TARGET.write_bytes(payload)
    if TARGET.read_bytes() != payload:
        raise OSError("Échec de la relecture du ZIP")
    print(f"{TARGET.name} v{version} · {len(files)} fichiers · {len(payload)} octets")
    print(f"SHA-256 {hashlib.sha256(payload).hexdigest()}")
