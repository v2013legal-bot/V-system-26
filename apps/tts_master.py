from __future__ import annotations

import numpy as np
import pygame

from apps.base import BaseWindowApp
from core.audio_engine import AUDIO
from core.native_bridge import VsysAudioConfig, vocoder


class TTSMasterApp(BaseWindowApp):
    title = "TTS Master"

    def on_open(self):
        self.value = "Olá, eu sou o TTS Master."
        self.pitch = 180.0
        self.speed = 1.0
        self.robot = 0.75
        self.formants = (650.0, 1450.0, 2550.0)
        self.presets = {
            pygame.K_1: ("Clássico", 180, 1.0, 0.35, (650, 1450, 2550)),
            pygame.K_2: ("Robô", 145, 0.9, 1.0, (500, 1200, 2400)),
            pygame.K_3: ("Grave", 95, 0.82, 0.55, (350, 950, 2100)),
            pygame.K_4: ("Agudo", 285, 1.12, 0.45, (800, 1850, 3000)),
            pygame.K_5: ("Sussurro", 165, 0.76, 0.18, (480, 1100, 1900)),
            pygame.K_6: ("Alienígena", 220, 1.08, 0.95, (720, 2100, 3200)),
        }
        self.active_input = False
        self.status = "1–6 presets · ↑↓ pitch · ←→ modulação · +/- velocidade · Enter toca · W exporta"

    def synthesize(self):
        words = self.value.strip()
        if not words:
            self.status = "Digite um texto"
            return np.zeros(1, dtype=np.float32)
        chunks = []
        for index, char in enumerate(words[:500]):
            if char.isspace():
                chunks.append(np.zeros(2205, dtype=np.float32))
                continue
            duration = (0.07 if char in ".,!?" else 0.055) / max(0.35, min(2.0, self.speed))
            count = int(AUDIO.sample_rate * duration)
            freq = self.pitch * (1.18 if char.lower() in "ei" else 0.83 if char.lower() in "ou" else 1.0)
            t = np.arange(count, dtype=np.float32) / AUDIO.sample_rate
            env = np.minimum(1, t * 60) * np.minimum(1, (duration - t) * 45)
            tone = np.sin(2 * np.pi * freq * t) + 0.28 * np.sin(4 * np.pi * freq * t)
            chunks.append((tone * np.maximum(0, env) * (0.18 + 0.05 * (index % 2))).astype(np.float32))
        audio = np.concatenate(chunks) if chunks else np.zeros(1, dtype=np.float32)
        cfg = VsysAudioConfig(AUDIO.sample_rate, self.pitch, *self.formants, self.robot, 1.5, 0)
        return vocoder(audio, cfg)

    def on_event(self, event):
        if event.type != pygame.KEYDOWN:
            return
        if event.key in self.presets:
            name, self.pitch, self.speed, self.robot, self.formants = self.presets[event.key]
            self.status = f"Preset {name}"
        elif event.key == pygame.K_UP:
            self.pitch = min(600, self.pitch + 10)
        elif event.key == pygame.K_DOWN:
            self.pitch = max(55, self.pitch - 10)
        elif event.key == pygame.K_LEFT:
            self.robot = max(0, self.robot - 0.05)
        elif event.key == pygame.K_RIGHT:
            self.robot = min(1, self.robot + 0.05)
        elif event.key in (pygame.K_EQUALS, pygame.K_PLUS):
            self.speed = min(2, self.speed + 0.05)
        elif event.key == pygame.K_MINUS:
            self.speed = max(0.35, self.speed - 0.05)
        elif event.key == pygame.K_RETURN:
            try:
                AUDIO.play_samples(self.synthesize())
                self.status = "Voz sintetizada"
            except Exception as exc:
                self.status = str(exc)
        elif event.key == pygame.K_w:
            try:
                samples = self.synthesize()
                path = self.wm.vfs.root / "Musica" / "tts_master.wav"
                AUDIO.export_wav(path, samples)
                self.status = f"Exportado: {self.wm.vfs.virtual(path)}"
            except Exception as exc:
                self.status = str(exc)
        elif event.key == pygame.K_BACKSPACE:
            self.value = self.value[:-1]
        elif event.unicode and event.unicode.isprintable():
            self.value += event.unicode

    def on_draw(self, surface):
        surface.fill((24, 27, 40))
        self.text(surface, "TTS Master · vocoder 24 bandas", 16, 18, (132, 202, 255), 20)
        self.text(surface, self.value[-70:] + "_", 18, 80, (235, 239, 247), 18)
        self.text(surface, f"Pitch {self.pitch:.0f} Hz · velocidade {self.speed:.2f}× · robótica {self.robot:.0%}", 18, 130, size=16)
        self.text(surface, f"Formantes F1 {self.formants[0]:.0f} · F2 {self.formants[1]:.0f} · F3 {self.formants[2]:.0f} Hz",
                  18, 160, (172, 187, 209), 15)
        self.text(surface, self.status, 18, 180, (158, 176, 201), 14)
