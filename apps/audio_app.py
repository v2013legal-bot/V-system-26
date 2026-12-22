from __future__ import annotations

from pathlib import Path

import pygame

from apps.base import BaseWindowApp


class AudioApp(BaseWindowApp):
    title = "Audio Player"

    def on_open(self):
        self.files = sorted(p for p in (self.wm.vfs.root / "Musica").glob("*") if p.suffix.lower() in (".wav", ".ogg", ".mp3"))
        self.selected = 0
        self.hitboxes = []
        self.status = "Setas selecionam · Enter toca"
        if self.args:
            try:
                path = self.wm.vfs.resolve(str(self.args), must_exist=True)
                if path in self.files:
                    self.selected = self.files.index(path)
            except Exception as exc:
                self.status = str(exc)

    def play(self):
        if self.files:
            try:
                self.wm.audio.play_file(self.files[self.selected])
                self.status = f"Tocando {self.files[self.selected].name}"
            except Exception as exc:
                self.status = str(exc)

    def on_event(self, event):
        if event.type == pygame.KEYDOWN:
            if event.key == pygame.K_UP:
                self.selected = max(0, self.selected - 1)
            elif event.key == pygame.K_DOWN:
                self.selected = min(max(0, len(self.files) - 1), self.selected + 1)
            elif event.key == pygame.K_RETURN:
                self.play()
            elif event.key == pygame.K_SPACE:
                if self.wm.audio._channel:
                    self.wm.audio._channel.pause()
        elif event.type == pygame.MOUSEBUTTONDOWN:
            for rect, action in self.hitboxes:
                if rect.collidepoint(event.pos):
                    action()

    def on_draw(self, surface):
        surface.fill((25, 29, 42))
        self.hitboxes.clear()
        for i, path in enumerate(self.files[:10]):
            self.text(surface, ("▶ " if i == self.selected else "  ") + path.name, 16, 18 + i * 26,
                      (113, 204, 255) if i == self.selected else (223, 229, 240), 16)
        for i, label in enumerate(("Play", "Stop", "Sine", "Square", "Saw")):
            rect = pygame.Rect(16 + i * 77, surface.get_height() - 58, 68, 32)
            pygame.draw.rect(surface, (55, 71, 97), rect, border_radius=4)
            self.text(surface, label, rect.x + 8, rect.y + 8, size=14)
            actions = [self.play, self.wm.audio.stop,
                       lambda: self.play_test("sine"), lambda: self.play_test("square"),
                       lambda: self.play_test("saw")]
            self.hitboxes.append((rect, actions[i]))
        self.text(surface, self.status, 16, surface.get_height() - 20, (148, 165, 193), 13)

    def play_test(self, shape):
        try:
            self.wm.audio.play_samples(self.wm.audio.waveform(0.5, 440, shape))
            self.status = f"Onda {shape}"
        except Exception as exc:
            self.status = str(exc)
