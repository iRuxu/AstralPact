import fs from 'node:fs';
import {execFileSync as run} from 'node:child_process';
const [source, look, match, output] = process.argv.slice(2);
function read(image,small=false) {
  const opts=small?['-vf','scale=720:405:flags=area']:[];
  return run('ffmpeg',['-loglevel','error','-i',image,...opts,'-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:64*1024*1024});
}
function hsv(r,g,b){
  const v=Math.max(r,g,b),min=Math.min(r,g,b),d=v-min;
  const h=(d===0?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4)*60;
  return [(h+360)%360,v?d/v:0,v/255];
}
function smooth(a,b,v){let x=Math.max(0,Math.min(1,(v-a)/(b-a)));return x*x*(3-2*x);}
function toneStats(image){
  const buf=read(image,true), out={};
  for(const [name,h0,h1] of [['gold',14,54],['紫晶',260,344]]){
    const vals=[[],[],[]];
    for(let y=0;y<73;y++) for(let x=25;x<655;x++){
      const i=3*(720*y+x), c=hsv(...buf.subarray(i,i+3));
      if(c[0]<h0||c[0]>h1||c[1]<.20||c[2]<.2||c[2]>.96)continue;
      c.forEach((v,k)=>vals[k].push(v));
    }
    out[name]=vals.map(a=>a.sort((x,y)=>x-y)[a.length>>1]);
  }
  return out;
}
const [old,reference,adjacent]=[source,look,match].map(toneStats), clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const grade={};
for(const key of Object.keys(old)){
  const o=old[key],a=reference[key],b=adjacent[key];
  const mix=i=>.55*a[i]+.45*b[i];
  grade[key]={s:clamp((mix(1)-o[1])*.86,0,key==='gold'?.23:.12),v:clamp((mix(2)-o[2])*.74,0,key==='gold'?.13:.065),h:clamp((mix(0)-o[0])*.42,-5,5)};
}
const dims=run('ffprobe',['-v','error','-show_entries','stream=width,height','-of','csv=p=0:s=x',source],{encoding:'utf8'}).trim();
const [width,height]=dims.split('x').map(Number);
const protectedAreas=[
  [.120,.465,.068,.104,.72],[.235,.264,.050,.089,.83],[.329,.255,.051,.088,.83],
  [.523,.273,.058,.094,.83],[.652,.266,.044,.084,.83],[.796,.298,.066,.092,.83],
  [.338,.684,.072,.031,.93]
];
function materialProtection(x,y){
  let retain=1;
  for(const [cx,cy,rx,ry,strength] of protectedAreas){
    if(Math.abs(x-cx)>rx*1.25||Math.abs(y-cy)>ry*1.25)continue;
    const d=((x-cx)/rx)**2+((y-cy)/ry)**2;
    retain=Math.min(retain,1-strength*(1-smooth(.66,1.5,d)));
  }
  return retain;
}
const buf=read(source),orig=Buffer.from(buf);
for(let i=0;i<buf.length;i+=3){
  let [h,s,v]=hsv(orig[i],orig[i+1],orig[i+2]);
  const gold=smooth(4,17,h)*(1-smooth(47,69,h));
  const purple=smooth(240,270,h)*(1-smooth(336,357,h));
  const gate=smooth(.075,.24,s)*smooth(.045,.24,v)*materialProtection((i/3%width+.5)/width,(Math.floor(i/3/width)+.5)/height);
  const sat=(gold*grade.gold.s+purple*grade['紫晶'].s)*gate;
  const lift=(gold*grade.gold.v+purple*grade['紫晶'].v)*gate;
  h+=(gold*grade.gold.h+purple*grade['紫晶'].h)*gate;
  s+=sat*(1-s)*1.5;
  v+=lift*4*v*(1-v);
  const c=v*s, m=v-c, x=c*(1-Math.abs((h/60)%2-1));
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  for(let k=0;k<3;k++)buf[i+k]=Math.round((rgb[k]+m)*255);
}
run('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgb24','-video_size',dims,'-i','-','-frames:v','1','-c:v','png','-update','1',output],{input:buf});
process.stdout.write(JSON.stringify({source:old,imagegen:reference,adjacent,grade,output:toneStats(output)},null,2));
