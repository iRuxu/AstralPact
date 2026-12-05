import { execFileSync } from 'node:child_process'
import { writeFileSync, unlinkSync } from 'node:fs'

const [baseFile, wideFile, detailFile, output] = process.argv.slice(2)
const width = 3840, height = 2160
function raster(file, size) {
  return execFileSync('ffmpeg', ['-v','error','-i',file,...(size ? ['-vf',size] : []),'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'], { maxBuffer: 100_000_000 })
}
function smooth(t) {
  t = Math.min(1, Math.max(0,t))
  return t*t*(3-2*t)
}
function blend(target, k, source, i, a) {
  for (let ch=0; ch<3; ch++) target[k+ch] = Math.round(target[k+ch]*(1-a)+source[i+ch]*a)
}
// Preserve the already seated actors and architecture in the UHD plate.
// The mask is expressed against the reviewed 810×456 preview.
const plate = raster(baseFile), insert = raster(wideFile)
const border = [[0,700],[145,700],[155,686],[184,682],[213,676],[237,668],[282,646],[290,618],[298,577],[312,569],[317,623],[333,618],[358,595],[389,580],[418,563],[430,538],[443,539],[456,540]]
for (let y=0; y<height; y++) {
  const v=y*456/height
  let i=1
  while(i<border.length-1 && v>border[i][0]) i++
  const [y0,x0]=border[i-1], [y1,x1]=border[i]
  const left=x0+(x1-x0)*(v-y0)/(y1-y0)
  for(let x=Math.max(0,Math.floor((left-7)*width/810)); x<width; x++) {
    const u=x*810/width
    const a=smooth((u-left+6)/10)*smooth((v-142)/12)
    if(a>0) blend(plate,3*(y*width+x),insert,3*(y*width+x),a)
  }
}
// Rebuild the fox's head at full delivery resolution from her registered square detail render.
const factor=width/1664
const edge=Math.round(350*factor)
const ox=Math.round((1300-4)*factor), oy=Math.round((287-2)*factor)
const tile=raster(detailFile,'scale='+edge+':'+edge+':flags=lanczos')
for(let y=0;y<edge;y++) for(let x=0;x<edge;x++) {
  const u=x/edge*350, v=y/edge*350
  const radius=Math.hypot((u-181)/114,(v-154)/135)
  const a=1-smooth((radius-.75)/.32)
  if(a>0) blend(plate,3*((oy+y)*width+ox+x),tile,3*(y*edge+x),a)
}
const raw=output+'.rgb'
writeFileSync(raw,plate)
execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',width+'x'+height,'-i',raw,'-frames:v','1','-update','1',output])
unlinkSync(raw)
