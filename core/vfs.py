from __future__ import annotations

import json
import os
import shutil
import uuid
from pathlib import Path
from typing import Iterable

ROOT_NAMES = ("Sistema", "Documentos", "Imagens", "Musica", "Programas", "Temp", "Lixeira")
SYSTEM_NAMES = ("drivers", "configs", "logs", "wineprefix")


class VFSError(Exception):
    """Rejected or failed virtual file system operation."""


class VFS:
    def __init__(self, root: str | os.PathLike[str] | None = None) -> None:
        chosen = root or os.environ.get("VSYS_ROOT")
        if not chosen and os.name == "nt" and Path("V:/").exists():
            chosen = "V:/"
        self.root = Path(chosen).expanduser().resolve() if chosen else (Path.home() / "V_SYSTEM_26").resolve()
        self.system = self.root / "Sistema"
        self.trash = self.root / "Lixeira"
        self.authorizer = None
        self.mount()

    def _check_access(self, path: Path, write: bool = False) -> None:
        auth = self.authorizer
        if auth is None:
            return
        user = auth.current
        if user is None:
            raise PermissionError("Entre no V_SYSTEM_26 para acessar V:/")
        try:
            relative = path.resolve().relative_to(self.root)
        except ValueError as exc:
            raise VFSError("Caminho fora de V:/") from exc
        parts = relative.parts
        if parts and parts[0] == "Sistema":
            protected = len(parts) > 1 and (parts[1] == "users.json" or parts[1] == "drivers" or
                                             (parts[1] == "configs" and len(parts) > 2 and
                                              parts[2] not in ("race_score.json", "settings.json")))
            if write and protected and user.role != "ADMIN":
                raise PermissionError("Somente ADMIN pode alterar arquivos protegidos do Sistema")

    def check_access(self, path: str | os.PathLike[str], write: bool = False) -> Path:
        target = self.resolve(path, must_exist=not write)
        self._check_access(target, write=write)
        return target

    def mount(self) -> None:
        for name in ROOT_NAMES:
            (self.root / name).mkdir(parents=True, exist_ok=True)
        for name in SYSTEM_NAMES:
            (self.system / name).mkdir(parents=True, exist_ok=True)
        (self.system / "configs" / "settings.json").touch(exist_ok=True)

    def resolve(self, path: str | os.PathLike[str], *, must_exist: bool = False) -> Path:
        raw = str(path).replace("\\", "/")
        if raw.startswith("V:/") or raw == "V:":
            raw = raw[3:] if raw.startswith("V:/") else ""
        candidate = (self.root / raw).resolve()
        try:
            candidate.relative_to(self.root)
        except ValueError as exc:
            raise VFSError("Caminho fora de V:/") from exc
        if must_exist and not candidate.exists():
            raise VFSError(f"Arquivo ou pasta não existe: {path}")
        return candidate

    def virtual(self, path: Path) -> str:
        resolved = path.resolve()
        try:
            return "V:/" + resolved.relative_to(self.root).as_posix()
        except ValueError as exc:
            raise VFSError("Caminho fora de V:/") from exc

    def listdir(self, path: str = "V:/") -> list[dict[str, object]]:
        folder = self.resolve(path, must_exist=True)
        self._check_access(folder)
        if not folder.is_dir():
            raise VFSError("O caminho não é uma pasta")
        rows = []
        for item in sorted(folder.iterdir(), key=lambda p: (not p.is_dir(), p.name.casefold())):
            stat = item.stat()
            rows.append({"name": item.name, "path": self.virtual(item), "directory": item.is_dir(),
                         "size": stat.st_size, "modified": stat.st_mtime})
        return rows

    def mkdir(self, path: str) -> Path:
        target = self.resolve(path)
        self._check_access(target, write=True)
        target.mkdir(parents=True, exist_ok=False)
        return target

    def read_text(self, path: str, encoding: str = "utf-8") -> str:
        target = self.resolve(path, must_exist=True)
        self._check_access(target)
        if not target.is_file():
            raise VFSError("O caminho não é um arquivo")
        return target.read_text(encoding=encoding)

    def write_text(self, path: str, content: str, encoding: str = "utf-8") -> Path:
        target = self.resolve(path)
        self._check_access(target, write=True)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding=encoding)
        return target

    def copy(self, source: str, destination: str) -> Path:
        src, dst = self.resolve(source, must_exist=True), self.resolve(destination)
        dst = dst / src.name if dst.exists() and dst.is_dir() else dst
        self._check_access(src)
        self._check_access(dst, write=True)
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
        return dst

    def move(self, source: str, destination: str) -> Path:
        src, dst = self.resolve(source, must_exist=True), self.resolve(destination)
        dst = dst / src.name if dst.exists() and dst.is_dir() else dst
        self._check_access(src, write=True)
        self._check_access(dst, write=True)
        dst.parent.mkdir(parents=True, exist_ok=True)
        return Path(shutil.move(str(src), str(dst)))

    def delete(self, path: str) -> str:
        source = self.resolve(path, must_exist=True)
        self._check_access(source, write=True)
        if source == self.root or source == self.trash or source == self.system:
            raise VFSError("Essa pasta protegida não pode ser removida")
        item_id = uuid.uuid4().hex
        data_path = self.trash / f"{item_id}_{source.name}"
        metadata = {"id": item_id, "original": self.virtual(source), "stored": data_path.name,
                    "directory": source.is_dir()}
        if source.is_dir():
            shutil.move(str(source), str(data_path))
        else:
            shutil.move(str(source), str(data_path))
        (self.trash / f"{item_id}.json").write_text(json.dumps(metadata, ensure_ascii=False), encoding="utf-8")
        return item_id

    def restore(self, item_id: str) -> Path:
        if not item_id.isalnum():
            raise VFSError("Identificador de lixeira inválido")
        meta_path = self.trash / f"{item_id}.json"
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise VFSError("Metadados da lixeira inválidos") from exc
        source = self.resolve(meta["original"])
        stored = self.resolve("V:/Lixeira/" + meta["stored"], must_exist=True)
        self._check_access(source, write=True)
        source.parent.mkdir(parents=True, exist_ok=True)
        if source.exists():
            source = source.with_name(f"{source.stem}_restaurado{source.suffix}")
        result = Path(shutil.move(str(stored), str(source)))
        meta_path.unlink(missing_ok=True)
        return result

    def trash_items(self) -> Iterable[dict[str, object]]:
        for meta in sorted(self.trash.glob("*.json")):
            try:
                yield json.loads(meta.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
