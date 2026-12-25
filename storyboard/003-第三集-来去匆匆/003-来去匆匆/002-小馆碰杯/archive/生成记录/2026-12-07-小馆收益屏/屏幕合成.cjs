const fs = require('node:fs'), path = require('node:path'), {execFileSync} = require('node:child_process');
const [scene, textureFile, work] = process.argv.slice(2);
const planes=JSON.parse(fs.readFileSync(path.join(work,'planes.json'),'utf8'));
const readPixels=(f,filter=[]) => execFileSync('ffmpeg',['-v','error','-i',f,'-frames:v','1',...filter,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],{maxBuffer:50e6});
const texture=readPixels(textureFile,["-vf","gblur=sigma=3.0"]), W=3840, H=2160, T=1254;
function perspective(quad){
 const uv=[[0,0],[1,0],[1,1],[0,1]],m=[];
 for(let i=0;i<4;i++){
  const [x,y]=quad[i],[u,v]=uv[i];
  m.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);
 }
 for(let c=0;c<8;c++){
  const p=m.reduce((best,row,i)=>i>=c && Math.abs(row[c])>Math.abs(m[best][c])?i:best,c);[m[c],m[p]]=[m[p],m[c]];
  const pivot=m[c][c]; m[c]=m[c].map(v=>v/pivot);
  for(let i=0;i<8;i++)if(i!==c){const scale=m[i][c];m[i]=m[i].map((v,j)=>v-scale*m[c][j]);}
 }
 return m.map(row=>row[8]);
}
function inside(poly,x,y){
 if(!poly)return false;let result=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)result=!result;
 }
 return result;
}
function transferProfile(sourceFile,destination){
 const chunks=buf=>{const list=[];for(let i=8;i<buf.length;){const n=buf.readUInt32BE(i)+12;list.push(buf.subarray(i,i+n));i+=n;}return list;};
 const color=new Set(['iCCP','sRGB','cHRM','gAMA','cICP']);const type=chunk=>chunk.toString('ascii',4,8);
 const original=chunks(fs.readFileSync(sourceFile)).filter(c=>color.has(type(c)));
 const generated=fs.readFileSync(destination),parts=chunks(generated).filter(c=>!color.has(type(c)));
 fs.writeFileSync(destination,Buffer.concat([generated.subarray(0,8),parts[0],...original,...parts.slice(1)]));
}
for(const frame of new Set(planes.map(s=>s.frame))){
 const file=fs.readdirSync(scene).find(n=>n.startsWith(frame+'-')&&n.endsWith('.png'));
 const original=path.join(scene,file),out=readPixels(original); if(out.length!==4*W*H)throw Error(original);
 for(const {corners,origin,side,cover,grade} of planes.filter(x=>x.frame===frame)){
  const h=perspective(corners);const table=grade==='table';
  const x0=Math.floor(Math.min(...corners.map(a=>a[0]))),x1=Math.ceil(Math.max(...corners.map(a=>a[0])));
  const y0=Math.floor(Math.min(...corners.map(a=>a[1]))),y1=Math.ceil(Math.max(...corners.map(a=>a[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const idx=4*((y+origin[1])*W+x+origin[0]);let n=0;const sum=[0,0,0];const N=4;
   for(let dy=0;dy<N;dy++)for(let dx=0;dx<N;dx++){
    const xx=x+(dx+.5)/N,yy=y+(dy+.5)/N,den=h[6]*xx+h[7]*yy+1;
    const u=(h[0]*xx+h[1]*yy+h[2])/den,v=(h[3]*xx+h[4]*yy+h[5])/den;
    if(u<0||u>1||v<0||v>1||inside(cover,xx,yy))continue;
    const sx=Math.round(4+u*618)+(side==='right'?627:0),sy=Math.round(3+v*1246);
    const i=4*(sy*T+sx),weight=table?.62:.78;
    const light=(table?1:.85)*(.84+.26*(1-v)+.10*u);
    const sheen=(table?15:8)*Math.exp(-Math.pow((u*.5+v-.30)/.19,2));
    const tint=table?[60,46,50]:[34,29,44];
    for(let c=0;c<3;c++)sum[c]+=weight*texture[i+c]+tint[c]*light+sheen*(1-c*.17);
    n++;
   }
   if(n)for(let c=0;c<3;c++)out[idx+c]=Math.round((sum[c]+out[idx+c]*(N*N-n))/(N*N));
  }
 }
 const output=path.join(work,file);
 execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size','3840x2160','-i','pipe:0','-frames:v','1','-update','1',output],{input:out,maxBuffer:50e6});
 transferProfile(original,output);
}
