from __future__ import annotations

import os
import queue
import shutil
import subprocess
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from . import native_bridge
from .logging import get_logger
from .vfs import VFS

LOG = get_logger("v_system_26.exe")


@dataclass
class ExeProcess:
    pid: int
    command: list[str]
    process: subprocess.Popen[str]
    output: queue.Queue[tuple[str, str]] = field(default_factory=queue.Queue)
    exit_code: int | None = None
    cpu_percent: float = 0.0
    rss_bytes: int = 0
    started_at: float = field(default_factory=time.monotonic)
    _monitor: threading.Thread | None = None


class ExeRuntime:
    def __init__(self, vfs: VFS | None = None, wine: str | None = None) -> None:
        self.vfs = vfs or VFS()
        self.wine = wine or shutil.which("wine64") or shutil.which("wine")
        self._processes: dict[int, ExeProcess] = {}
        self._lock = threading.RLock()

    def inspect(self, path: str | os.PathLike[str]) -> dict:
        target = self.vfs.check_access(path)
        if not target.is_file() or target.suffix.lower() not in (".exe", ".dll"):
            raise ValueError("Selecione um arquivo EXE ou DLL")
        report = native_bridge.parse_pe_file(target)
        LOG.info("PE %s: máquina=%#x, %d seções, compatível=%s",
                 target, report["machine"], report["section_count"], report["compatible"])
        return report

    def run(self, path: str | os.PathLike[str], args: list[str] | None = None,
            on_output: Callable[[str, str], None] | None = None) -> ExeProcess:
        target = self.vfs.check_access(path)
        if target.suffix.lower() != ".exe":
            raise ValueError("Apenas executáveis .exe podem ser iniciados")
        report = self.inspect(target)
        if not report["compatible"]:
            raise ValueError("Arquitetura PE não suportada pelo carregador")
        argv = [str(target), *(args or [])]
        env = os.environ.copy()
        if os.name != "nt":
            if not self.wine:
                raise RuntimeError("Wine/wine64 não foi encontrado no host")
            prefix = self.vfs.system / "wineprefix"
            prefix.mkdir(parents=True, exist_ok=True)
            env["WINEPREFIX"] = str(prefix)
            argv.insert(0, self.wine)
        process = subprocess.Popen(argv, cwd=str(target.parent), env=env, text=True,
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                   bufsize=1, errors="replace")
        record = ExeProcess(process.pid, argv, process)
        with self._lock:
            self._processes[process.pid] = record
        for stream_name, stream in (("stdout", process.stdout), ("stderr", process.stderr)):
            if stream is not None:
                threading.Thread(target=self._pump, args=(record, stream_name, stream, on_output),
                                 daemon=True, name=f"v26-{stream_name}-{process.pid}").start()
        record._monitor = threading.Thread(target=self._monitor, args=(record,), daemon=True,
                                           name=f"v26-monitor-{process.pid}")
        record._monitor.start()
        LOG.info("Iniciado PID %d: %s", process.pid, target)
        return record

    @staticmethod
    def _pump(record: ExeProcess, name: str, stream, callback) -> None:
        try:
            for line in iter(stream.readline, ""):
                record.output.put((name, line.rstrip("\r\n")))
                if callback:
                    try:
                        callback(name, line.rstrip("\r\n"))
                    except Exception:
                        LOG.exception("Callback de saída falhou para PID %d", record.pid)
        finally:
            stream.close()

    def _monitor(self, record: ExeProcess) -> None:
        try:
            import psutil
            proc = psutil.Process(record.pid)
            proc.cpu_percent(None)
            while record.process.poll() is None:
                try:
                    record.cpu_percent = proc.cpu_percent(None)
                    record.rss_bytes = proc.memory_info().rss
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    break
                time.sleep(0.5)
        except ImportError:
            while record.process.poll() is None:
                time.sleep(0.5)
        finally:
            record.exit_code = record.process.wait()
            LOG.info("Processo PID %d encerrou com código %s", record.pid, record.exit_code)

    def kill(self, pid: int) -> None:
        with self._lock:
            record = self._processes.get(pid)
        if record is None or record.process.poll() is not None:
            raise ProcessLookupError(pid)
        record.process.terminate()
        try:
            record.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            record.process.kill()
        LOG.warning("Processo PID %d encerrado pelo usuário", pid)

    def processes(self) -> list[ExeProcess]:
        with self._lock:
            return list(self._processes.values())
