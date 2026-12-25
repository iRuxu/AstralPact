// Run from any directory. Node on macOS + Metal. See README.md for dependencies.
const {spawn,execFileSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const c=__dirname,root=path.resolve(c,'../../../../..')
const W=path.join(root,'.kacha/tmp/windsor')
fs.mkdirSync(W,{recursive:true})
const prefix=path.join(root,'dist',path.relative(root,path.dirname(c)))
const title=path.join(path.dirname(prefix),'001-序幕/index-片名动效预览.mp4')
const flac=path.join(c,'sound/温莎的短视频-临时配音.flac')
const whole=path.join(root,'dist/scripts',path.basename(path.dirname(path.dirname(prefix))),'index-第01场-长牛慢牛-代码试片-4k.mp4')
const clip=path.join(prefix,'index-代码试片-4k.mp4')
const env={...process.env,W,STREET:'1',NODE_PATH:path.join(W,'node_modules')}
const opts={cwd:root,env,stdio:'inherit'}
const file=s=>path.join(W,s)
const run=(cmd,args)=>execFileSync(cmd,args,opts)
function proc(cmd,args,stdio){
 const child=spawn(cmd,args,{...opts,stdio})
 const done=new Promise((resolve,reject)=>{
   child.on('error',reject)
   child.on('exit',code=>code===0?resolve():reject(new Error(cmd+' exited '+code)))
 })
 return {child,done}
}
const ff=['-nostdin','-v','error','-y']
const codec=['-c:v','libx264','-crf','15','-preset','fast','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']
const sound=['-c:a','aac','-b:a','256k','-ar','48000','-ac','2','-movflags','+faststart']
async function main(){
 for(const f of [title,flac])fs.accessSync(f)
 if(!fs.existsSync(file('street.mov'))||process.argv.includes('--street')){
   run(process.env.PYTHON || file('street/.venv/bin/python'),[path.join(c,'street/street.py')])
 }
 run('node',[path.join(c,'layers.cjs')])
 run('swiftc',['-O',path.join(c,'render.swift'),'-o',file('render')])
 const background=proc('ffmpeg',[...ff,'-i',file('street.mov'),'-vf','scale=in_color_matrix=bt709:in_range=tv:out_range=pc','-pix_fmt','rgba','-f','rawvideo','-'],['ignore','pipe','inherit'])
 const video=proc(file('render'),[path.join(c,'shot.metal'),...Array.from({length:240},(_,i)=>String(i))],[background.child.stdout,'pipe','inherit'])
 const filters=[
   '[0:v]setsar=1,setpts=PTS-STARTPTS[title]',
   '[1:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,setpts=PTS-STARTPTS[main]',
   '[title][main]concat=n=2:v=1:a=0[v]',
   '[0:a]atrim=end_sample=192000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[metal]',
   '[metal][2:a]concat=n=2:v=0:a=1[a]'
 ].join(';')
 const encode=proc('ffmpeg',[...ff,'-stats','-i',title,'-f','rawvideo','-framerate','24','-video_size','3840x2160','-pixel_format','rgba','-i','-','-i',flac,'-filter_complex',filters,'-map','[v]','-map','[a]',...codec,'-force_key_frames','4,9,11','-r','24',...sound,file('whole.mp4')],[video.child.stdout,'ignore','inherit'])
 await Promise.all([background.done,video.done,encode.done])
 run('ffmpeg',[...ff,'-ss','4','-i',file('whole.mp4'),'-i',flac,'-map','0:v','-map','1:a','-c:v','copy',...sound,file('clip.mp4')])
 for(const [src,dst,n] of [['whole.mp4',whole,336],['clip.mp4',clip,240]]){
   const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file(src)]))
   const [v,a]=info.streams
   if(v.width!==3840||v.height!==2160||v.r_frame_rate!=='24/1'||+v.nb_frames!==n||a.channels!==2||Math.abs(+a.duration-n/24)>.002)throw Error('Check '+src)
   fs.mkdirSync(path.dirname(dst),{recursive:true})
   fs.copyFileSync(file(src),dst)
   console.log(dst)
 }
}
main().catch(err=>{console.error(err);process.exitCode=1})
