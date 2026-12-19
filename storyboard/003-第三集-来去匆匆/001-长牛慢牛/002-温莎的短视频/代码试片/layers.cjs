// Video texture preparation. Source coordinates are in the current UHD storyboard plates.
const fs = require('node:fs'), path = require('node:path')
const {createCanvas, Path2D} = require('@napi-rs/canvas')
const {execFileSync} = require('node:child_process')
const W=3840,H=2160,N=W*H, tmp=process.env.W
function save(name,data){fs.writeFileSync(path.join(tmp,name+'.raw'),data)}
function read(id){
 const dir = path.dirname(__dirname)
 const f=fs.readdirSync(dir).find(s=>s.startsWith('00'+id+'-')&&s.endsWith('.png'))
 return execFileSync('ffmpeg',['-v','error','-i',path.join(dir,f),'-frames:v','1','-pix_fmt','rgba','-f','rawvideo','-'],{maxBuffer:N*5})
}
const source=read(6)
save('studio',source); save('wolf',read(7));save('squirrel',read(8))
const cover=Buffer.alloc(4*N)
const rig=Buffer.alloc(4*N),matte=Buffer.alloc(4*N)
function fill(tex,ch,x,y,k,shape,blur=1.6){
 const ctx=createCanvas(W,H).getContext('2d')
 ctx.translate(x,y);ctx.scale(k,k)
 ctx.fillStyle='white';ctx.fill(new Path2D(shape))
 let a=ctx.getImageData(0,0,W,H).data
 for(let i=0;i<N;i++)tex[i*4+ch]=a[i*4+3]
 if(tex===rig){
   ctx.lineJoin='round';ctx.lineWidth=[26,22,0,15][ch];ctx.strokeStyle='white';ctx.stroke(new Path2D(shape))
   a=ctx.getImageData(0,0,W,H).data
   for(let i=0;i<N;i++)cover[i*4+ch]=a[i*4+3]
 }
}
fill(rig,0,1530,10,1,`M 255 946 Q120 820 108 699 L113 736 105 715 94 620 83 639 96 605 98 561 87 549 97 543 66 481 56 500 60 465 49 482 77 425 58 420 83 414 78 390 104 368 86 372 122 337 110 342 140 310 Q114 310 109 282 Q119 301 146 289 L160 284 Q133 258 151 224 Q147 257 175 268 Q165 201 225 154 Q180 209 194 243 Q206 178 280 113 L237 175 317 105 369 83 350 99 Q420 75 514 86 Q470 85 440 106 Q593 96 672 184 Q622 143 540 158 Q610 154 678 220 Q698 241 717 223 Q704 247 667 237 L695 252 637 232 Q696 282 720 259 L714 272 736 265 Q725 298 684 294 L732 330 696 311 Q725 352 754 326 Q745 357 699 352 Q733 393 755 372 Q743 400 706 393 L729 438 706 419 727 481 Q789 474 789 570 Q788 611 766 612 Q744 692 714 709 L701 755 704 735 694 810 701 900 701 966 675 974 656 860 550 996Z`)
fill(rig,1,932,1140,1,`M131 878 C0 771 34 603 164 499 L248 447 210 385 C147 370 156 236 232 254 L239 201 C215 148 161 88 179 46 C216 6 275 57 327 139 L371 181 Q450 226 469 343 C515 300 568 323 557 381 C644 304 675 417 533 516 Q553 703 420 859 L377 880Z`)
fill(rig,2,1530,10,1,`M231 682 C231 606 241 471 306 471 Q368 457 415 536 Q448 595 500 633 Q468 704 399 715 Q368 784 380 855 Q317 813 279 739 Q245 730 231 682Z`)
fill(rig,3,1530,10,1,`M230 680 L349 600 501 632 C509 712 454 832 382 837 L344 840 Q261 799 230 680Z`)
save('rig',rig)
// Fill hidden areas behind the moving joints using neighbouring materials.
// Compute the closest exterior pixel by successive contour propagation.
const clean=Buffer.from(source)
function plate(ch,x0,y0,x1,y1,limit){
 const d=new Int16Array(N).fill(-1),q=new Int32Array(N)
 let front=0,back=0
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   let i=y*W+x
   if(cover[i*4+ch]<20){d[i]=0;q[back++]=i}
 }
 const steps=[1,-1,W,-W]
 while(front<back){
   const i=q[front++]
   if(d[i]>=limit)continue
   for(const j of steps.map(s=>i+s)){
     if(d[j]!=-1||cover[4*j+ch]<20)continue
     d[j]=1+d[i];q[back++]=j
     let w=0,r=0,g=0,b=0
     for(const s of [1,-1,W,-W,W-1,W+1,-W+1,-W-1]){
       const h=j+s
       if(d[h]<0||d[h]>=d[j])continue
       const at=d[h]===0?h-4*(j-h):h
       r+=clean[4*at];g+=clean[4*at+1];b+=clean[4*at+2];w++
     }
     clean[j*4]=Math.round(r/w);clean[j*4+1]=Math.round(g/w);clean[j*4+2]=Math.round(b/w)
   }
 }
}
plate(0,1510,40,2370,1050,140)
plate(1,920,1120,1640,2050,200)
// On the lower mandible the feathers behind the rim are only exposed when closing.
save('cover',cover)
// Track the red price curve in the plate. Rebuild the unlit screen behind its leading edge.
for(let x=2335;x<3431;x++){
 let y0=0, best=0
 for(let y=173;y<793;y++){
    const i=4*(y*W+x),red=source[i]-source[i+2]
    if(red>best){best=red;y0=y}
 }
 if(best<60)continue
 for(let y=176;y<805;y++){
   const k=4*(y*W+x),d=Math.min(1,Math.max(0,(Math.abs(y-y0)-34)/49))
   const f=Math.min(1,Math.max(0,(x-2335)/21))*Math.min(1,Math.max(0,(3431-x)/42))*(1-d*d*(3-2*d))
   for(let c=0;c<3;c++){
     const ref=4*((y0+87)*W+x)
     let value=source[ref+c]*.38+[36,33,40][c]*.62
     if(source[ref]>71)value=[36,33,40][c]
     clean[k+c]=Math.round(source[k+c]*(1-f)+value*f)
   }
 }
}
save('clean',clean)
const scale=10/3
fill(matte,0,0,0,scale,`M 304 648 L324 506 328 486 366 467 Q377 424 459 287 Q476 259 496 276 L516 91 Q519 30 582 30 L757 30 Q821 29 823 94 L816 284 Q848 313 814 364 L814 374 C857 374 858 430 810 444 L811 447 Q943 460 989 648Z`)
fill(matte,1,0,0,scale,`M332 648 Q371 616 431 520 L471 506 Q535 364 586 286 Q613 250 631 271 L647 89 Q652 22 709 22 L899 22 Q962 24 960 91 L954 353 Q1001 364 1032 450 Q1081 509 1120 648Z`)
fill(matte,2,2790,767,1,`M135 363 Q116 279 161 226 L189 191 Q151 186 165 159 Q184 145 204 164 Q250 79 300 79 L487 82 Q512 81 551 146 Q615 142 604 180 Q650 246 615 365 L559 416 207 405Z`)
fill(matte,3,0,0,scale,`M0 0 H329 Q328 36 354 73 L317 116 307 172 301 212 Q361 259 302 302 L216 364 285 445 Q430 496 477 648 H0Z`)
save('matte',matte)
// Independent UI texture, composited under the fingers in glass coordinates.
const ui=createCanvas(1024,512),g=ui.getContext('2d')
for(let i=0;i<4;i++){
 g.save();g.translate(24,64+i*128);g.strokeStyle='#fff';g.fillStyle='#fff';g.lineJoin='round';g.lineWidth=5
 g.fill(new Path2D('M32 27 L5 0 C-16 -23 14 -44 32 -22 C51 -44 80 -23 59 0Z'))
 g.translate(20,0);g.stroke(new Path2D('M335 20 C287 -7 343 -54 380 -22 Q418 11 366 23 L341 32 344 21Z'))
 g.translate(-20,0);g.font='500 58px "Helvetica Neue", Arial';g.fillText(['128,514','128,536','128,571','128,603'][i],84,18)
 g.fillText(['2,617','2,620','2,625','2,633'][i],432,18)
 g.restore()
}
save('ui',g.getImageData(0,0,1024,512).data)
