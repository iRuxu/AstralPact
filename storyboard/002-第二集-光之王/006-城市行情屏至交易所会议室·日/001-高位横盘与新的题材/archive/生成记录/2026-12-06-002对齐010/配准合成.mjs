import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const [standingPath, seatedSR, left, king, right, out, tabletop='未放方案'] = process.argv.slice(2);
const W=3840,H=2160,smallW=1080,smallH=608,K=W/1664,cap=160*1024*1024;
function raster(path,w,h,gray=false){
  return execFileSync('ffmpeg',['-v','error','-i',path,'-vf',`scale=${w}:${h}:flags=lanczos`,'-pix_fmt',gray?'gray':'rgb24','-f','rawvideo','-'],{maxBuffer:cap});
}
function smooth(a,b,x){const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);}
const ref=raster(standingPath,W,H), seated=raster(seatedSR,W,H);
function blend(a,i,b,j,w){if(w<=0)return;for(let c=0;c<3;c++)a[i+c]=Math.round(a[i+c]+w*(b[j+c]-a[i+c]));}
// Feather each native detail tile around complete faces, avoiding the background at its outer edges.
const inserts=[
 [left,275,263,480,320, [[129,137,97,118],[284,131,106,115]]],
 [king,686,266,320,320, [[158,131,105,117]]],
 [right,954,254,540,360, [[168,139,105,107],[369,154,123,123]]]
];
for(const [src,nx,ny,w,h,ellipses] of inserts){
 const sw=Math.round(w*K),sh=Math.round(h*K),ox=Math.round((nx-4)*K),oy=Math.round((ny-2)*K),p=raster(src,sw,sh);
 for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
  const ux=(x+.5)*w/sw,uy=(y+.5)*h/sh;
  let mask=0;
  for(const [cx,cy,rx,ry] of ellipses){const dist=((ux-cx)/rx)**2+((uy-cy)/ry)**2; mask=Math.max(mask,1-smooth(.85,1.52,dist));}
  mask*=smooth(0,12,ux)*(1-smooth(w-16,w-1,ux))*smooth(0,12,uy)*(1-smooth(h-14,h-1,uy));
  blend(seated,3*((oy+y)*W+ox+x),p,3*(y*sw+x),mask);
 }
}
const shapes=[
 [[202,170],[211,111],[278,110],[301,146],[299,207],[306,211],[302,190],[314,148],[342,108],[387,104],[410,121],[410,174],[424,196],[441,250],[446,335],[445,346],[362,361],[341,381],[303,381],[277,405],[244,401],[233,382],[221,364],[213,342],[210,310],[198,277]],
 [[438,233],[501,223],[501,202],[513,165],[526,116],[552,103],[601,103],[614,143],[633,207],[644,237],[645,347],[629,358],[555,363],[518,387],[470,386],[451,363],[435,324]],
 [[650,184],[666,125],[695,105],[740,109],[757,147],[770,219],[779,249],[802,199],[833,139],[859,126],[894,136],[938,167],[954,216],[960,268],[988,278],[1001,297],[992,316],[974,337],[953,360],[937,392],[903,409],[870,414],[854,431],[830,435],[824,413],[787,409],[753,383],[732,364],[666,354],[640,342],[634,313]],
 [[280,396],[300,389],[387,390],[428,416],[434,437],[419,443],[323,444],[292,432]],
 [[321,459],[378,457],[400,461],[399,511],[370,520],[341,510],[324,491]],
 [[690,458],[811,455],[829,447],[834,465],[822,480],[810,528],[776,532],[684,514],[677,494]]
];
function polygonMask(polys){
 const data=Buffer.alloc(smallW*smallH);
 for(const poly of polys){
  const ymin=Math.max(0,Math.min(...poly.map(p=>p[1]))),ymax=Math.min(smallH-1,Math.max(...poly.map(p=>p[1])));
  for(let y=ymin;y<=ymax;y++){const intersections=[];
   for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [x0,y0]=poly[i],[x1,y1]=poly[j],v=y+.5;
    if((y0>v)!==(y1>v))intersections.push(x0+(v-y0)*(x1-x0)/(y1-y0));
   }
   intersections.sort((a,b)=>a-b);
   for(let i=0;i+1<intersections.length;i+=2)data.fill(255,y*smallW+Math.ceil(intersections[i]),y*smallW+Math.ceil(intersections[i+1]));
  }
 }
 return execFileSync('ffmpeg',['-v','error','-f','rawvideo','-pixel_format','gray','-video_size','1080x608','-i','-','-vf',`gblur=sigma=2,scale=${W}:${H}:flags=bilinear`,'-pix_fmt','gray','-f','rawvideo','-'],{input:data,maxBuffer:cap});
}
const mask=polygonMask(tabletop==='方案在桌' ? shapes.filter((_,i)=>i!==3) : shapes);
// The registered plate supplies the lamp, screen, front table, original leopard and empty chair.
for(let i=0;i<mask.length;i++){if(mask[i])blend(ref,3*i,seated,3*i,mask[i]/255);}
const raw=out+'.rgb';fs.writeFileSync(raw,ref);
try{execFileSync('ffmpeg',['-y','-v','error','-f','rawvideo','-pixel_format','rgb24','-video_size','3840x2160','-i',raw,'-frames:v','1','-pred','mixed','-compression_level','7','-update','1',out]);}
finally{fs.unlinkSync(raw);}
