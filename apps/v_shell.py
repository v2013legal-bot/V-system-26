from __future__ import annotations

import shlex
import subprocess
import sys
from pathlib import Path

import pygame

from apps.base import BaseWindowApp
from core import native_bridge


class VShellApp(BaseWindowApp):
    title = "V_Shell"

    def on_open(self):
        self.cwd = self.wm.vfs.root
        self.lines = ["V_SYSTEM_26 Shell · digite help"]
        self.input = ""
        self.scroll = 0
        self.history = []
        self.history_index = 0

    def write(self, value: object) -> None:
        self.lines.extend(str(value).splitlines() or [""])
        self.scroll = max(0, len(self.lines) - 18)

    def path_arg(self, value: str, must_exist: bool = False) -> str:
        if value.startswith("V:/") or value == "V:":
            target = self.wm.vfs.resolve(value, must_exist=must_exist)
        else:
            target = self.wm.vfs.resolve(self.cwd / value, must_exist=must_exist)
        return self.wm.vfs.virtual(target)

    def execute(self, raw: str) -> None:
        if not raw.strip():
            return
        try:
            if "|" in raw:
                self.execute_pipe(raw)
                return
            argv = shlex.split(raw)
            cmd, args = argv[0].lower(), argv[1:]
            vfs = self.wm.vfs
            if cmd in ("help", "?"):
                self.write("dir/ls cd mkdir rm cp mv cat echo run peinfo python cpuid ps kill sysinfo mem uptime whoami users clear reboot panic")
            elif cmd in ("dir", "ls"):
                self.write("\n".join(("📁 " if row["directory"] else "    ") + str(row["name"]) for row in vfs.listdir(self.wm.vfs.virtual(self.cwd))))
            elif cmd == "cd":
                target = self.cwd if not args else vfs.resolve(args[0], must_exist=True) if args[0].startswith("V:/") else (self.cwd / args[0]).resolve()
                if not target.is_dir():
                    raise ValueError("Não é uma pasta")
                self.cwd = vfs.resolve(vfs.virtual(target), must_exist=True)
            elif cmd == "mkdir" and args:
                vfs.mkdir(self.path_arg(args[0]))
            elif cmd == "rm" and args:
                self.write("Lixeira ID: " + vfs.delete(self.path_arg(args[0], True)))
            elif cmd == "cp" and len(args) == 2:
                vfs.copy(self.path_arg(args[0], True), self.path_arg(args[1]))
            elif cmd == "mv" and len(args) == 2:
                vfs.move(self.path_arg(args[0], True), self.path_arg(args[1]))
            elif cmd == "cat" and args:
                self.write(vfs.read_text(self.path_arg(args[0], True)))
            elif cmd == "restore" and args:
                restored = vfs.restore(args[0])
                self.write("Restaurado em " + vfs.virtual(restored))
            elif cmd == "echo":
                self.write(" ".join(args))
            elif cmd in ("peinfo", "run") and args:
                path = self.path_arg(args[0], True)
                if cmd == "peinfo":
                    info = native_bridge.parse_pe_file(vfs.resolve(path, must_exist=True))
                    self.write(f"PE {'64' if info['is_64bit'] else '32'} · machine {info['machine']:#x} · entry {info['entry_rva']:#x} · image {info['image_base']:#x}")
                    self.write("Seções: " + ", ".join(s["name"] for s in info["sections"]))
                    self.write("DLLs: " + (", ".join(info["imports"]) or "nenhuma"))
                else:
                    process = self.wm.kernel.run_exe(path, args[1:])
                    self.write(f"Executando PID {process.pid}")
            elif cmd == "python" and args:
                script = vfs.resolve(self.path_arg(args[0], True), must_exist=True)
                result = subprocess.run([sys.executable, str(script), *args[1:]], cwd=script.parent,
                                        capture_output=True, text=True, timeout=30, check=False)
                self.write(result.stdout)
                if result.stderr:
                    self.write(result.stderr)
                self.write(f"exit={result.returncode}")
            elif cmd == "cpuid":
                self.write(str(native_bridge.cpu_info()))
            elif cmd == "ps":
                self.write("\n".join(f"{p['pid']:>6} {p['status']:<9} {p['name']}" for p in self.wm.kernel.process_list()))
            elif cmd == "kill" and args:
                self.wm.kernel.exe.kill(int(args[0]))
                self.write("Processo encerrado")
            elif cmd == "sysinfo":
                self.write(f"{native_bridge.cpu_info()}\nHost: {sys.platform}")
            elif cmd == "mem":
                import psutil
                m = psutil.virtual_memory()
                self.write(f"RAM {m.percent:.1f}% · {m.used // 1048576} / {m.total // 1048576} MiB")
            elif cmd == "uptime":
                self.write(f"Runtime ativo há {pygame.time.get_ticks() // 1000} s")
            elif cmd == "whoami":
                user = self.wm.auth.current
                self.write(user.username if user else "convidado")
            elif cmd == "users":
                self.write(", ".join(u["username"] for u in self.wm.auth.users()))
            elif cmd == "clear":
                self.lines.clear()
            elif cmd == "reboot":
                self.wm.reboot()
            elif cmd == "panic":
                raise RuntimeError("Panic solicitado pelo terminal")
            else:
                self.write("Comando ou argumentos inválidos")
        except Exception as exc:
            self.write(f"Erro: {exc}")

    def execute_pipe(self, raw):
        value = ""
        for stage in raw.split("|"):
            argv = shlex.split(stage)
            if not argv:
                continue
            cmd, args = argv[0].lower(), argv[1:]
            if cmd == "echo":
                value = " ".join(args)
            elif cmd in ("ls", "dir"):
                rows = self.wm.vfs.listdir(self.wm.vfs.virtual(self.cwd))
                value = "\n".join(str(row["name"]) for row in rows)
            elif cmd == "cat" and args:
                value = self.wm.vfs.read_text(self.path_arg(args[0], True))
            elif cmd == "grep" and args:
                value = "\n".join(line for line in value.splitlines() if args[0] in line)
            elif cmd == "sort":
                value = "\n".join(sorted(value.splitlines(), key=str.casefold))
            elif cmd == "wc":
                value = str(len(value.splitlines()))
            else:
                raise ValueError(f"Comando não disponível em pipe: {cmd}")
        self.write(value)

    def on_event(self, event):
        if event.type != pygame.KEYDOWN:
            return
        if event.key == pygame.K_RETURN:
            command = self.input
            self.write(f"{self.wm.vfs.virtual(self.cwd)} > {command}")
            self.input = ""
            if command.strip():
                self.history.append(command)
                self.history_index = len(self.history)
            self.execute(command)
        elif event.key == pygame.K_BACKSPACE:
            self.input = self.input[:-1]
        elif event.key == pygame.K_UP:
            if self.history:
                self.history_index = max(0, self.history_index - 1)
                self.input = self.history[self.history_index]
            else:
                self.scroll = max(0, self.scroll - 1)
        elif event.key == pygame.K_DOWN:
            if self.history:
                self.history_index = min(len(self.history), self.history_index + 1)
                self.input = self.history[self.history_index] if self.history_index < len(self.history) else ""
            else:
                self.scroll = min(max(0, len(self.lines) - 18), self.scroll + 1)
        elif event.unicode and event.unicode.isprintable():
            self.input += event.unicode

    def on_draw(self, surface):
        surface.fill((12, 16, 24))
        for i, line in enumerate(self.lines[self.scroll:self.scroll + 18]):
            self.text(surface, line[:90], 12, 10 + i * 19, (179, 212, 222), 16)
        self.text(surface, f"{self.wm.vfs.virtual(self.cwd)} > {self.input}_", 12, surface.get_height() - 29, (109, 245, 190), 16)
