from __future__ import annotations

import pygame

from apps.base import BaseWindowApp
from ui.theme import THEMES


class SettingsApp(BaseWindowApp):
    title = "Configurações"

    def on_open(self):
        self.names = list(THEMES)
        self.selected = self.names.index(self.wm.themes.name) if self.wm.themes.name in self.names else 0
        self.hitboxes = []
        self.focus = "username"
        self.username = ""
        self.password = ""
        self.account_status = ""

    def on_event(self, event):
        if event.type == pygame.KEYDOWN:
            if event.key == pygame.K_TAB:
                self.focus = "password" if self.focus == "username" else "username"
            elif event.key == pygame.K_BACKSPACE:
                if self.focus == "username":
                    self.username = self.username[:-1]
                else:
                    self.password = self.password[:-1]
            elif event.key == pygame.K_RETURN:
                self.create_user()
            elif event.unicode and event.unicode.isprintable():
                if self.focus == "username":
                    self.username = (self.username + event.unicode)[:48]
                else:
                    self.password = (self.password + event.unicode)[:128]
        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            for rect, action in self.hitboxes:
                if rect.collidepoint(event.pos):
                    action()

    def on_draw(self, surface):
        surface.fill((25, 30, 43))
        self.hitboxes.clear()
        self.text(surface, "Tema", 18, 16, size=22)
        for i, name in enumerate(self.names):
            rect = pygame.Rect(18, 55 + i * 44, min(320, surface.get_width() - 36), 34)
            pygame.draw.rect(surface, (55, 94, 145) if i == self.selected else (45, 53, 71), rect, border_radius=4)
            self.text(surface, name, rect.x + 10, rect.y + 8)
            self.hitboxes.append((rect, lambda n=name, ix=i: self.set_theme(n, ix)))
        y = 220
        scan = pygame.Rect(18, y, 280, 34)
        pygame.draw.rect(surface, (45, 53, 71), scan, border_radius=4)
        self.text(surface, f"Scanlines: {'ON' if self.wm.themes.scanlines else 'OFF'} · clique", 28, y + 8, size=15)
        self.hitboxes.append((scan, self.toggle_scanlines))
        volume = pygame.Rect(18, y + 42, 280, 34)
        pygame.draw.rect(surface, (45, 53, 71), volume, border_radius=4)
        self.text(surface, f"Volume: {self.wm.themes.volume:.0%} · clique", 28, y + 50, size=15)
        self.hitboxes.append((volume, self.change_volume))
        user_rect = pygame.Rect(18, y + 84, 205, 30)
        pass_rect = pygame.Rect(232, y + 84, 205, 30)
        for rect, value, label in ((user_rect, self.username, "novo usuário"), (pass_rect, "•" * len(self.password), "senha")):
            pygame.draw.rect(surface, (37, 45, 62), rect, border_radius=4)
            self.text(surface, value or label, rect.x + 8, rect.y + 7, size=14)
        self.hitboxes.append((user_rect, lambda: setattr(self, "focus", "username")))
        self.hitboxes.append((pass_rect, lambda: setattr(self, "focus", "password")))
        create = pygame.Rect(18, y + 120, 150, 30)
        remove = pygame.Rect(177, y + 120, 145, 30)
        self._button(surface, create, "Criar usuário", self.create_user)
        self._button(surface, remove, "Excluir usuário", self.delete_user)
        self.text(surface, self.account_status or "Somente ADMIN gerencia usuários", 18, y + 157, (157, 173, 197), 13)

    def set_theme(self, name, index):
        self.wm.themes.set_theme(name)
        self.selected = index

    def toggle_scanlines(self):
        self.wm.themes.scanlines = not self.wm.themes.scanlines
        self.wm.themes.save()

    def change_volume(self):
        self.wm.themes.volume = 0.0 if self.wm.themes.volume >= 0.95 else round(self.wm.themes.volume + 0.1, 2)
        self.wm.audio.set_volume(self.wm.themes.volume)
        self.wm.themes.save()

    def _button(self, surface, rect, label, action):
        pygame.draw.rect(surface, (54, 72, 99), rect, border_radius=4)
        self.text(surface, label, rect.x + 8, rect.y + 8, size=14)
        self.hitboxes.append((rect, action))

    def create_user(self):
        try:
            self.wm.auth.create_user(self.username.strip(), self.password, "USER")
            self.account_status = f"Criado: {self.username}"
            self.username, self.password = "", ""
        except Exception as exc:
            self.account_status = str(exc)

    def delete_user(self):
        try:
            self.wm.auth.delete_user(self.username.strip())
            self.account_status = f"Excluído: {self.username}"
            self.username = ""
        except Exception as exc:
            self.account_status = str(exc)
