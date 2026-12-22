from __future__ import annotations

import json
import random

import pygame

from apps.base import BaseWindowApp


class CarGameApp(BaseWindowApp):
    title = "V_Race"

    def on_open(self):
        self.player_x = 0.5
        self.score = 0
        self.speed = 220.0
        self.spawn = 0.0
        self.cars = []
        self.running = True
        self.best_path = self.wm.vfs.system / "configs" / "race_score.json"
        try:
            self.best = int(json.loads(self.best_path.read_text()).get("best", 0))
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            self.best = 0

    def on_update(self, dt):
        if not self.running:
            return
        keys = pygame.key.get_pressed()
        self.player_x = max(0.12, min(0.88, self.player_x + (keys[pygame.K_RIGHT] - keys[pygame.K_LEFT]) * dt * 0.65))
        self.score += int(dt * 10)
        self.spawn -= dt
        if self.spawn <= 0:
            self.cars.append([random.uniform(0.15, 0.85), -35.0])
            self.spawn = max(0.35, 1.1 - self.score / 600)
        height = self.window.h - 48
        for car in self.cars:
            car[1] += self.speed * dt
            if car[1] > height - 72 and abs(car[0] - self.player_x) < 0.09:
                self.running = False
                self.best = max(self.best, self.score)
                self.wm.vfs.write_text(self.wm.vfs.virtual(self.best_path), json.dumps({"best": self.best}))
        self.cars = [car for car in self.cars if car[1] < height + 10]

    def on_event(self, event):
        if event.type == pygame.KEYDOWN and event.key == pygame.K_RETURN and not self.running:
            self.on_open()

    def on_draw(self, surface):
        surface.fill((37, 105, 55))
        w, h = surface.get_size()
        road = pygame.Rect(int(w * 0.12), 0, int(w * 0.76), h)
        pygame.draw.rect(surface, (50, 53, 59), road)
        for y in range(0, h, 36):
            pygame.draw.rect(surface, (234, 220, 147), (w // 2 - 3, y, 6, 18))
        for x, y in self.cars:
            pygame.draw.rect(surface, (218, 82, 72), (int(w * (0.12 + x * 0.76)) - 15, int(y), 30, 48), border_radius=5)
        px = int(w * (0.12 + self.player_x * 0.76))
        pygame.draw.rect(surface, (79, 171, 255), (px - 16, h - 72, 32, 52), border_radius=5)
        self.text(surface, f"Score {self.score} · recorde {self.best}", 12, 10, size=17)
        if not self.running:
            self.text(surface, "COLISÃO · Enter para reiniciar", w // 2 - 115, h // 2, (255, 230, 145), 19)
