from __future__ import annotations

import pygame

from apps.base import BaseWindowApp


class TaskManagerApp(BaseWindowApp):
    title = "Gerenciador de Tarefas"

    def on_open(self):
        self.tab = "Processos"
        self.tabs = ("Processos", "Logs")

    def on_event(self, event):
        if event.type == pygame.KEYDOWN and event.key == pygame.K_TAB:
            self.tab = self.tabs[(self.tabs.index(self.tab) + 1) % len(self.tabs)]
        elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            if event.pos[1] < 38:
                self.tab = self.tabs[(self.tabs.index(self.tab) + 1) % len(self.tabs)]
            elif self.tab == "Processos":
                row = (event.pos[1] - 45) // 34
                processes = self.wm.kernel.process_list()
                if 0 <= row < len(processes) and not processes[row]["internal"]:
                    try:
                        self.wm.kernel.exe.kill(int(processes[row]["pid"]))
                    except (OSError, ProcessLookupError):
                        self.status = "Não foi possível encerrar o processo"

    def on_draw(self, surface):
        surface.fill((23, 28, 40))
        self.text(surface, f"{self.tab} · Tab alterna", 12, 10, (131, 197, 255), 16)
        if self.tab == "Processos":
            for i, proc in enumerate(self.wm.kernel.process_list()[:max(1, (surface.get_height() - 50) // 34)]):
                self.text(surface, f"{proc['pid']:>5}  {proc['cpu_percent']:>4.1f}%  {proc['rss_bytes']//1048576:>4} MiB  {proc['name'][:31]}",
                          12, 43 + i * 34, (226, 231, 241), 15)
            self.text(surface, "Clique em processo externo para encerrar", 12, surface.get_height() - 24, (142, 158, 184), 13)
        else:
            path = self.wm.vfs.system / "logs" / "syslog.log"
            try:
                lines = path.read_text(encoding="utf-8", errors="replace").splitlines()[-18:]
            except OSError as exc:
                lines = [str(exc)]
            for i, line in enumerate(lines):
                self.text(surface, line[:86], 12, 42 + i * 19, (205, 216, 231), 14)
