const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const [basePath,renderPath,outPath]=process.argv.slice(2);
const origin=[2895,170],w=636,h=627;
function pixels(path,filters=[]){return execFileSync('ffmpeg',['-loglevel','error','-i',path,...filters,'-frames:v','1','-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:40e6});}
const base=pixels(basePath),out=Buffer.from(base),edit=pixels(renderPath,['-vf','scale=636:627:flags=lanczos,gblur=sigma=0.68']);
const orig=(x,y,c)=>base[4*((origin[1]+y)*3840+origin[0]+x)+c];
const gen=(x,y,c)=>edit[4*(y*w+x)+c];
const clamp=v=>Math.max(0,Math.min(1,v));
const centerAt=new Float64Array(w);
for(let x=141;x<596;x++){
 let sum=0,weight=0;
 for(let dx=-16;dx<=16;dx++)for(let y=295;y<510;y++){
  const green=orig(x+dx,y,1)-orig(x+dx,y,0);
  if(green>80){const k=Math.max(.05,1-Math.abs(dx)/17);sum+=k*y;weight+=k;}
 }
 centerAt[x]=weight?sum/weight:0;
}
function sample(x,y,c){const y0=Math.floor(y),f=y-y0;return (1-f)*orig(x,y0,c)+f*orig(x,y0+1,c);}
for(let y=185;y<531;y++)for(let x=141;x<596;x++){
 const dst=4*((origin[1]+y)*3840+origin[0]+x);
 const delta=Math.abs(y-centerAt[x]);
 const opacity=clamp((40-delta)/15)*clamp((x-142)/10)*clamp((595-x)/10);
 if(opacity){
  const period=47.1+.0202*x;
  const invalid=sample(x,y+period,0)>93||sample(x,y+period,1)-sample(x,y+period,0)>8;
  for(let c=0;c<3;c++){
   const upper=sample(x,y-period,c),lower=sample(x,y+period,c);
   const pixel=invalid?upper+[2.6,1.2,1.2][c]:(upper+lower)/2;
   out[dst+c]=Math.round(orig(x,y,c)*(1-opacity)+pixel*opacity);
  }
 }
 // Only the first candle stretches vertically. Keep all subsequent opens and closes in place.
 const yr=(x<174&&y<452)?452+(y-452)/1.29:y;
 const y0=Math.floor(yr),yf=yr-y0,read=c=>(1-yf)*gen(x,y0,c)+yf*gen(x,y0+1,c);
 const rr=read(0),gg=read(1),bb=read(2);
 const alpha=clamp((gg-rr+6)/232);
 if(alpha<.018)continue;
 // Extract the LED emission from the generated plate; the original screen grid remains beneath.
 for(let c=0;c<3;c++){
  const C=[25,Math.min(248,gg+8),Math.min(166,bb+28)][c];
  out[dst+c]=Math.round((1-alpha)*out[dst+c]+alpha*C);
 }
}
execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size','3840x2160','-i','pipe:0','-frames:v','1','-update','1',outPath],{input:out,maxBuffer:40e6});
const chunks=b=>{const a=[];for(let i=8;i<b.length;){const n=b.readUInt32BE(i)+12;a.push(b.subarray(i,i+n));i+=n;}return a;};
const color=c=>['iCCP','sRGB','gAMA','cHRM','cICP'].includes(c.toString('ascii',4,8));
const dest=fs.readFileSync(outPath),cs=chunks(dest).filter(c=>!color(c));
fs.writeFileSync(outPath,Buffer.concat([dest.subarray(0,8),cs[0],...chunks(fs.readFileSync(basePath)).filter(color),...cs.slice(1)]));
