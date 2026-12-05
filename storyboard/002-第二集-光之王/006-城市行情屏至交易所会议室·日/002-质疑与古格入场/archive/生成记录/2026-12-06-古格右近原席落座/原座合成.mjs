import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const [mode,background,action,detail,out]=process.argv.slice(2);
const W=3840,H=2160,K=W/1664,cap=200*1024*1024;
const read=(path,filter)=>execFileSync('ffmpeg',['-v','error','-i',path,'-vf',filter,'-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:cap});
const backdrop=read(background,'scale=3840:2160:flags=lanczos');
const pose=read(action,'scale=3840:2160:flags=lanczos');
const plates={A:[432,1216,77,159,187,126,159],M:[480,1000,217,147,168,132,153],B:[432,1220,241,201,170,133,156]};
const shapes={
 A:[[634,111],[657,81],[661,60],[699,60],[723,101],[751,135],[766,169],[776,222],[801,231],[805,264],[790,298],[805,325],[823,387],[823,471],[534,471],[541,433],[559,387],[538,368],[538,351],[569,332],[588,294],[611,238],[621,189],[649,162],[648,151],[634,148],[631,139]],
 M:[[517,117],[561,120],[596,143],[623,154],[662,181],[694,195],[718,224],[735,239],[749,263],[760,321],[748,358],[739,375],[761,383],[778,411],[786,471],[504,471],[515,435],[551,388],[572,382],[578,365],[552,349],[545,337],[550,321],[565,302],[586,284],[565,269],[551,244],[548,228],[521,227],[518,209],[524,186]],
 B:[[652,190],[671,165],[690,150],[695,132],[725,132],[743,166],[756,189],[767,214],[776,242],[778,280],[769,316],[764,345],[749,380],[770,392],[781,420],[782,471],[501,471],[521,434],[553,392],[581,383],[588,359],[580,353],[549,348],[524,344],[523,331],[550,317],[599,304],[626,295],[647,266],[654,248],[667,231],[668,217],[651,212]]
};
const smooth=(a,b,x)=>{let f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
function blend(dest,i,src,j,w){
 if(w<=0)return;
 for(let c=0;c<3;c++)dest[i+c]=Math.round(dest[i+c]+w*(src[j+c]-dest[i+c]));
}
const [size,ox,oy,cx,cy,rx,ry]=plates[mode],side=Math.round(size*K),det=read(detail,`scale=${side}:${side}:flags=lanczos`),dx=Math.round((ox-4)*K),dy=Math.round((oy-2)*K);
for(let y=0;y<side;y++)for(let x=0;x<side;x++){
 const lx=(x+.5)/K,ly=(y+.5)/K;
 let a=1-smooth(.98,1.8,((lx-cx)/rx)**2+((ly-cy)/ry)**2);
 a*=smooth(0,14,lx)*(1-smooth(size-16,size,lx))*smooth(0,12,ly)*(1-smooth(size-18,size,ly));
 blend(pose,3*((dy+y)*W+dx+x),det,3*(y*side+x),a);
}
const mw=836,mh=471,mask=Buffer.alloc(mw*mh),shape=shapes[mode];
for(let y=0;y<mh;y++){const xs=[];
 for(let j=0,l=shape.length-1;j<shape.length;l=j++){
  const [x1,y1]=shape[l],[x2,y2]=shape[j],yy=y+.5;
  if((y1>yy)!=(y2>yy))xs.push(x1+(yy-y1)*(x2-x1)/(y2-y1));
 }xs.sort((a,b)=>a-b);
 for(let j=0;j+1<xs.length;j+=2)mask.fill(255,y*mw+Math.floor(xs[j]),y*mw+Math.ceil(xs[j+1]));
}
const feather=execFileSync('ffmpeg',['-v','error','-f','rawvideo','-pix_fmt','gray','-s','836x471','-i','-','-vf','gblur=sigma=1.4,scale=3840:2160:flags=bilinear','-pix_fmt','gray','-f','rawvideo','-'],{input:mask,maxBuffer:cap});
for(let i=0;i<feather.length;i++){if(!feather[i])continue;
 let a=feather[i]/255;
 if(mode==='M'){
   const x=(i%W)*836/W,y=Math.floor(i/W)*471/H;
   const edge=smooth(675,710,x)*smooth(183,205,y)*(1-smooth(315,343,y));
   if(edge){
     const j=i*3,r=pose[j],g=pose[j+1],b=pose[j+2];
     const velvet=smooth(3,25,r-Math.max(g,b))*(1-smooth(.26,.47,(g-b)/Math.max(1,r-Math.min(g,b))));
     a*=1-edge*(1-velvet);
   }
 }
 blend(backdrop,i*3,pose,i*3,a);}
const raw=out+'.rgb';fs.writeFileSync(raw,backdrop);
try{execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','3840x2160','-i',raw,'-frames:v','1','-compression_level','8','-pred','mixed','-update','1',out]);}finally{fs.unlinkSync(raw);}
