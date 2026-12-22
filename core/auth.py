from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
from dataclasses import dataclass
from pathlib import Path

from .vfs import VFS, VFSError

ITERATIONS = 100_000


@dataclass(frozen=True)
class User:
    username: str
    role: str


class AuthManager:
    def __init__(self, vfs: VFS | None = None) -> None:
        self.vfs = vfs or VFS()
        self.path = self.vfs.system / "users.json"
        self._lock = threading.RLock()
        self.current: User | None = None
        if not self.path.exists() or self.path.stat().st_size == 0:
            self._save({"admin": self._record("admin", "admin", "ADMIN")})

    @staticmethod
    def _record(password: str, role: str, display: str) -> dict[str, str | int]:
        salt = secrets.token_bytes(16)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
        return {"salt": salt.hex(), "hash": digest.hex(), "iterations": ITERATIONS,
                "role": role, "display": display}

    def _load(self) -> dict[str, dict[str, str | int]]:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except (OSError, json.JSONDecodeError):
            return {}

    def _save(self, data: dict[str, dict[str, str | int]]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, self.path)

    def login(self, username: str, password: str) -> User:
        with self._lock:
            entry = self._load().get(username)
            if not entry:
                raise PermissionError("Usuário ou senha inválidos")
            try:
                actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(str(entry["salt"])),
                                            int(entry["iterations"])).hex()
            except (KeyError, ValueError) as exc:
                raise VFSError("Registro de usuário inválido") from exc
            if not hmac.compare_digest(actual, str(entry.get("hash", ""))):
                raise PermissionError("Usuário ou senha inválidos")
            self.current = User(username, str(entry.get("role", "USER")))
            return self.current

    def logout(self) -> None:
        self.current = None

    def require_admin(self) -> User:
        if self.current is None or self.current.role != "ADMIN":
            raise PermissionError("Ação restrita ao administrador")
        return self.current

    def create_user(self, username: str, password: str, role: str = "USER") -> None:
        self.require_admin()
        if not username or len(username) > 48 or any(c in username for c in "/\\"):
            raise ValueError("Nome de usuário inválido")
        if len(password) < 8 or role not in ("USER", "ADMIN"):
            raise ValueError("Senha mínima de 8 caracteres e nível válido são obrigatórios")
        with self._lock:
            data = self._load()
            if username in data:
                raise ValueError("Esse usuário já existe")
            data[username] = self._record(password, role, username)
            self._save(data)

    def delete_user(self, username: str) -> None:
        self.require_admin()
        if username == "admin":
            raise ValueError("A conta admin inicial não pode ser removida")
        with self._lock:
            data = self._load()
            if username not in data:
                raise ValueError("Usuário não encontrado")
            del data[username]
            self._save(data)

    def change_password(self, username: str, password: str) -> None:
        if self.current is None or (self.current.username != username and self.current.role != "ADMIN"):
            raise PermissionError("Sem permissão para alterar esta senha")
        if len(password) < 8:
            raise ValueError("A senha precisa ter ao menos 8 caracteres")
        with self._lock:
            data = self._load()
            old = data.get(username)
            if old is None:
                raise ValueError("Usuário não encontrado")
            data[username] = self._record(password, str(old["role"]), str(old["display"]))
            self._save(data)

    def users(self) -> list[dict[str, str]]:
        self.require_admin()
        return [{"username": name, "role": str(row.get("role", "USER"))} for name, row in self._load().items()]
