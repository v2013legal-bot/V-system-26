#ifndef VSYS_CORE_H
#define VSYS_CORE_H
#include <stddef.h>
#include <stdint.h>
#ifdef _WIN32
#define VSYS_API __declspec(dllexport)
#else
#define VSYS_API __attribute__((visibility("default")))
#endif
#ifdef __cplusplus
extern "C" {
#endif
#define VSYS_PE_MAX_SECTIONS 16
typedef struct { char name[9]; uint32_t virtual_size, virtual_address, raw_size, raw_offset, characteristics; } VsysPESection;
typedef struct {
    uint32_t struct_size, machine, timestamp, entry_rva, section_count, subsystem;
    uint64_t image_base;
    uint8_t is_64bit, compatible, reserved[6];
    VsysPESection sections[VSYS_PE_MAX_SECTIONS];
    char error[160];
} VsysPEInfo;
typedef struct { char vendor[13], brand[49]; uint32_t max_basic_leaf, logical_threads, flags; uint64_t tsc; } VsysCpuInfo;
typedef struct { float sample_rate, pitch, f1, f2, f3, robot_mix, drive; uint32_t hard_clip; } VsysAudioConfig;
typedef struct { int64_t pid; double cpu_percent; uint64_t rss_bytes, virtual_bytes; int32_t running, exit_code; char name[128]; } VsysProcessStats;
VSYS_API int vsys_get_cpu_info(VsysCpuInfo *out);
VSYS_API uint64_t vsys_monotonic_ns(void);
VSYS_API int parse_pe_file(const char *path,VsysPEInfo *out);
VSYS_API int vsys_vocoder_process(float *samples,size_t count,const VsysAudioConfig *config);
VSYS_API int vsys_blur_region(uint8_t *rgba,int width,int height,int stride,int x,int y,int w,int h,int radius);
VSYS_API int vsys_apply_scanlines(uint8_t *rgba,int width,int height,int stride,float strength);
VSYS_API int64_t vsys_spawn_native(const char *command,const char *working_directory);
VSYS_API int vsys_kill_pid(int64_t pid);
VSYS_API int vsys_get_pid_stats(int64_t pid,VsysProcessStats *out);
#ifdef __cplusplus
}
#endif
#endif
