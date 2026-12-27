typedef unsigned int u32;
enum { ASK_ENGINE=0, ASK_KEEPS=1, FRAMES=128, VOICES=6, SLOTS=8, INPUT_BYTES=36, FRAME_BYTES=40, BLOCK_BYTES=52 };
// Native indices are fixed for the OP-1 LFO and saved synth knobs.
enum { CUT, RES, CTRL1, FOLD, MIX1, MIX2, MIXN, SEMI, NATIVE_COUNT };
// Consecutive native more indices. Legacy element 13 is a momentary action.
enum { W1, W2, MOD2, CTRL2, TUNE2, FTYPE, KEYTR, EGINT, DIST, FATT, FDEC, FSUS, FREL, BRUTE_FACTOR,
    SUB_LEVEL, SUB_OCT, OVERTONE_LEVEL, OVERTONE_HARM,
    GLIDE_TIME, GLIDE_MODE, UNISON_MODE, UNISON_DETUNE,
    MOD1_SOURCE, MOD1_DEST, MOD1_DEPTH, MOD2_SOURCE, MOD2_DEST, MOD2_DEPTH,
    LFO_RATE, LFO_SHAPE, EXTRA_COUNT, EGRESET=EXTRA_COUNT };
static const int INIT[EXTRA_COUNT]={0,0,0,0,0,0,32,0,0,0,64,64,50,0,0,1,0,2,0,0,0,15,0,0,0,0,0,0,6,0};
static const int MINEX[EXTRA_COUNT]={0,0,0,0,-63,0,-63,-63,0,0,0,0,0,0,0,1,0,2,0,0,0,0,0,0,-63,0,0,-63,0,0};
static const int MAXEX[EXTRA_COUNT]={4,2,3,127,63,9,63,63,1,127,127,127,127,100,100,2,100,5,127,1,2,100,2,3,63,2,3,63,127,2};

static int clamp(int x,int a,int b){return x<a?a:x>b?b:x;}
static int abs_i(int a){return a<0?-a:a;}
static int qmul(int a,int b){return (a*b)>>15;} // callers clamp to avoid overflow
static int sat16(int a){return clamp(a,-32768,32767);}
static u32 noise32(u32* v){u32 x=*v;x^=x<<13;x^=x>>17;x^=x<<5;*v=x;return x;}
static int saw(u32 p){return (int)(p>>16)-32768;}
static int tri(u32 p){u32 x=p>>15;return x<65536u?(int)x-32768:98303-(int)x;}
static int sine(u32 p){int x=(int)p>>16;int a=abs_i(x);return sat16((x*(32768-a))>>13);}
static int pulse(u32 p,u32 width){return p<width?32767:-32767;}
static const unsigned short RATIOS[49]={1024,1085,1149,1218,1290,1367,1448,1534,1625,1722,1825,1933,2048,2170,2299,2435,2580,2734,2896,3069,3251,3444,3649,3866,4096,4340,4598,4871,5161,5468,5793,6137,6502,6889,7298,7732,8192,8679,9195,9742,10321,10935,11585,12274,13004,13777,14596,15464,16384};
static u32 tuned(u32 step,int semitone,int cents){
    // 32-bit arithmetic only; pitch fine-tune approximately +/- 63 cents.
    int centshift=cents*20; // Q15 fractional change approximation near unison
    u32 r=RATIOS[clamp(semitone,-24,24)+24];
    if(step>0x0fffffffu)step=0x0fffffffu;
    u32 out=(step>>12)*r;
    // avoid 64-bit and signed overflow: cents shifts by <=4%.
    int d=(int)(out>>12)*centshift;
    if(d>0 && out>(u32)(0x7fffffffu-(u32)d))return 0x7fffffffu;
    return (u32)((int)out+d);
}

// Native 8 indices follow the stable LFO mapping. All other settings by slot.
struct Voice {
    u32 p1,p2,nseed,l1phase;
    int lp,bp,lp2,bp2,eg,eg_stage;
    u32 started;
    int ld1,ld2,ld3,ld4,brute_feedback;
    u32 supersaw_p[4]; // four additional detuned saw phases, main p1 is saw five
    u32 sub_phase,unison_lo,unison_hi,glide_step;
};
static_assert(sizeof(Voice)==96,"per-voice RAM");
static inline __attribute__((always_inline)) int filter_one(int x,int g,int damp,int *lp,int *bp,int tap){
    // Bounded digital state-variable filter, Q15 coefficient and signals.
    int hp=sat16(x-*lp-qmul(damp,*bp));
    int b=sat16(*bp+qmul(g,hp));
    int l=sat16(*lp+qmul(g,b));
    *bp=b;*lp=l;
    return tap==1?b:tap==2?hp:l;
}
// Stable fixed-point four-stage lowpass. Q15 gain, all intermediate states bounded.
static inline __attribute__((always_inline)) int ladder_pole(int x,int* z,int g){
    int delta=qmul(g,x-*z);
    // 0 < g < 32768, so this step always stays between *z and x.
    *z+=delta;
    return *z;
}
static inline int folded(int x,int gain){
    int pos=((x*gain>>8)+32768)&0x1ffff;
    return pos<65536?pos-32768:98303-pos;
}
static inline __attribute__((always_inline)) int soft(int x){
    // Linear centre and quarter-slope shoulders without sign branches.
    int centre=clamp(x,-16384,16384);
    return centre+(clamp(x-centre,-32768,32767)>>2);
}

enum { OP1F_VOICE_BEGINS=1, OP1F_VOICE_ENDS=2, OP1F_VOICE_FRESH=4 };
struct Op1fVoiceBlock {
    unsigned slot, voice, step, events;
    int *out;
    const int *values;
    Voice *state;
    unsigned frames=128, rate=88200;
};
inline const int* op1f_more_of_voice(const Op1fVoiceBlock* b,unsigned* count){
    *count=EXTRA_COUNT;
    return b->values+8;
}
struct Field {
    unsigned last_pitch[SLOTS]{},reset_generation[SLOTS]{};
#include "dsp.h"
};
