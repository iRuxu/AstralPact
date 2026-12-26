// 从项目根目录执行 node tools/capcut/share.mjs 星契-3-来去匆匆 [--apply]
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const [episode, flag] = process.argv.slice(2)
assert(/^星契-\d+-.+$/.test(episode) && path.basename(episode) === episode)
const root = path.resolve('dist/capcut')
const pool = path.join(root, episode, '素材')
const apply = flag === '--apply'
const backup = path.resolve('.kacha/tmp/capcut-share', String(Date.now()))
const files = new Map(), media = new Map(), drafts = []
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const list = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(x => !x.startsWith('.')).map(x => path.join(dir,x)) : []
const kinds = ['画面','声音']
for (const kind of kinds) for (const file of list(path.join(pool,kind))) {
    assert(fs.lstatSync(file).isFile())
    media.set(hash(file),file)
}
function register(file, kind, local) {
    if (files.has(file)) return
    const id = hash(file)
    const {name,ext} = path.parse(file)
    const target = media.get(id) || path.join(pool,kind,name+'-'+id.slice(0,12)+ext)
    media.set(id,target)
    files.set(file,{target,id,local})
}
const dirs = list(root).filter(d => d.startsWith(path.join(root,episode+'-')) && fs.existsSync(path.join(d,'draft_info.json')))
assert(dirs.length)
for (const dir of dirs) for (const kind of kinds) {
    for (const file of list(path.join(dir,kind))) register(file,kind,true)
}
for (const dir of dirs) {
    const file = path.join(dir,'draft_info.json')
    const original = fs.readFileSync(file,'utf8')
    const {videos,audios} = JSON.parse(original).materials
    for (const item of [...videos,...audios]) {
        if (!item.path || item.path.startsWith(pool+'/')) continue
        assert(path.isAbsolute(item.path))
        register(item.path, videos.includes(item)?'画面':'声音',false)
    }
    let updated = original
    for (const [src,{target}] of files) updated = updated.replaceAll(JSON.stringify(src),()=>JSON.stringify(target))
    const data = JSON.parse(updated).materials
    for (const item of [...data.videos,...data.audios]) if (item.path) assert(item.path.startsWith(pool+'/') && filesOrPool(item.path))
    drafts.push({file,original,updated})
}
function filesOrPool(file) { return [...media.values()].includes(file) }
console.log({apply,drafts:dirs.length,paths:files.size,unique:media.size,backup})
if (!apply) process.exit()
for (const [src,{target}] of files) {
    fs.mkdirSync(path.dirname(target),{recursive:true})
    if (!fs.existsSync(target)) fs.copyFileSync(src,target,fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE)
}
for (const [id,target] of media) assert.equal(hash(target),id)
fs.mkdirSync(backup,{recursive:true})
fs.writeFileSync(path.join(backup,'mapping.json'),JSON.stringify([...files],null,2))
for (const {file,original,updated} of drafts) {
    if (original === updated) continue
    assert.equal(fs.readFileSync(file,'utf8'),original)
    fs.writeFileSync(path.join(backup,path.basename(path.dirname(file))+'.json'),original)
    fs.writeFileSync(file+'.share',updated,{flag:'wx'})
    fs.renameSync(file+'.share',file)
}
for (const [src,{target,id,local}] of files) {
    if (!local || fs.realpathSync(src) === target) continue
    assert.equal(hash(src),id)
    fs.symlinkSync(path.relative(path.dirname(src),target),src+'.share')
    fs.renameSync(src+'.share',src)
    assert.equal(fs.realpathSync(src),target)
}
console.log('Verified', [...media.values()].reduce((n,f)=>n+fs.statSync(f).size,0),'bytes')
