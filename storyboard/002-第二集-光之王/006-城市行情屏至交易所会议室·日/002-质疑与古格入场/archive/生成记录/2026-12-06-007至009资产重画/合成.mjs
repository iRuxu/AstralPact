import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const [backdrop,p7,p8,p9,facePath,outdir]=process.argv.slice(2);
const options={maxBuffer:160*1024*1024};
function pixels(path,w,h){
  return execFileSync('ffmpeg',['-v','error','-i',path,'-vf',`scale=${w}:${h}:flags=lanczos`,'-pix_fmt','rgb24','-f','rawvideo','-'],options);
}
function save(path,data,w,h){
  const raw=path+'.rgb';
  fs.writeFileSync(raw,data);
  try{
    execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',`${w}x${h}`,'-i',raw,'-frames:v','1','-update','1',path],options);
  }finally{fs.unlinkSync(raw);}
}
function smooth(a,b,v){let k=Math.max(0,Math.min(1,(v-a)/(b-a)));return k*k*(3-2*k);}
function blend(base,i,layer,j,a){
  if(a<=0)return;
  for(let c=0;c<3;c++)base[i+c]=Math.round(base[i+c]+a*(layer[j+c]-base[i+c]));
}
const W=3840,H=2160,scale=W/1664, X=Math.round((500-4)*scale),Y=Math.round((34-2)*scale),
  PW=Math.round(672*scale),PH=Math.round(896*scale);
const base=pixels(backdrop,W,H);
const [closed,crack,cross]=[p7,p8,p9].map(p=>pixels(p,PW,PH));
const sx=PW/1086,sy=PH/1448,fw=Math.round(396*sx),fh=Math.round(396*sy);
const face=pixels(facePath,fw,fh),fx=Math.round(405*sx),fy=Math.round(173*sy);
for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
  const lx=(x+.5)/fw*396,ly=(y+.5)/fh*396;
  const mask=smooth(16,52,lx)*(1-smooth(336,379,lx))*smooth(30,57,ly)*(1-smooth(303,375,ly));
  blend(cross,3*((y+fy)*PW+x+fx),face,3*(y*fw+x),mask);
}
// During the early push she is behind the slit. Use her later face with a small
// depth shift to keep her eye line and proportions continuous as the doors open.
for(let y=Math.floor(215*sy);y<Math.ceil(600*sy);y++)for(let x=Math.floor(519*sx);x<Math.ceil(596*sx);x++){
  const px=(x+.5)/sx,py=(y+.5)/sy;
  const a=smooth(521.8,523.8,px)*(1-smooth(591.8,594.5,px))*smooth(219,235,py)*(1-smooth(510,597,py));
  const srcX=Math.round((600+(px-591)/.968)*sx-.5),srcY=Math.round((927+(py-924)/.968)*sy-.5);
  blend(crack,3*(y*PW+x),cross,3*(srcY*PW+srcX),a);
}
const common=Buffer.from(base);
function compose(out,layer,phase){
  for(let y=0;y<PH;y++)for(let x=0;x<PW;x++){
    const tx=(x+.5)*672/PW,ty=(y+.5)*896/PH;
    const a=phase? smooth(14,53,tx)*(1-smooth(634,661,tx))*smooth(55,106,ty)*(1-smooth(745,872,ty)):
      smooth(1,44,tx)*(1-smooth(628,671,tx))*smooth(1,39,ty)*(1-smooth(841,895,ty));
    blend(out,3*((y+Y)*W+X+x),layer,3*(y*PW+x),a);
  }
}
compose(common,closed,false);
save(outdir+'/007.png',common,W,H);
for(const [name,layer] of [['008',crack],['009',cross]]){
  const frame=Buffer.from(common);compose(frame,layer,true); save(outdir+'/'+name+'.png',frame,W,H);
}
