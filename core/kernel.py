from __future__ import annotations

import itertools
import threading
import time
import traceback
from dataclasses import dataclass, field
from typing import Any, Callable

from .exe_runtime import ExeRuntime, ExeProcess
from .ipc import BUS
from .logging import get_logger

LOG = get_logger("v_system_26.kernel")


@dataclass
class Task:
    pid: int
    name: str
    thread: threading.Thread
    started: float
    status: str = "running"
    error: str = ""


class Kernel:
    def __init__(self) -> None:
        self.exe = ExeRuntime()
        self._ids = itertools.count(100)
        self._tasks: dict[int, Task] = {}
        self._lock = threading.RLock()
        self._scheduled: list[tuple[float, float, Callable[[], None]]] = []
        self._stop = threading.Event()
        self._timer = threading.Thread(target=self._scheduler_loop, daemon=True, name="v26-scheduler")
        self._timer.start()

    def spawn(self, name: str, target: Callable[..., Any], *args: Any, **kwargs: Any) -> Task:
        pid = next(self._ids)
        task = Task(pid, name, threading.current_thread(), time.monotonic())
        def run() -> None:
            task.thread = threading.current_thread()
            try:
                target(*args, **kwargs)
                task.status = "stopped"
            except BaseException as exc:
                task.status, task.error = "crashed", str(exc)
                LOG.error("App %s (PID %d) crashed:\n%s", name, pid, traceback.format_exc())
                BUS.publish("app.crash", {"pid": pid, "name": name, "error": str(exc)}, "kernel")
            finally:
                BUS.publish("process.exit", {"pid": pid, "status": task.status}, "kernel")
        thread = threading.Thread(target=run, daemon=True, name=f"v26-{name}-{pid}")
        task.thread = thread
        with self._lock:
            self._tasks[pid] = task
        thread.start()
        BUS.publish("process.start", {"pid": pid, "name": name}, "kernel")
        return task

    def run_exe(self, path: str, args: list[str] | None = None) -> ExeProcess:
        process = self.exe.run(path, args)
        BUS.publish("process.start", {"pid": process.pid, "name": path, "external": True}, "kernel")
        return process

    def schedule(self, delay_seconds: float, callback: Callable[[], None],
                 repeat_seconds: float = 0) -> None:
        if delay_seconds < 0 or repeat_seconds < 0:
            raise ValueError("Intervalo inválido")
        with self._lock:
            self._scheduled.append((time.monotonic() + delay_seconds, repeat_seconds, callback))

    def _scheduler_loop(self) -> None:
        while not self._stop.wait(0.1):
            now = time.monotonic()
            due: list[tuple[float, float, Callable[[], None]]] = []
            with self._lock:
                keep = []
                for deadline, repeat, fn in self._scheduled:
                    if deadline <= now:
                        due.append((deadline, repeat, fn))
                        if repeat:
                            keep.append((now + repeat, repeat, fn))
                    else:
                        keep.append((deadline, repeat, fn))
                self._scheduled = keep
            for _, _, fn in due:
                try:
                    fn()
                except Exception:
                    LOG.exception("Tarefa agendada falhou")
                    BUS.publish("task.error", {"traceback": traceback.format_exc()}, "kernel")

    def process_list(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = [{"pid": t.pid, "name": t.name, "status": t.status,
                     "cpu_percent": 0.0, "rss_bytes": 0, "internal": True}
                    for t in self._tasks.values()]
        for p in self.exe.processes():
            rows.append({"pid": p.pid, "name": p.command[-1], "status": "running" if p.exit_code is None else "stopped",
                         "cpu_percent": p.cpu_percent, "rss_bytes": p.rss_bytes, "internal": False})
        return rows

    def stop(self) -> None:
        self._stop.set()
        for p in self.exe.processes():
            if p.exit_code is None:
                try:
                    self.exe.kill(p.pid)
                except (ProcessLookupError, OSError):
                    continue


KERNEL = Kernel()
