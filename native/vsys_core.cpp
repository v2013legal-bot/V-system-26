#include "vsys_core.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>
#include <mutex>
#include <unordered_map>
#include <utility>
#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#include <processthreadsapi.h>
#include <psapi.h>
#include <intrin.h>
#else
#include <csignal>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>
#endif

namespace {
template<class T> bool read_at(const std::vector<uint8_t>&b,size_t off,T&v){if(off>b.size()||sizeof(T)>b.size()-off)return false;std::memcpy(&v,b.data()+off,sizeof(T));return true;}
void set_error(VsysPEInfo*out,const char*s){std::snprintf(out->error,sizeof out->error,"%s",s);}
#ifndef _WIN32
std::mutex process_lock;
std::unordered_map<int64_t,std::pair<uint64_t,uint64_t>> process_samples;
#endif
}
extern "C" VSYS_API uint64_t vsys_monotonic_ns(void){
    return (uint64_t)std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}
extern "C" VSYS_API int vsys_get_cpu_info(VsysCpuInfo*out){
    if(!out)return -1;
    std::memset(out,0,sizeof *out);
#if defined(__i386__) || defined(__x86_64__)
    uint32_t a=0,b=0,c=0,d=0;
#if defined(_MSC_VER)
    int r[4];__cpuid(r,0);b=r[1];d=r[3];c=r[2];a=r[0];
#else
    __asm__ volatile("cpuid":"=a"(a),"=b"(b),"=c"(c),"=d"(d):"a"(0),"c"(0));
#endif
    out->max_basic_leaf=a;std::memcpy(out->vendor,&b,4);std::memcpy(out->vendor+4,&d,4);std::memcpy(out->vendor+8,&c,4);
    uint32_t maxext;
#if defined(_MSC_VER)
    __cpuid(r,0x80000000);maxext=(uint32_t)r[0];
#else
    __asm__ volatile("cpuid":"=a"(maxext),"=b"(b),"=c"(c),"=d"(d):"a"(0x80000000),"c"(0));
#endif
    if(maxext>=0x80000004){for(unsigned i=0;i<3;i++){uint32_t regs[4];
#if defined(_MSC_VER)
        __cpuid((int*)regs,0x80000002+i);
#else
        __asm__ volatile("cpuid":"=a"(regs[0]),"=b"(regs[1]),"=c"(regs[2]),"=d"(regs[3]):"a"(0x80000002+i),"c"(0));
#endif
        std::memcpy(out->brand+i*16,regs,16);}}
    if(out->max_basic_leaf>=1){
#if defined(_MSC_VER)
        __cpuid(r,1);c=r[2];b=r[1];
#else
        __asm__ volatile("cpuid":"=a"(a),"=b"(b),"=c"(c),"=d"(d):"a"(1),"c"(0));
#endif
        out->flags=((d>>25)&1u)|(((d>>26)&1u)<<1)|(((c>>28)&1u)<<2);out->logical_threads=(b>>16)&255u;
    }
#if defined(_MSC_VER)
    out->tsc=__rdtsc();
#else
    uint32_t lo,hi;__asm__ volatile("rdtsc":"=a"(lo),"=d"(hi));out->tsc=((uint64_t)hi<<32)|lo;
#endif
#endif
    return 0;
}
extern "C" VSYS_API int parse_pe_file(const char*path,VsysPEInfo*out){
    if(!out)return -1;
    std::memset(out,0,sizeof *out);out->struct_size=sizeof *out;
    if(!path){set_error(out,"Caminho nulo");return -1;}
    std::ifstream f(path,std::ios::binary);if(!f){set_error(out,"Nao foi possivel abrir o arquivo");return -2;}
    f.seekg(0,std::ios::end);auto len=f.tellg();if(len<64||len>static_cast<std::streamoff>(512ull*1024*1024)){set_error(out,"Tamanho de arquivo invalido");return -3;}
    std::vector<uint8_t>b;try{b.resize(static_cast<size_t>(len));}catch(...){set_error(out,"Memoria insuficiente para carregar o arquivo");return -4;}f.seekg(0);if(!f.read((char*)b.data(),len)){set_error(out,"Falha ao ler arquivo");return -4;}
    uint16_t mz;uint32_t peoff;if(!read_at(b,0,mz)||mz!=0x5a4d||!read_at(b,0x3c,peoff)){set_error(out,"Assinatura DOS MZ invalida");return -5;}
    uint32_t sig;uint16_t machine,nsec,opt_size;if(!read_at(b,peoff,sig)||sig!=0x00004550||!read_at(b,peoff+4,machine)||!read_at(b,peoff+6,nsec)||!read_at(b,peoff+20,opt_size)){set_error(out,"Cabecalho PE invalido");return -6;}
    const size_t opt=(size_t)peoff+24;if(opt>b.size()||opt_size>b.size()-opt||opt_size<68){set_error(out,"Cabecalho opcional truncado");return -7;}
    uint16_t magic=0,subsystem=0;uint32_t entry=0,timestamp=0;uint64_t image=0;
    if(!read_at(b,peoff+8,timestamp)||!read_at(b,opt,magic)||!read_at(b,opt+16,entry)||!read_at(b,opt+68,subsystem)){set_error(out,"Campos PE truncados");return -7;}
    if(magic==0x20b){if(opt_size<112||!read_at(b,opt+24,image)){set_error(out,"Cabecalho PE32+ truncado");return -7;}out->is_64bit=1;}
    else if(magic==0x10b){uint32_t ib;if(opt_size<96||!read_at(b,opt+28,ib)){set_error(out,"Cabecalho PE32 truncado");return -7;}image=ib;}
    else{set_error(out,"Formato PE opcional desconhecido");return -8;}
    out->machine=machine;out->timestamp=timestamp;out->entry_rva=entry;out->image_base=image;out->subsystem=subsystem;out->section_count=nsec;out->compatible=(machine==0x14c||machine==0x8664||machine==0xaa64);
    size_t sec=opt+opt_size;size_t limit=std::min<size_t>(nsec,VSYS_PE_MAX_SECTIONS);
    for(size_t i=0;i<limit;i++){size_t o=sec+i*40;if(o>b.size()||40>b.size()-o){set_error(out,"Tabela de secoes truncada");return -9;}
        VsysPESection&s=out->sections[i];std::memcpy(s.name,b.data()+o,8);s.name[8]=0;
        read_at(b,o+8,s.virtual_size);read_at(b,o+12,s.virtual_address);read_at(b,o+16,s.raw_size);read_at(b,o+20,s.raw_offset);read_at(b,o+36,s.characteristics);
        if(s.raw_size&&(s.raw_offset>b.size()||s.raw_size>b.size()-s.raw_offset)){set_error(out,"Secao aponta para fora do arquivo");return -9;}
    }
    out->error[0]=0;return 0;
}
extern "C" VSYS_API int vsys_vocoder_process(float*s,size_t n,const VsysAudioConfig*c){
    if(!s||!c||!std::isfinite(c->sample_rate)||c->sample_rate<8000||c->sample_rate>192000)return -1;
    constexpr int bands=24;std::array<float,bands>x1{},x2{},y1{},y2{},b0{},b2{},a1{},a2{};
    float sr=c->sample_rate;
    for(int k=0;k<bands;k++){float f=120.0f*std::pow(1.19f,(float)k);if(k==0&&c->f1>0)f=c->f1;if(k==8&&c->f2>0)f=c->f2;if(k==16&&c->f3>0)f=c->f3;f=std::clamp(f,50.0f,sr*.45f);float w=2*3.14159265f*f/sr,alpha=std::sin(w)/8.0f,norm=1.0f+alpha;b0[k]=alpha/norm;b2[k]=-b0[k];a1[k]=-2*std::cos(w)/norm;a2[k]=(1.0f-alpha)/norm;}
    float phase=0,frequency=c->pitch>0?c->pitch:30.0f,step=2*3.14159265f*frequency/sr,drive=std::max(0.1f,c->drive),mix=std::clamp(c->robot_mix,0.0f,1.0f);
    for(size_t i=0;i<n;i++){float x=s[i],sum=0;for(int k=0;k<bands;k++){float y=b0[k]*x+b2[k]*x2[k]-a1[k]*y1[k]-a2[k]*y2[k];x2[k]=x1[k];x1[k]=x;y2[k]=y1[k];y1[k]=y;sum+=y;}float carrier=std::sin(phase);phase+=step;if(phase>6.2831853f)phase-=6.2831853f;float wet=(sum/bands)*(1-mix*.45f)+(sum/bands)*carrier*mix;float z=wet*drive;if(c->hard_clip)z=std::clamp(z,-1.0f,1.0f);else z=std::tanh(z);s[i]=x*(1-mix)+z*mix;}
    return 0;
}
extern "C" VSYS_API int vsys_blur_region(uint8_t*p,int w,int h,int stride,int x,int y,int rw,int rh,int radius){
    if(!p||w<=0||h<=0||(int64_t)stride<(int64_t)w*4||rw<=0||rh<=0||radius<0||radius>32)return -1;
    int x0=(int)std::clamp<int64_t>(x,0,w),x1=(int)std::clamp<int64_t>((int64_t)x+rw,0,w),y0=(int)std::clamp<int64_t>(y,0,h),y1=(int)std::clamp<int64_t>((int64_t)y+rh,0,h);if(x1<=x0||y1<=y0)return 0;
    size_t area=(size_t)(x1-x0)*(size_t)(y1-y0);if(area>100000000)return -2;
    std::vector<uint8_t> src;try{src.resize(area*4);}catch(...){return -2;}for(int j=y0;j<y1;j++)std::memcpy(src.data()+(size_t)(j-y0)*(x1-x0)*4,p+(size_t)j*stride+(size_t)x0*4,(size_t)(x1-x0)*4);
    for(int j=y0;j<y1;j++)for(int i=x0;i<x1;i++)for(int c=0;c<4;c++){unsigned sum=0,count=0;for(int yy=std::max(y0,j-radius);yy<=std::min(y1-1,j+radius);yy++)for(int xx=std::max(x0,i-radius);xx<=std::min(x1-1,i+radius);xx++){sum+=src[((size_t)(yy-y0)*(x1-x0)+(xx-x0))*4+c];count++;}p[(size_t)j*stride+(size_t)i*4+c]=(uint8_t)(sum/count);}
    return 0;
}
extern "C" VSYS_API int vsys_apply_scanlines(uint8_t*p,int w,int h,int stride,float strength){
    if(!p||w<=0||h<=0||(int64_t)stride<(int64_t)w*4||!std::isfinite(strength))return -1;
    strength=std::clamp(strength,0.0f,1.0f);
    for(int y=1;y<h;y+=2){
        for(int x=0;x<w;x++){
            for(int c=0;c<3;c++){auto&v=p[(size_t)y*stride+(size_t)x*4+c];v=(uint8_t)(v*(1.0f-strength));}
        }
    }
    return 0;
}
extern "C" VSYS_API int64_t vsys_spawn_native(const char*cmd,const char*cwd){
    if(!cmd||!*cmd)return -1;
#ifdef _WIN32
    std::string line=cmd;std::vector<wchar_t> wline(line.begin(),line.end());wline.push_back(0);std::wstring dir;if(cwd)dir.assign(cwd,cwd+std::strlen(cwd));STARTUPINFOW si{};si.cb=sizeof si;PROCESS_INFORMATION pi{};if(!CreateProcessW(nullptr,wline.data(),nullptr,nullptr,FALSE,CREATE_NEW_PROCESS_GROUP,nullptr,cwd?std::wstring(cwd,cwd+std::strlen(cwd)).c_str():nullptr,&si,&pi))return -1;CloseHandle(pi.hThread);CloseHandle(pi.hProcess);return (int64_t)pi.dwProcessId;
#else
    pid_t p=fork();if(p<0)return -1;if(p==0){if(cwd&&chdir(cwd)!=0)_exit(126);execl("/bin/sh","sh","-lc",cmd,(char*)nullptr);_exit(127);}return p;
#endif
}
extern "C" VSYS_API int vsys_kill_pid(int64_t pid){
#ifdef _WIN32
    HANDLE h=OpenProcess(PROCESS_TERMINATE,FALSE,(DWORD)pid);if(!h)return -1;BOOL ok=TerminateProcess(h,1);CloseHandle(h);return ok?0:-1;
#else
    return kill((pid_t)pid,SIGTERM);
#endif
}
extern "C" VSYS_API int vsys_get_pid_stats(int64_t pid,VsysProcessStats*out){
    if(!out||pid<=0)return -1;
    std::memset(out,0,sizeof *out);out->pid=pid;
#ifdef _WIN32
    HANDLE h=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION|PROCESS_VM_READ,FALSE,(DWORD)pid);if(!h)return -1;DWORD code=0;GetExitCodeProcess(h,&code);out->running=code==STILL_ACTIVE;out->exit_code=out->running?0:(int32_t)code;PROCESS_MEMORY_COUNTERS_EX mem{};mem.cb=sizeof mem;if(GetProcessMemoryInfo(h,(PROCESS_MEMORY_COUNTERS*)&mem,sizeof mem)){out->rss_bytes=mem.WorkingSetSize;out->virtual_bytes=mem.PrivateUsage;}CloseHandle(h);std::snprintf(out->name,sizeof out->name,"pid-%lld",(long long)pid);return 0;
#else
    char path[64],line[4096];std::snprintf(path,sizeof path,"/proc/%lld/stat",(long long)pid);FILE*f=std::fopen(path,"r");if(!f)return -1;if(!std::fgets(line,sizeof line,f)){std::fclose(f);return -1;}std::fclose(f);char*close=std::strrchr(line,')');if(!close||close[1]!=' ')return -1;std::snprintf(out->name,sizeof out->name,"%.*s",(int)std::min<size_t>((size_t)(close-line-1),sizeof out->name-1),line+1);char state=0;unsigned long long utime=0,stime=0;int fields=std::sscanf(close+2,"%c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %llu %llu",&state,&utime,&stime);if(fields<3)return -1;out->running=state!='Z'&&state!='X';std::snprintf(path,sizeof path,"/proc/%lld/statm",(long long)pid);FILE*m=std::fopen(path,"r");unsigned long long total_pages=0,resident=0;if(m){std::fscanf(m,"%llu %llu",&total_pages,&resident);std::fclose(m);}long page_size=sysconf(_SC_PAGESIZE);if(page_size<=0)page_size=4096;out->virtual_bytes=total_pages*(uint64_t)page_size;out->rss_bytes=resident*(uint64_t)page_size;uint64_t cpu_ticks=utime+stime,now=vsys_monotonic_ns();{std::lock_guard<std::mutex>guard(process_lock);auto it=process_samples.find(pid);if(it!=process_samples.end()&&now>it->second.second&&cpu_ticks>=it->second.first){uint64_t diff=cpu_ticks-it->second.first;double elapsed=(now-it->second.second)/1e9;long hz=sysconf(_SC_CLK_TCK);if(hz>0&&elapsed>0)out->cpu_percent=(double)diff/(double)hz/elapsed*100.0;}process_samples[pid]={cpu_ticks,now};}return 0;
#endif
}
