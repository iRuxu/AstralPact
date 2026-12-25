#include <metal_stdlib>
using namespace metal;
typedef texture2d<float,access::sample> Tex;
typedef texture2d<float,access::write> Target;
constexpr sampler bilinear(coord::pixel,address::clamp_to_edge,filter::linear);
#define S(a,p) a.sample(bilinear,p)
#define sm smoothstep
float sq(float a){return a*a;}
float bell(float t,float at,float w){return exp(-sq((t-at)/w));}
float spot(float2 p,float2 c,float2 radii){float2 a=(p-c)/radii;return exp(-dot(a,a));}
float2 rot(float2 p,float a){return float2(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
float3 soft(Tex img,float2 p,float r){
 return (S(img,p+float2(r,r)).rgb+S(img,p-float2(r,r)).rgb+S(img,p+float2(-r,r)).rgb+S(img,p+float2(r,-r)).rgb)*.25;
}
// Local articulation clock shared by the master and both phone projections.
float syllable(float t,float a,float peak,float end){return sm(a,peak,t)*(1-sm(peak,end,t));}
float speech(float t){
 return saturate(.09+.60*syllable(t,.39,.55,.69)+.43*syllable(t,.64,.78,.91)
 +.83*syllable(t,.84,1.05,1.25)+.45*syllable(t,1.15,1.33,1.56)+.78*syllable(t,1.46,1.71,1.99)
 +.97*syllable(t,2.14,2.33,2.55)+.73*syllable(t,2.48,2.71,3.01)
 +.95*syllable(t,3.46,3.64,3.82)+.77*syllable(t,3.76,3.99,4.28));
}
float blinkAt(float t,float at){return sm(at-.068,at,t)*(1-sm(at+.028,at+.14,t));}
float3 eye(Tex src,float2 p,float t,float3 color,bool lens){
 float2 base=float2(1530,10);
 float2 ctr=lens?float2(507,483):float2(190,545);
 float2 a=p-ctr-base;
 float x=lens?(a.x+73)/147.:(a.x+70)/121.;
 if(x<0||x>1)return color;
 float u=4*x*(1-x);
 float top=lens?mix(34.,-22.,x)-22*u:mix(2.,7.,x)-21*u;
 float low=lens?mix(34.,-22.,x)+26*u:mix(2.,7.,x)+26*u;
 float blink=max(blinkAt(t,2.068),blinkAt(t,3.245));
 float lift=5*bell(t,.88,.32)+7*bell(t,3.58,.22);
 float gap=mix(top-lift*u,low,blink);
 float v=a.y-top, w=gap-top;
 float bound=sm(0.,.12,x)*(1.-sm(.88,1.,x));
 if(v < -55 || a.y>low+4)return color;
 float look=4.3*(sm(.14,.215,t)-sm(.61,.67,t))-3.4*(sm(2.77,2.84,t)-sm(3.17,3.25,t));
 float3 c=S(src,p-float2(look,1.5*sin(5*t))*u*sm(0.,10.,v)*sm(0.,8.,low-a.y)).rgb;
 // Lid rotates down over the iris. Preserve the dark rim and the monocle.
 float dist=a.y-gap;
 float lidV=dist*(dist < -7 ? 43./max(20.,43.+w):1.);
 float3 lid=S(src,p+float2(0,lidV-v)).rgb;
 lid*=1.-.26*blink*sm(-45.,-2.,dist);
 c=mix(lid,c,sm(-2.,1.,dist));
 c*=1.-.57*bell(dist,-1.,3.)*blink;
 return mix(color,c,bound*sm(-52.,-25.,v)*sm(-4.,1.,low-a.y));
}
// Camera ray in the local tangent frame of the head. The beak sits forward of the
// cheek shell, the ear cup sits back against the skull. Inverse pitch, yaw and roll.
float2 headUV(float2 p,float t,float pitch,float yaw,float roll,float2 trans){
 float2 center=float2(1940,531);
 float2 a=rot(p-center-trans,-roll);
 float2 q=a;
 for(int i=0;i<3;i++){
   float z=245*sqrt(max(.08,1.-sq(q.x/371.)-sq(q.y/494.)))
      +138*spot(q,float2(-89,147),float2(135,211));
   q=(a*(1.-(yaw*q.x+pitch*q.y)/3900.)-float2(yaw,pitch)*z)/cos(float2(yaw,pitch));
 }
 return center+q;
}
float3 face(Tex src,Tex clean,Tex rig,float2 p,float t,float pitch){
 float3 c=S(src,p).rgb;
 float2 a=p-float2(1530,10);
 if(a.x>210 && a.x<523 && a.y>465 && a.y<880){
    // Mandible hinges behind the hook. The posterior rim and tongue are hidden
    // behind the upper bill at rest, exposing the shadowed throat beneath.
    float open=speech(t), close=1.-open;
    float hinge=667.-.20*(a.x-350.);
    float angle=.718*close;
    float2 lower=p;
    lower.y+=(a.y-hinge)*(1./(cos(angle)-.47*sin(angle))-1.);
    float2 r=a-float2(363,641);
    float z=length(r/float2(141,199));
    float2 tex=float2(1530+353,10+641)+r*(1.+.35*(1.08-z));
    tex=float2(p.x+52.*(1.-sm(.5,1.07,z)),max(864.+(1.-z)*134.,p.y));
    tex.x=max(1921.,tex.x);
    float3 throat=S(src,tex).rgb*(.84+.16*sm(.6,1.05,z));
    c=mix(c,throat,(1.-sm(1.,1.08,z))*sm(630.,676.,a.y));
    
    float3 beak=S(src,lower).rgb;
    c=mix(c,beak*(1.-.27*close)*float3(1.,1.-.08*close,1.-.16*close),sm(.1,.9,S(rig,lower).a));
    float2 hook=p-float2(-1,10)*close*sm(560.,825.,a.y);
    c=mix(c,S(src,hook).rgb,sm(.05,.95,S(rig,hook).b));
 }
 if(a.y>370&&a.y<610){
   c=eye(src,p,t,c,false);c=eye(src,p,t,c,true);
   float2 glass=a-float2(507,478);
   float g=length(glass/float2(104,105));
   c+=float3(.25,.21,.14)*bell(glass.x+.42*glass.y,-182.+365.*sm(1.9,2.88,t)+pitch*180,18.)*(1.-sm(.86,.99,g));
   c+=float3(.43,.31,.14)*bell(g,1.03,.039)*bell(glass.x,160.*sin(t*5.),19.);
 }
 c+=float3(.16,.018,.012)*spot(a,float2(776,548),float2(38))*(.4+.6*speech(t));
 return c;
}
float3 chart(Tex src,Tex clean,float2 p,float3 col,float t){
 // Coordinates of the chart are measured on a 1152-wide proof.
 if(p.x<701||p.x>1029||p.y>249||p.y<53)return col;
 float x=p.x;
 float endX=714.+125.*sm(-.2,1.8,t)+79.*sm(1.94,2.89,t)+99.*sm(3.28,4.27,t);
 float red=sm(.058,.31,col.r-max(col.b,col.g))*sm(702.,712.,x);
 float3 back=S(clean,p/.3).rgb; back=mix(back,float3(.147,.134,.159),sm(.018,.097,back.r-back.b)*sm(920.,985.,p.x)*(1.-sm(110.,145.,p.y)));
 float visible=1.-sm(endX-1.,endX+2.,x);
 float3 c=mix(col,back,1.-visible);
 c+=red*float3(.65,.52,.27)*bell(x,endX,4.)*visible;
 c+=red*float3(.19,.084,.046)*bell(x,endX,21.)*visible;
 return c;
}
kernel void stage(Tex src[[texture(0)]],Tex clean[[texture(1)]],Tex rig[[texture(2)]],Tex cover[[texture(4)]],Target out[[texture(3)]],constant float& clock[[buffer(0)]],uint2 gid[[thread_position_in_grid]]){
 float t=clock<5?clock:clock-4.65;
 float2 p=float2(gid)+.5;
 float2 v=p*.3;
 float nod=bell(t,2.74,.16)+1.20*bell(t,4.04,.185);
 float lift=bell(t,2.29,.23)+bell(t,3.64,.265);
 float pitch=.113*nod-.067*lift+.028*bell(t,1.14,.22)-.02*sin(3.7*t);
 float yaw=.068*sin(t*2.52-.6)+.039*lift;
 float roll=.052*sin(t*2.06-.55)-.036*lift+.032*nod;
 float sway=12.*sin(t*1.65-.54)+5.*sin(t*3.4);
 float breath=6.*sin(t*3.5)+6.*nod;
 float2 trans=float2(sway+56*yaw,breath+82*pitch-6);
 // Root is anchored to the desktop, spine motion tapers off at the shoulders.
 float torso=sm(248.,338.,v.y)*(1.-sm(424.,603.,v.y))*(1.-sm(144.,235.,abs(v.x-587.)));
 float2 b=p-torso*float2(sway*.65,breath);
 float3 c=S(src,b).rgb;
 if(v.x>460&&v.x<713&&v.y<319){
   float2 h=headUV(p,t,pitch,yaw,roll,trans);
   float neck=sm(204.,281.,v.y);
   h=mix(h,b,neck);
   float3 base=mix(S(src,b).rgb,soft(clean,b,2.),sm(.1,.9,S(cover,b).r)*(1.-sm(250.,273.,v.y)));
   if(v.y<197.&&v.x>472.&&v.x<703.){
      float3 board=mix(S(src,float2(461.,v.y)/.3).rgb,S(src,float2(709.,v.y)/.3).rgb,sm(486.,675.,v.x));
      float mask=sm(463.,485.,v.x)*(1.-sm(675.,702.,v.x))*(1.-sm(178.,197.,v.y))*sm(19.,27.,v.y);
      base=mix(base,board,mask);
   }
   float3 f=face(src,clean,rig,h,t,pitch);
   float alpha=S(rig,h).r;
   if(h.y>674.&&h.x<1770. && h.x>1510.)alpha*=sm(-.02,.09,f.g-f.b);
   if(h.y>767.&&h.x>2150.)alpha*=sm(-.025,.07,f.g-f.b);
   if(v.y>241.)base=mix(base,S(src,b).rgb,sm(241.,277.,v.y));
   c=mix(base,f,alpha);
 }
 // The articulated forearm pivots at the planted elbow. Gesture reaches out
 // with the stressed syllables, wrist supination lags the forearm.
 if(v.x>241&&v.x<518&&v.y>279&&v.y<607){
    float reach=.74*bell(t,1.01,.39)+bell(t,2.32,.33)+1.2*bell(t,3.68,.42);
    float swing=.077-.17*reach-.043*sm(.17,1.24,t)+.075*sm(4.2,4.96,t);
    float2 elbow=float2(1191,1981);
    float2 arm=p-elbow;
    float aw=1.-sm(1630.,2020.,p.y);
    float depth=140*reach-82;
    float2 local=rot(arm*(1.-aw*depth/2900.),-swing*aw);
    local.y+=(34.*reach-17.)*aw;
    float2 wrist=float2(1322,1695);
    float twist=.089*sin(3.18*t-.2)+.063*nod;
    float2 w=rot(local+elbow-wrist,twist*aw)+wrist;
    float a=S(rig,w).g;
    float3 material=S(clean,p).rgb;
    float edge=376.-.344*(v.y-367.);
    material=mix(S(src,p).rgb,material,sm(.06,.94,S(cover,p).g));
    if(v.y<549.&&v.x>288.){
       float3 wall=S(src,float2(307.+.28*(v.x-320.),v.y)/.3).rgb;
       float3 suit=S(src,float2(421.+.45*(v.x-389.),350.+.32*(v.y-354.))/.3).rgb;
       float3 trim=float3(.95,.62,.34)*bell(v.x,edge,1.26)+float3(.28,.16,.09)*bell(v.x,edge,3.5);
       float3 fill=mix(wall,suit,sm(edge-1.,edge+1.,v.x))+trim;
       float use=sm(291.,319.,v.x)*(1.-sm(519.,549.,v.y))*sm(335.,348.,v.y)*(1.-sm(455.,483.,v.x));
       material=mix(material,fill,use);
    }
    c=mix(c,mix(material,S(src,w).rgb*(1.+.04*reach),a),sm(287.,309.,v.y)*(1.-sm(563.,604.,v.y)));
 }
 c=chart(src,clean,v,c,t);
 out.write(float4(c,1),gid);
}
// CAMERA PASS. World-space coordinates below are in 1152x648 film gate units.
float blurMask(Tex matt,float2 p,float r,int ch){
 float2 a=float2(1.,1.)*r,b=float2(-r,r);
 return .2*(S(matt,p)[ch]+S(matt,p+a)[ch]+S(matt,p-a)[ch]+S(matt,p+b)[ch]+S(matt,p-b)[ch]);
}
float3 screen(Tex image,Tex live,Tex ui,float2 p,float t,bool last){
 float2 uv=p/.3;
 float3 c=S(image,uv).rgb;
 float y=p.y;
 float left=last?663.8-.078*(y-100.):529.8-.082*(y-109.);
 float right=last?942.-.032*(y-97.):804.6-.039*(y-108.);
 float x=(p.x-left)/(right-left);
 float top=last?101.8+.7*x:108.+1.2*x;
 float bottom=last?427.+4*x:429.+4.5*x;
 float v=(y-top)/(bottom-top);
 if(x>0&&x<1&&v>0&&v<1){
    // Perspective-correct match to the screen aperture. The image occupies
    // the central part of the landscape master, with reflections above it.
    float2 film=float2(578.+(x-.468)*621.,v*665.-9.);
    float3 show=soft(live,film/.3,.58);
    float edge=sm(0.,.018,x)*(1.-sm(.983,1.,x))*sm(.008,.056,v)*(1.-sm(.976,1.,v));
    c=mix(c,show,edge);
    c+=float3(.055,.061,.075)*bell(x+.33*v,.18+.18*sin(t*1.63),.095)*sm(.8,.99,1.-v*.46);
 }
 // Swap to the looped progress bar, moving at the same rate as the presenter.
 float2 lo=last?float2(683.5,456.3):float2(545.6,458.8);
 float2 q=p-lo;q.y-=q.x*.015;
 if(q.x> -8 && q.x<139 && abs(q.y)<8){
   float2 base=lo+float2(q.x,8.+q.x*.015);
   float line=(1.-sm(1.14,2.4,length(float2(max(0.,abs(q.x-64.)-64.),q.y))));
   float pos=128.*saturate((t-4.65)/5.);
   float dotA=1.-sm(4.62,5.33,length(q-float2(pos,0)));
   c=mix(c,mix(S(image,base/.3).rgb,mix(float3(.32,.3,.34),float3(.99),1.-sm(pos,pos+1.,q.x)),line),1.-sm(5.7,8.,abs(q.y)));
   c=mix(c,float3(1,.99,.98),dotA);
 }
 int id=t<5.68?0:t<6.42?1:t<7.53?2:3;
 float tick=bell(t,5.72,.085)+bell(t,6.46,.085)+bell(t,7.57,.085);
 float2 g=p-(last?float2(649,504):float2(511,505));
 g.y-=g.x*.018;
 g.x+=.047*g.y;
 g.y+=tick*1.6;
 if(g.x>0&&g.x<182&&abs(g.y)<17){
   float4 label=S(ui,float2(g.x*3.62,g.y*3.62+64.+float(id)*128));
   c=mix(c,g.x<26.?float3(1.,.28,.31):float3(.98,.96,.96),label.a*.96);
 }
 return c;
}
float3 traffic(Tex wolf,Tex matt,float2 p,float sec){
 float3 bg=S(wolf,p/.3).rgb;
 if(p.x<685.||p.y<212.)return bg;
 // The approaching vehicle follows the road vanishing point.
 float2 vp=float2(1080,206);
 float2 q=vp+(p-vp)*(1.-.147*sec);
 float m=(blurMask(matt,q/.3,4.7,2)+blurMask(matt,q/.3,8.,2))*.5;
 float old=sm(854.,877.,p.x)*(1.-sm(1023.,1046.,p.x))*sm(223.,249.,p.y)*(1.-sm(353.,372.,p.y));
 if(old>.0){
   float2 road=float2(1025.+(p.x-867.)*.33,245.+(p.y-251.)*.73);
   float3 pavement=soft(wolf,road/.3,9.);
   float3 shop=soft(wolf,float2(p.x,218.+.38*(p.y-216.))/.3,7.);
   bg=mix(bg,mix(shop,pavement,sm(251.,291.,p.y+.34*(p.x-946.))),old);
 }
 float3 car=S(wolf,q/.3).rgb;
 float shade=spot(q,float2(950,349),float2(74,10));
 bg*=1.-.34*shade;
 return mix(bg,car,m);
}
kernel void lens(Tex live[[texture(0)]],Tex wolf[[texture(1)]],Tex street[[texture(2)]],Tex matte[[texture(3)]],Tex ui[[texture(4)]],Target out[[texture(5)]],constant float& t[[buffer(0)]],uint2 gid[[thread_position_in_grid]]){
 float2 p=(float2(gid)+.5)*.3;
 if(t<5.){
   // Push in gently, landing on the two accented words. Keep the crest in frame.
   float advance=.52*sm(-.4,4.69,t)+.48*t/5.;
   float2 pivot=float2(585.,106.);
   float2 q=pivot+(p-pivot)/(1.014+.108*advance)+float2(3.6*sin(t*1.3),2.4*sin(t*2.1));
   float3 c=S(live,q/.3).rgb;
   float glint=bell(q.x+.31*q.y,147.+196.*sm(-.35,4.31,t),29.);
   c+=float3(.032,.043,.060)*glint*exp(-q.y/318.);
   c*=.06+.94*sm(-.04,.31,t);
   out.write(float4(c,1),gid);
   return;
 }
 bool last=t>=7.;
 float sec=last?t-7.:t-5.;
 float2 uv;
 if(!last){
   float back=1.-pow(saturate(1.-sec/2.12),2.46);
   float zoom=mix(1.94,1.165,back);
   float2 center=mix(float2(639,243),float2(515.,319.),back);
   uv=(p-float2(576,324))/zoom+center;
 }else{
   float drive=.42*sec/3.+.58*sm(.26,2.94,sec);
   float zoom=1.163+.217*drive;
   float2 center=mix(float2(647,319),float2(447,261),drive);
   uv=(p-float2(576,324))/zoom+center;
 }
 float sway=sin(4.3*t)+.29*sin(t*11.2);
 float2 hand=last?float2(788,361):float2(651,361);
 float2 phone=hand+rot(uv-hand,.006*sway)+float2(2.7*sway,3.2*sin(4.47*t)+1.08*sin(t*9.1));
 float3 c;
 float near=0;
 if(!last){
    float2 a=uv/.3;
    c=traffic(wolf,matte,uv,sec);
    float shoulder=blurMask(matte,a,4.,3);
    c=mix(c,S(wolf,a+float2(6.*sin(sec*3.),4.*sec)).rgb,shoulder);
    float2 m=phone;
    // The thumb nearly reaches the icon and rests just below it.
    float amt=sm(.22,1.42,sec)-.11*sm(1.52,1.93,sec);
    if(m.y>449&&m.x>674){
       float f=sm(463.,486.,m.y)*sm(685.,706.,m.x)*(1.-sm(745.,778.,m.x))*(1.-sm(505.,611.,m.y));
       m-=float2(5.,6.)*(1.-amt)*f;
    }
    float3 displayColor=screen(wolf,live,ui,m,t,false);
    near=max(blurMask(matte,phone/.3,2.,0),blurMask(matte,a,3.,0));
    c=mix(c,displayColor,near);
 }else{
    float2 a=uv/.3;
    float3 back=S(street,a).rgb;
    float3 displayColor=screen(street,live,ui,phone,t,true);
    near=max(blurMask(matte,phone/.3,2.,1),blurMask(matte,a,3.,1));
    c=mix(back,displayColor,near);
 }
 out.write(float4(c,last?near:1.),gid);
}
// Circular aperture with foreground occlusion. Highlights accumulate in linear light.
kernel void dof(Tex scene[[texture(0)]],Target out[[texture(1)]],constant float& t[[buffer(0)]],uint2 gid[[thread_position_in_grid]]){
 float2 p=float2(gid)+.5;
 float4 base=S(scene,p);
 float focus=sm(7.59,8.94,t);
 float rNear=focus*31.5;
 float rFar=22.8*(1.-focus);
 float3 sum=0;float total=0;
 float2 d=float2(1,0);
 for(int i=0;i<80;i++){
    float f=sqrt((i+.35)/80.);
    float4 v=S(scene,p+d*(f*mix(rFar,rNear,base.a)));
    float weight=base.a>.5?1.:1.-v.a;
    if(base.a<.5&&rNear>1.){
       float4 fg=S(scene,p+d*(f*rNear));
       v=mix(v,fg,fg.a);weight=mix(weight,1.,fg.a);
    }
    sum+=weight*v.rgb*v.rgb;total+=weight;
    d=float2(-.737369*d.x-.67549*d.y,.67549*d.x-.737369*d.y);
 }
 out.write(float4(sqrt(sum/max(.01,total)),1),gid);
}
kernel void integrate(Tex a[[texture(0)]],Tex b[[texture(1)]],Tex c[[texture(2)]],Tex d[[texture(3)]],Tex e[[texture(4)]],Target out[[texture(5)]],uint2 gid[[thread_position_in_grid]]){
 float2 p=float2(gid)+.5;
 float4 q=(S(a,p)+S(b,p)+S(c,p)+S(d,p)+S(e,p))*.2;
 out.write(q,gid);
}
