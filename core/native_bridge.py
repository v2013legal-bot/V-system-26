from __future__ import annotations

import ctypes
import platform
import struct
from pathlib import Path
from typing import Any

from .logging import get_logger

LOG = get_logger("v_system_26.native")


class VsysPESection(ctypes.Structure):
    _fields_ = [("name", ctypes.c_char * 9), ("virtual_size", ctypes.c_uint32),
                ("virtual_address", ctypes.c_uint32), ("raw_size", ctypes.c_uint32),
                ("raw_offset", ctypes.c_uint32), ("characteristics", ctypes.c_uint32)]


class VsysPEInfo(ctypes.Structure):
    _fields_ = [("struct_size", ctypes.c_uint32), ("machine", ctypes.c_uint32),
                ("timestamp", ctypes.c_uint32), ("entry_rva", ctypes.c_uint32),
                ("section_count", ctypes.c_uint32), ("subsystem", ctypes.c_uint32),
                ("image_base", ctypes.c_uint64), ("is_64bit", ctypes.c_uint8),
                ("compatible", ctypes.c_uint8), ("reserved", ctypes.c_uint8 * 6),
                ("sections", VsysPESection * 16), ("error", ctypes.c_char * 160)]


class VsysCpuInfo(ctypes.Structure):
    _fields_ = [("vendor", ctypes.c_char * 13), ("brand", ctypes.c_char * 49),
                ("max_basic_leaf", ctypes.c_uint32), ("logical_threads", ctypes.c_uint32),
                ("flags", ctypes.c_uint32), ("tsc", ctypes.c_uint64)]


class VsysAudioConfig(ctypes.Structure):
    _fields_ = [("sample_rate", ctypes.c_float), ("pitch", ctypes.c_float),
                ("f1", ctypes.c_float), ("f2", ctypes.c_float), ("f3", ctypes.c_float),
                ("robot_mix", ctypes.c_float), ("drive", ctypes.c_float),
                ("hard_clip", ctypes.c_uint32)]


class VsysProcessStats(ctypes.Structure):
    _fields_ = [("pid", ctypes.c_int64), ("cpu_percent", ctypes.c_double),
                ("rss_bytes", ctypes.c_uint64), ("virtual_bytes", ctypes.c_uint64),
                ("running", ctypes.c_int32), ("exit_code", ctypes.c_int32),
                ("name", ctypes.c_char * 128)]


def _load_library() -> ctypes.CDLL | None:
    names = ("vsys_core.dll",) if os_name() == "nt" else (
        "libvsys_core.dylib",) if os_name() == "darwin" else ("libvsys_core.so",)
    candidates = [Path(__file__).resolve().parent.parent / "build" / name for name in names]
    candidates += [Path(__file__).resolve().parent.parent / name for name in names]
    for candidate in candidates:
        try:
            lib = ctypes.CDLL(str(candidate))
            _declare(lib)
            LOG.info("Ponte nativa carregada: %s", candidate)
            return lib
        except (OSError, AttributeError) as exc:
            LOG.debug("Biblioteca não carregada (%s): %s", candidate, exc)
    LOG.warning("Biblioteca nativa ausente; usando implementação Python de reserva")
    return None


def os_name() -> str:
    return platform.system().lower()


def _declare(lib: ctypes.CDLL) -> None:
    signatures: dict[str, tuple[list[Any], Any]] = {
        "vsys_get_cpu_info": ([ctypes.POINTER(VsysCpuInfo)], ctypes.c_int),
        "vsys_monotonic_ns": ([], ctypes.c_uint64),
        "parse_pe_file": ([ctypes.c_char_p, ctypes.POINTER(VsysPEInfo)], ctypes.c_int),
        "vsys_vocoder_process": ([ctypes.POINTER(ctypes.c_float), ctypes.c_size_t,
                                   ctypes.POINTER(VsysAudioConfig)], ctypes.c_int),
        "vsys_blur_region": ([ctypes.POINTER(ctypes.c_uint8), ctypes.c_int, ctypes.c_int,
                               ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                               ctypes.c_int, ctypes.c_int], ctypes.c_int),
        "vsys_apply_scanlines": ([ctypes.POINTER(ctypes.c_uint8), ctypes.c_int,
                                   ctypes.c_int, ctypes.c_int, ctypes.c_float], ctypes.c_int),
        "vsys_spawn_native": ([ctypes.c_char_p, ctypes.c_char_p], ctypes.c_int64),
        "vsys_kill_pid": ([ctypes.c_int64], ctypes.c_int),
        "vsys_get_pid_stats": ([ctypes.c_int64, ctypes.POINTER(VsysProcessStats)], ctypes.c_int),
    }
    for name, (args, result) in signatures.items():
        func = getattr(lib, name)
        func.argtypes, func.restype = args, result


_LIB = _load_library()


def cpu_info() -> dict[str, Any]:
    if _LIB:
        data = VsysCpuInfo()
        if _LIB.vsys_get_cpu_info(ctypes.byref(data)) == 0:
            return {"vendor": data.vendor.decode(errors="replace").strip("\0"),
                    "brand": data.brand.decode(errors="replace").strip("\0").strip(),
                    "logical_threads": data.logical_threads, "flags": int(data.flags),
                    "tsc": int(data.tsc), "native": True}
    return {"vendor": platform.processor() or platform.machine(), "brand": platform.processor(),
            "logical_threads": os_cpu_count(), "flags": 0, "tsc": 0, "native": False}


def os_cpu_count() -> int:
    import os
    return os.cpu_count() or 1


def parse_pe_file(path: str | Path) -> dict[str, Any]:
    file = Path(path)
    if _LIB:
        info = VsysPEInfo()
        code = _LIB.parse_pe_file(str(file).encode(), ctypes.byref(info))
        if code:
            raise ValueError(info.error.decode(errors="replace") or f"Leitura PE falhou ({code})")
        sections = [{"name": s.name.decode(errors="replace").rstrip("\0"),
                     "virtual_size": s.virtual_size, "virtual_address": s.virtual_address,
                     "raw_size": s.raw_size, "raw_offset": s.raw_offset,
                     "characteristics": s.characteristics}
                    for s in info.sections[:min(info.section_count, 16)]]
        report = {"machine": info.machine, "timestamp": info.timestamp, "entry_rva": info.entry_rva,
                "image_base": info.image_base, "subsystem": info.subsystem,
                "is_64bit": bool(info.is_64bit), "compatible": bool(info.compatible),
                "section_count": info.section_count, "sections": sections, "native": True}
        report = _describe_pe(report)
        report["imports"] = _read_pe_imports(file, report)
        return report
    if file.stat().st_size > 512 * 1024 * 1024:
        raise ValueError("Arquivo PE excede o limite de 512 MiB")
    data = file.read_bytes()
    if len(data) < 64 or data[:2] != b"MZ":
        raise ValueError("Assinatura DOS MZ inválida")
    peoff = struct.unpack_from("<I", data, 0x3C)[0]
    if peoff + 24 > len(data) or data[peoff:peoff + 4] != b"PE\0\0":
        raise ValueError("Assinatura PE inválida")
    machine, nsec, timestamp, _, _, opt_size = struct.unpack_from("<HHIIIH", data, peoff + 4)
    opt = peoff + 24
    if opt + opt_size > len(data) or opt_size < 70:
        raise ValueError("Cabeçalho PE truncado")
    magic, = struct.unpack_from("<H", data, opt)
    if magic == 0x20B and opt_size >= 112:
        image_base, = struct.unpack_from("<Q", data, opt + 24)
        is64 = True
    elif magic == 0x10B and opt_size >= 96:
        image_base, = struct.unpack_from("<I", data, opt + 28)
        is64 = False
    else:
        raise ValueError("Formato PE32/PE32+ inválido")
    entry, = struct.unpack_from("<I", data, opt + 16)
    subsystem, = struct.unpack_from("<H", data, opt + 68)
    sections = []
    for i in range(min(nsec, 16)):
        off = opt + opt_size + i * 40
        if off + 40 > len(data):
            raise ValueError("Tabela de seções truncada")
        name = data[off:off + 8].split(b"\0", 1)[0].decode("ascii", errors="replace")
        virtual_size, virtual_address, raw_size, raw_offset = struct.unpack_from("<IIII", data, off + 8)
        characteristics, = struct.unpack_from("<I", data, off + 36)
        if raw_size and (raw_offset > len(data) or raw_size > len(data) - raw_offset):
            raise ValueError(f"Seção {name} aponta para fora do arquivo")
        sections.append({"name": name, "virtual_size": virtual_size, "virtual_address": virtual_address,
                         "raw_size": raw_size, "raw_offset": raw_offset, "characteristics": characteristics})
    report = _describe_pe({"machine": machine, "timestamp": timestamp, "entry_rva": entry,
            "image_base": image_base, "subsystem": subsystem, "is_64bit": is64,
            "compatible": machine in (0x14C, 0x8664, 0xAA64), "section_count": nsec,
            "sections": sections, "native": False})
    report["imports"] = _read_pe_imports(file, report)
    return report


def _read_pe_imports(file: Path, report: dict[str, Any]) -> list[str]:
    """Read imported DLL names from the PE import directory with strict bounds."""
    data = file.read_bytes()
    if len(data) < 64 or data[:2] != b"MZ":
        raise ValueError("Assinatura DOS MZ inválida")
    peoff, = struct.unpack_from("<I", data, 0x3C)
    if peoff + 24 > len(data) or data[peoff:peoff + 4] != b"PE\0\0":
        raise ValueError("Assinatura PE inválida")
    section_count, = struct.unpack_from("<H", data, peoff + 6)
    opt_size, = struct.unpack_from("<H", data, peoff + 20)
    opt = peoff + 24
    if opt + opt_size > len(data):
        raise ValueError("Cabeçalho PE truncado")
    directory_offset = 112 if report["is_64bit"] else 96
    if opt_size < directory_offset + 16:
        return []
    import_rva, import_size = struct.unpack_from("<II", data, opt + directory_offset + 8)
    if not import_rva or not import_size:
        return []
    headers_size, = struct.unpack_from("<I", data, opt + 60)
    section_table = opt + opt_size
    sections = []
    for index in range(min(section_count, 96)):
        offset = section_table + index * 40
        if offset + 40 > len(data):
            raise ValueError("Tabela de seções truncada")
        virtual_size, virtual_address, raw_size, raw_offset = struct.unpack_from("<IIII", data, offset + 8)
        sections.append((virtual_address, max(virtual_size, raw_size), raw_offset, raw_size))

    def rva_to_offset(rva: int) -> int | None:
        if rva < headers_size and rva < len(data):
            return rva
        for virtual_address, span, raw_offset, raw_size in sections:
            if virtual_address <= rva < virtual_address + span:
                delta = rva - virtual_address
                if delta < raw_size and raw_offset + delta < len(data):
                    return raw_offset + delta
        return None

    descriptor_offset = rva_to_offset(import_rva)
    if descriptor_offset is None:
        raise ValueError("Diretório de imports PE aponta para fora do arquivo")
    imports: list[str] = []
    descriptor_limit = min(import_size // 20 + 1, 256)
    for index in range(descriptor_limit):
        offset = descriptor_offset + index * 20
        if offset + 20 > len(data):
            raise ValueError("Tabela de imports PE truncada")
        descriptor = struct.unpack_from("<IIIII", data, offset)
        if not any(descriptor):
            break
        name_offset = rva_to_offset(descriptor[3])
        if name_offset is None:
            raise ValueError("Nome de DLL importada aponta para fora do arquivo")
        end = data.find(b"\0", name_offset, min(name_offset + 512, len(data)))
        if end < 0:
            raise ValueError("Nome de DLL importada não termina corretamente")
        imports.append(data[name_offset:end].decode("ascii", errors="replace"))
    return imports


def _describe_pe(report: dict[str, Any]) -> dict[str, Any]:
    machine = report["machine"]
    report["architecture"] = {0x14C: "x86 32-bit", 0x8664: "x86_64", 0x1C0: "ARM",
                              0x1C4: "ARM Thumb-2", 0xAA64: "ARM64"}.get(machine, f"machine {machine:#x}")
    report["subsystem_name"] = {2: "GUI", 3: "Console", 1: "Native", 9: "Windows CE GUI"}.get(
        report["subsystem"], f"subsystem {report['subsystem']}")
    return report


def vocoder(samples: Any, config: VsysAudioConfig) -> Any:
    if _LIB and getattr(samples, "flags", None) is not None and samples.flags.c_contiguous and samples.flags.writeable:
        pointer = samples.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
        if _LIB.vsys_vocoder_process(pointer, samples.size, ctypes.byref(config)) != 0:
            raise ValueError("Configuração de vocoder inválida")
        return samples
    import numpy as np
    data = np.asarray(samples, dtype=np.float32).copy()
    rate = max(8000.0, float(config.sample_rate))
    t = np.arange(data.size, dtype=np.float32) / rate
    carrier = np.sin(2 * np.pi * 30 * t)
    wet = np.tanh(data * max(0.1, float(config.drive)) * (0.6 + 0.4 * carrier))
    mix = min(1.0, max(0.0, float(config.robot_mix)))
    return data * (1 - mix) + wet * mix


def spawn_native(command: str, cwd: str | None = None) -> int:
    if not command.strip():
        raise ValueError("Comando vazio")
    if _LIB:
        pid = int(_LIB.vsys_spawn_native(command.encode(), cwd.encode() if cwd else None))
        if pid < 0:
            raise OSError("Não foi possível iniciar o processo")
        return pid
    import subprocess
    return subprocess.Popen(command, cwd=cwd, shell=True).pid


def kill_pid(pid: int) -> None:
    if _LIB and _LIB.vsys_kill_pid(pid) == 0:
        return
    import os
    import signal
    os.kill(pid, signal.SIGTERM)


def pid_stats(pid: int) -> dict[str, Any]:
    if _LIB:
        info = VsysProcessStats()
        if _LIB.vsys_get_pid_stats(pid, ctypes.byref(info)) == 0:
            return {"pid": info.pid, "name": info.name.decode(errors="replace").rstrip("\0"),
                    "cpu_percent": info.cpu_percent, "rss_bytes": info.rss_bytes,
                    "virtual_bytes": info.virtual_bytes, "running": bool(info.running),
                    "exit_code": info.exit_code}
    import psutil
    proc = psutil.Process(pid)
    memory = proc.memory_info()
    return {"pid": pid, "name": proc.name(), "cpu_percent": proc.cpu_percent(None),
            "rss_bytes": memory.rss, "virtual_bytes": memory.vms, "running": proc.is_running(),
            "exit_code": None}


def apply_scanlines(surface: Any, strength: float = 0.22) -> None:
    import pygame
    width, height = surface.get_size()
    raw = bytearray(pygame.image.tostring(surface, "RGBA"))
    if _LIB:
        pointer = (ctypes.c_uint8 * len(raw)).from_buffer(raw)
        code = _LIB.vsys_apply_scanlines(pointer, width, height, width * 4, strength)
        if code:
            raise ValueError("Buffer incompatível com o efeito scanline")
        result = pygame.image.fromstring(bytes(raw), (width, height), "RGBA")
        surface.blit(result, (0, 0))
        return
    overlay = pygame.Surface((width, 1), pygame.SRCALPHA)
    overlay.fill((0, 0, 0, int(180 * max(0.0, min(1.0, strength)))))
    for y in range(1, height, 2):
        surface.blit(overlay, (0, y))
