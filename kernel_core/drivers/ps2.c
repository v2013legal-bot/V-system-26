#include "ps2.h"
#include "../ports.h"
#define Q 128
#define MQ 32
static volatile uint8_t queue[Q];static volatile unsigned head,tail;static uint8_t shift,caps,ctrl,alt,extended;
static volatile ps2_mouse_event_t mouse_queue[MQ];static volatile unsigned mhead,mtail;
static uint8_t mouse_packet[3],mouse_index;
static const char plain[128]={[2]='1',[3]='2',[4]='3',[5]='4',[6]='5',[7]='6',[8]='7',[9]='8',[10]='9',[11]='0',[12]='-',[13]='=',[14]='\b',[15]='\t',[16]='q',[17]='w',[18]='e',[19]='r',[20]='t',[21]='y',[22]='u',[23]='i',[24]='o',[25]='p',[26]='[',[27]=']',[28]='\n',[30]='a',[31]='s',[32]='d',[33]='f',[34]='g',[35]='h',[36]='j',[37]='k',[38]='l',[39]=';',[40]='\'',[41]='`',[43]='\\',[44]='z',[45]='x',[46]='c',[47]='v',[48]='b',[49]='n',[50]='m',[51]=',',[52]='.',[53]='/'};
static const char upper[128]={[2]='!',[3]='@',[4]='#',[5]='$',[6]='%',[7]='^',[8]='&',[9]='*',[10]='(',[11]=')',[12]='_',[13]='+',[16]='Q',[17]='W',[18]='E',[19]='R',[20]='T',[21]='Y',[22]='U',[23]='I',[24]='O',[25]='P',[26]='{',[27]='}',[30]='A',[31]='S',[32]='D',[33]='F',[34]='G',[35]='H',[36]='J',[37]='K',[38]='L',[39]=':',[40]='"',[41]='~',[43]='|',[44]='Z',[45]='X',[46]='C',[47]='V',[48]='B',[49]='N',[50]='M',[51]='<',[52]='>',[53]='?'};
static int wait_input_empty(void){for(unsigned i=0;i<100000;i++)if(!(inb(0x64)&2))return 0;return -1;}
static int wait_output_full(void){for(unsigned i=0;i<100000;i++)if(inb(0x64)&1)return 0;return -1;}
static int mouse_command(uint8_t value){if(wait_input_empty())return -1;outb(0x64,0xd4);if(wait_input_empty())return -1;outb(0x60,value);if(wait_output_full())return -1;return inb(0x60)==0xfa?0:-1;}
void ps2_init(void){
    if(!wait_input_empty())outb(0x64,0xa8);
    if(!wait_input_empty())outb(0x64,0x20);
    uint8_t config=0;if(!wait_output_full())config=inb(0x60);
    config|=2u;config&=(uint8_t)~0x20u;
    if(!wait_input_empty()){outb(0x64,0x60);if(!wait_input_empty())outb(0x60,config);}
    mouse_command(0xf6);mouse_command(0xf4);
    outb(0x21,0xf8);outb(0xa1,0xef);
}
void ps2_keyboard_irq(void){uint8_t s=inb(0x60);if(s==0xe0){extended=1;return;}int release=s&0x80;unsigned k=s&0x7f;
 if(k==42||k==54)shift=!release;else if(k==29)ctrl=!release;else if(k==56)alt=!release;else if(k==58&&!release)caps=!caps;else if(!release){char c=(shift?upper[k]:plain[k]);if(caps&&c>='a'&&c<='z')c=(char)(c-'a'+'A');if(extended){c=k==72?'\x11':k==80?'\x12':k==75?'\x13':k==77?'\x14':0;extended=0;}if(ctrl&&c>='a'&&c<='z')c=(char)(c-'a'+1);if(c&&((head+1)%Q)!=tail){queue[head]=(uint8_t)c;head=(head+1)%Q;}}}
int ps2_getchar(void){if(tail==head)return -1;uint8_t c=queue[tail];tail=(tail+1)%Q;return c;}
void ps2_mouse_irq(void){uint8_t value=inb(0x60);if(mouse_index==0&&!(value&8))return;mouse_packet[mouse_index++]=value;if(mouse_index<3)return;mouse_index=0;ps2_mouse_event_t e={(int8_t)mouse_packet[1],-(int8_t)mouse_packet[2],0,(uint8_t)(mouse_packet[0]&7)};unsigned next=(mhead+1)%MQ;if(next!=mtail){mouse_queue[mhead]=e;mhead=next;}}
int ps2_get_mouse(ps2_mouse_event_t *e){if(!e||mtail==mhead)return 0;*e=mouse_queue[mtail];mtail=(mtail+1)%MQ;return 1;}
