// Generated from GPL-3.0-only WEB 811711d. Do not edit.
#pragma once
struct Spec {const char* name; int lo,hi,init;};
inline constexpr Spec spec[]={
{"Cutoff",0,127,106},
{"Resonance",0,100,24},
{"Shape",0,100,39},
{"Fold",0,100,72},
{"Osc 1",0,100,86},
{"Osc 2",0,100,35},
{"Noise",0,100,0},
{"Semitone",-24,24,12},
{"Wave 1",0,4,0},
{"Wave 2",0,2,0},
{"Mode",0,3,0},
{"Vibrato",0,127,0},
{"Fine",-63,63,0},
{"Filter type",0,9,0},
{"Key track",-63,63,32},
{"Env amt",-63,63,0},
{"Distortion",0,1,0},
{"Filter attack",0,127,0},
{"Filter decay",0,127,64},
{"Filter sustain",0,127,64},
{"Filter release",0,127,50},
{"EG reset",0,0,0},
{"Brute",0,100,0},
{"Sub",0,100,0},
{"Octave",1,2,1},
{"Overtone",0,100,0},
{"Harmonic",2,5,2},
{"Glide",0,127,0},
{"Glide mode",0,1,0},
{"Unison",0,2,0},
{"Detune",0,100,15},
{"Mod 1 source",0,2,0},
{"Mod 1 destination",0,3,0},
{"Depth 1",-63,63,0},
{"Mod 2 source",0,2,0},
{"Mod 2 destination",0,3,0},
{"Depth 2",-63,63,0},
{"Rate",0,127,6},
{"LFO wave",0,2,0},
{"Amp attack",64,16320,64},
{"Amp decay",64,16320,9600},
{"Amp sustain",0,32767,0},
{"Amp release",64,16320,9000},
{"Volume",0,32767,23909}
};
struct Field {
enum {OP1F_VOICE_BEGINS=1,OP1F_VOICE_ENDS=2,OP1F_VOICE_FRESH=4};
struct Op1fVoiceBlock {unsigned bytes,slot,voice,step,events; int* out; const int* values; void* state;};
// SPDX-License-Identifier: GPL-3.0-only
// dzwerg/analogBEAST-field dd6cdc1, analogbeast_field.cpp through abfield_render.
// WEB: omitted platform/UI declarations and replaced two negative signed shifts
// by equivalent multiplication. See DSP-COMPARISON.md.
// analogBEAST-field 0.3.14 - 0.3.8 four-column UI, five push choices on SHIFT+TURN, 0.3.12 DSP fixes / OP-1 Field 1.7.3
// Source implementation, fixed-point, six-voice level 10 engine.
// The analogue filter models are approximations, NOT bit-identical GOLANA filters.
typedef unsigned int u32;

enum { ASK_ENGINE=0, ASK_KEEPS=1, FRAMES=128, VOICES=6, SLOTS=8, INPUT_BYTES=36, FRAME_BYTES=40, BLOCK_BYTES=52 };
// Native indices are fixed for the OP-1 LFO and saved synth knobs.
enum { CUT, RES, CTRL1, FOLD, MIX1, MIX2, MIXN, SEMI, NATIVE_COUNT };
// Extra state is kept alongside synth presets by open-field's level-7 keeps ask.
// Append new persisted values: old 14-value presets still load with BRUTE_FACTOR=0.
enum { W1, W2, MOD2, CTRL2, TUNE2, FTYPE, KEYTR, EGINT, DIST, FATT, FDEC, FSUS, FREL, EGRESET, BRUTE_FACTOR,
    SUB_LEVEL, SUB_OCT, OVERTONE_LEVEL, OVERTONE_HARM,
    GLIDE_TIME, GLIDE_MODE, UNISON_MODE, UNISON_DETUNE,
    MOD1_SOURCE, MOD1_DEST, MOD1_DEPTH, MOD2_SOURCE, MOD2_DEST, MOD2_DEPTH,
    LFO_RATE, LFO_SHAPE, EXTRA_COUNT };
inline static constexpr int INIT[EXTRA_COUNT]={0,0,0,0,0,0,32,0,0,0,64,64,50,0,0,0,1,0,2,0,0,0,15,0,0,0,0,0,0,6,0};
inline static constexpr int MINEX[EXTRA_COUNT]={0,0,0,0,-63,0,-63,-63,0,0,0,0,0,0,0,0,1,0,2,0,0,0,0,0,0,-63,0,0,-63,0,0};
inline static constexpr int MAXEX[EXTRA_COUNT]={4,2,3,127,63,9,63,63,1,127,127,127,127,1,100,100,2,100,5,127,1,2,100,2,3,63,2,3,63,127,2};
int extras[SLOTS][EXTRA_COUNT];
u32 reset_generation[SLOTS]; // momentary EG RESET, not saved
u32 last_pitch[SLOTS];

static int clamp(int x,int a,int b){return x<a?a:x>b?b:x;}
static int abs_i(int a){return a<0?-a:a;}
static int qmul(int a,int b){return (a*b)>>15;} // callers clamp to avoid overflow
static int sat16(int a){return clamp(a,-32768,32767);}
static u32 noise32(u32* v){u32 x=*v;x^=x<<13;x^=x>>17;x^=x<<5;*v=x;return x;}
static int saw(u32 p){return (int)(p>>16)-32768;}
static int tri(u32 p){u32 x=p>>15;return x<65536u?(int)x-32768:98303-(int)x;}
static int sine(u32 p){int x=(int)p>>16;int a=abs_i(x);return sat16((x*(32768-a))>>13);}
static int pulse(u32 p,u32 width){return p<width?32767:-32767;}
inline static constexpr unsigned short RATIOS[49]={1024,1085,1149,1218,1290,1367,1448,1534,1625,1722,1825,1933,2048,2170,2299,2435,2580,2734,2896,3069,3251,3444,3649,3866,4096,4340,4598,4871,5161,5468,5793,6137,6502,6889,7298,7732,8192,8679,9195,9742,10321,10935,11585,12274,13004,13777,14596,15464,16384};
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
static int filter_one(int x,int g,int damp,int *lp,int *bp,int tap){
    // Bounded digital state-variable filter, Q15 coefficient and signals.
    int hp=sat16(x-*lp-qmul(damp,*bp));
    int b=sat16(*bp+qmul(g,hp));
    int l=sat16(*lp+qmul(g,b));
    *bp=b;*lp=l;
    return tap==1?b:tap==2?hp:l;
}
// Stable fixed-point four-stage lowpass. Q15 gain, all intermediate states bounded.
static int ladder_pole(int x,int* z,int g){
    int delta=qmul(g,x-*z);
    *z=sat16(*z+delta);
    return *z;
}
static int folded(int x,int amount){
    if(!amount)return x;
    int gain=4096+amount*240; // 1..~8.4 in Q12
    int v=(x*(gain>>4))>>8;
    int pos=(int)((u32)(v+32768)&0x1ffffu);
    return sat16(pos<65536?pos-32768:98303-pos);
}
static int soft(int x){
    x=clamp(x,-49152,49151);
    if(x>16384)x=16384+((x-16384)>>2);
    if(x< -16384)x=-16384+((x+16384)>>2);
    return sat16(x);
}

void abfield_render(const Op1fVoiceBlock* b){
    int* out=b->out;
    if(b->bytes<BLOCK_BYTES || !b->state || !b->values){for(u32 i=0;i<FRAMES;++i)out[i]=0;return;}
    Voice* v=(Voice*)b->state;
    u32 slot=b->slot<SLOTS?b->slot:0;
    const int* p=b->values;
    int e[EXTRA_COUNT];for(int j=0;j<EXTRA_COUNT;++j)e[j]=extras[slot][j];
    if(b->events&(u32)OP1F_VOICE_FRESH){
        v->p1=v->p2=v->l1phase=0;
        v->sub_phase=v->unison_lo=v->unison_hi=v->glide_step=0;
        v->nseed=0x9e3779b9u^(b->voice*0x01010101u);
        v->lp=v->bp=v->lp2=v->bp2=v->eg=v->eg_stage=0;v->started=0;
        v->ld1=v->ld2=v->ld3=v->ld4=v->brute_feedback=0;
        for(int k=0;k<4;++k)v->supersaw_p[k]=0;
    }
    if(b->events&(u32)OP1F_VOICE_BEGINS){
        v->started=(reset_generation[slot]<<1)|1u;v->p1=v->p2=0;
        v->sub_phase=v->unison_lo=v->unison_hi=0;
        for(int k=0;k<4;++k)v->supersaw_p[k]=0;
        v->eg_stage=1;
        u32 previous=last_pitch[slot];
        v->glide_step=(extras[slot][GLIDE_TIME] && previous)?previous:b->step;
        last_pitch[slot]=b->step;
    }
    if(b->events&(u32)OP1F_VOICE_ENDS)v->eg_stage=3;
    if(!v->started){for(u32 i=0;i<FRAMES;++i)out[i]=0;return;}
    u32 generation=reset_generation[slot]&0x7fffffffu;
    if((v->started>>1)!=generation){
        v->eg=0;v->eg_stage=1;v->lp=v->bp=v->lp2=v->bp2=0;
        v->ld1=v->ld2=v->ld3=v->ld4=v->brute_feedback=0;
        for(int k=0;k<4;++k)v->supersaw_p[k]=0;
        v->started=(generation<<1)|1u;
    }
    int ctrl=clamp(p[CTRL1],0,100),level1=clamp(p[MIX1],0,100),level2=clamp(p[MIX2],0,100),leveln=clamp(p[MIXN],0,100);
    int semi=clamp(p[SEMI],-24,24),w1=e[W1],w2=e[W2],mod=e[MOD2],type=e[FTYPE];
    u32 step1=b->step,step2=tuned(step1,semi,e[TUNE2]);
    // Poly glide: each new note glides from previous played note when enabled.
    // GLIDE_MODE=0 disables it. 1 uses exponential pitch smoothing.
    if(e[GLIDE_MODE] && e[GLIDE_TIME] && v->glide_step){
        u32 cur=v->glide_step,target=step1;
        int rate=clamp(2+(e[GLIDE_TIME]>>4),2,9);
        if(cur<target){u32 move=(target-cur)>>rate;cur+=move?move:1u;if(cur>target)cur=target;}
        else if(cur>target){u32 move=(cur-target)>>rate;cur-=move?move:1u;if(cur<target)cur=target;}
        v->glide_step=cur;
        step1=cur;
        step2=tuned(step1,semi,e[TUNE2]);
    }else v->glide_step=step1;
    int cutoff=clamp(p[CUT]+(((int)(b->step>>21)-10)*e[KEYTR]>>5),0,127);
    // cutoff Q15 SVF coefficient: low frequencies small, high frequencies moderate.
    int baseg=60+((cutoff*cutoff)>>1); // [60, 8124]
    int damping=clamp(31000-p[RES]*287,1800,31000);
    int amt=e[EGINT];
    int atkShift=4+(e[FATT]>>4),decShift=6+(e[FDEC]>>4),relShift=6+(e[FREL]>>4);
    if(atkShift>20)atkShift=20;
    if(decShift>20)decShift=20;
    if(relShift>20)relShift=20;
    const int sust=(e[FSUS]*32767)>>7;
    u32 ph1=v->p1,ph2=v->p2,ns=v->nseed,lphase=v->l1phase;
    u32 subph=v->sub_phase,unilo=v->unison_lo,unihi=v->unison_hi;
    const int sublevel=clamp(e[SUB_LEVEL],0,100);
    const int overlevel=clamp(e[OVERTONE_LEVEL],0,100);
    const int overharm=clamp(e[OVERTONE_HARM],2,5);
    const int unison=clamp(e[UNISON_MODE],0,2);
    const u32 ud=(step1>>12)*(u32)clamp(e[UNISON_DETUNE],0,100);
    u32 ss0=v->supersaw_p[0],ss1=v->supersaw_p[1];
    u32 ss2=v->supersaw_p[2],ss3=v->supersaw_p[3];
    // Maximum detune is about +/-2.44%; zero detune produces exact unison.
    // Calculate detune once per 128-sample block (without integer division).
    const u32 ss_spread=(step1>>12)*(u32)ctrl;
    const int msrc1=clamp(e[MOD1_SOURCE],0,2),mdst1=clamp(e[MOD1_DEST],0,3),mdepth1=clamp(e[MOD1_DEPTH],-63,63);
    const int msrc2=clamp(e[MOD2_SOURCE],0,2),mdst2=clamp(e[MOD2_DEST],0,3),mdepth2=clamp(e[MOD2_DEPTH],-63,63);
    const int lfo_shape=clamp(e[LFO_SHAPE],0,2);
    const u32 lfo_increment=0x00003600u+(u32)clamp(e[LFO_RATE],0,127)*0x00001000u;
    (void)ss_spread;
    int lp=v->lp,bp=v->bp,lp2=v->lp2,bp2=v->bp2,eg=v->eg,stage=v->eg_stage;
    int ld1=v->ld1,ld2=v->ld2,ld3=v->ld3,ld4=v->ld4,brute_fb=v->brute_feedback;
    const int brute=clamp(e[BRUTE_FACTOR],0,100);
    // The FM-1 uses roughly 0..3x previous-sample feedback before input saturation.
    const u32 width=0x80000000u-(u32)ctrl*0x011f5c28u;
    for(u32 i=0;i<FRAMES;++i){
        if(stage==1){eg+=(32767-eg)>>atkShift;if(eg>=32500){eg=32767;stage=2;}}
        else if(stage==2){eg+=(sust-eg)>>decShift;}
        else if(stage==3){eg-=eg>>relShift;if(eg<4){eg=0;stage=0;}}
        // For EG intensity 0 the coefficient is block-constant: do not
        // recompute cutoff, clamp or square it for every audio sample.
        int fcut=cutoff, g=baseg;
        if(amt){fcut=clamp(cutoff+((eg*amt)>>15),0,127);
            if(fcut!=cutoff)g=60+((fcut*fcut)>>1);}
        int lfo_val=sine(lphase);
        if(lfo_shape==1)lfo_val=tri(lphase);
        else if(lfo_shape==2)lfo_val=pulse(lphase,0x80000000u);
        int pitch_mod=0,filter_mod=0,pwm_mod=0,detune_mod=0;
        if(msrc1 && mdepth1){
            int value=(msrc1==1?lfo_val:(eg-16384));
            int amount=(value*mdepth1)>>15;
            if(mdst1==0)pitch_mod+=amount;
            if(mdst1==1)filter_mod+=amount;
            if(mdst1==2)pwm_mod+=amount;
            if(mdst1==3)detune_mod+=amount;
        }
        if(msrc2 && mdepth2){
            int value=(msrc2==1?lfo_val:(eg-16384));
            int amount=(value*mdepth2)>>15;
            if(mdst2==0)pitch_mod+=amount;
            if(mdst2==1)filter_mod+=amount;
            if(mdst2==2)pwm_mod+=amount;
            if(mdst2==3)detune_mod+=amount;
        }
        int a=0,bb=0;
        // Envelope-based PWM modulation is bounded around original pulse width.
        u32 pulse_width=width;
        if(pwm_mod){
            int shift=clamp(pwm_mod,-100,100)*5000000;
            pulse_width=(u32)clamp((int)(width>>1)+(shift>>1),0,0x7fffffffu)<<1;
        }
        switch(w1){
            case 4:{ // SUPERSAW: five saws total, symmetric +/- detuning
                int sum=saw(ph1)+saw(ss0)+saw(ss1)+saw(ss2)+saw(ss3);
                a=(sum*6554)>>15; // ~= 1/5; bounded to Q15 audio range
                break;
            }
            case 1:a=pulse(ph1,pulse_width);break;
            case 2:a=tri(ph1);if(ctrl)a=folded(a,ctrl);break;
            case 3:a=sine(ph1);break;
            default:a=saw(ph1);if(ctrl){int hi=saw(ph1<<1);a=sat16(a+(((hi-a)*(ctrl*327))>>15));}break;
        }
        // 2 or 3 internal voices per key (not extra OP-1 voice allocations).
        if(unison){
            int l=0,h=0;
            if(w1==1){l=pulse(unilo,pulse_width);h=pulse(unihi,pulse_width);}
            else if(w1==2){l=tri(unilo);h=tri(unihi);}
            else if(w1==3){l=sine(unilo);h=sine(unihi);}
            else{l=saw(unilo);h=saw(unihi);}
            if(unison==1)a=(a+l)>>1;
            else a=((a+l+h)*10923)>>15; // ~= divide by 3, fixed-point
        }
        // OSC2 need not be evaluated if it cannot reach either mixer or
        // OSC1 phase modulation; its phase is still advanced below.
        if(level2 || (w1==3 && ctrl))
            switch(w2){case 1:bb=pulse(ph2,0x80000000u);break;case 2:bb=tri(ph2);break;default:bb=saw(ph2);break;}
        // OSC1 CTRL2 is slow vibrato for every waveform (0.3.12 DSP fix).
        if(w1==3 && ctrl){a=sine(ph1+(u32)(bb*ctrl*128));}
        if(mod==1||mod==3)bb=qmul(a,bb);
        // Keep RNG state advancing, but skip noise mixing when its level is zero.
        u32 rand=noise32(&ns);
        int n=leveln?((int)(rand>>16)-32768):0;
        // Sub: octave 1/2 below OSC1, square. Harmonics: 2nd..5th saw partial.
        int sub=sublevel?pulse(subph,0x80000000u):0;
        int overt=overlevel?saw(ph1*(u32)overharm):0;
        int m=sat16(((a*level1)>>7)+((bb*level2)>>7)+((n*leveln)>>7)
                    +((sub*sublevel)>>7)+((overt*overlevel)>>7));
        m>>=1; // preserve headroom for the three sources
        m=folded(m,clamp(p[FOLD],0,100));
        if(type==4)m=soft(m*2);
        if(filter_mod){
            int adjusted=clamp(fcut+filter_mod,0,127);
            fcut=adjusted;g=60+((adjusted*adjusted)>>1);
        }
        int y=0;
        if(type<=4){
            // Legacy filters: intentionally byte-for-byte unchanged on this path.
            y=filter_one(m,g,damping,&lp,&bp,type==2?1:type==3?2:0);
            if(type==0)y=filter_one(y,g,26000,&lp2,&bp2,0); // 24dB LP
            if(fcut>=127 && (type==0 || type==1))y=m;
            brute_fb=0;
        }else if(type<=7){
            // Steiner-style nonlinear 2-pole SVF with post-filter feedback,
            // filter modes 5=LP, 6=BP, 7=HP. Inspired by Brute behavior,
            // NOT a literal analog circuit simulation.
            int injected=(brute_fb*brute*3)>>7; // bounded FM-1 style gain
            int incoming=soft(clamp(m+injected,-49152,49151));
            int sg=clamp(80+fcut*fcut,80,16384);
            int sd=clamp(29000-p[RES]*255,2500,29000);
            y=filter_one(incoming,sg,sd,&lp,&bp,type==6?1:type==7?2:0);
            // Feedback sample is captured after optional synth distortion.
        }else{
            // Nonlinear feedback 2-pole or 4-pole ladder approximation.
            // Fixed-point saturation and four bounded integrator states.
            int last=type==8?ld4:ld2;
            int q=clamp(p[RES]*260,0,26000);
            int feedback=qmul(last,q);
            int input=soft(sat16(m-feedback-feedback));
            int lg=clamp(100+fcut*fcut,100,16384);
            int first=ladder_pole(input,&ld1,lg);
            int second=ladder_pole(first,&ld2,lg);
            if(type==8){
                int third=ladder_pole(second,&ld3,lg);
                y=ladder_pole(third,&ld4,lg); // LADDER24
            }else y=second; // LADDER12
            brute_fb=0;
        }
        if(e[DIST])y=soft(y*4);
        if(type>=5 && type<=7)brute_fb=sat16(y);
        out[i]=(int)((u32)sat16(y)<<16);
        int vibrato=(sine(lphase)*e[CTRL2])>>15;
        int pitch_offset=((int)(step1>>9)*vibrato)>>4;
        // Pitch modulation: +/- about one semitone, bounded relative to step.
        int pitch_depth=clamp(pitch_mod,-100,100);
        int pitch_delta=((int)(step1>>12)*pitch_depth)>>3;
        u32 prior=ph1;u32 incr=step1+(u32)(pitch_offset+pitch_delta);
        ph1+=incr;ph2+=step2;
        if(w1==4){
            // Every saw shares OSC1 vibrato, with four symmetrical detuned rates.
            u32 spread=(step1>>12)*(u32)clamp(ctrl+detune_mod,0,100);
            u32 half=spread>>1;
            ss0+=incr-spread;ss1+=incr-half;
            ss2+=incr+half;ss3+=incr+spread;
        }
        if(unison){unilo+=incr-ud;unihi+=incr+ud;}
        subph+=(incr>>(e[SUB_OCT]==2?2:1));
        if((mod==2||mod==3)&&ph1<prior)ph2=0;
        lphase+=lfo_increment;
    }
    v->p1=ph1;v->p2=ph2;v->nseed=ns;v->l1phase=lphase;
    v->sub_phase=subph;v->unison_lo=unilo;v->unison_hi=unihi;
    v->supersaw_p[0]=ss0;v->supersaw_p[1]=ss1;
    v->supersaw_p[2]=ss2;v->supersaw_p[3]=ss3;
    v->lp=lp;v->bp=bp;v->lp2=lp2;v->bp2=bp2;v->eg=eg;v->eg_stage=stage;
    v->ld1=ld1;v->ld2=ld2;v->ld3=ld3;v->ld4=ld4;v->brute_feedback=brute_fb;
}

};
