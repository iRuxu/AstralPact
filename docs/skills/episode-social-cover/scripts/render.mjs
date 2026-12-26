import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { layout } from './layout.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { crop43: { type: 'string', default: '480' }, crop34: { type: 'string', default: '608' } },
})
const [episode, still] = positionals
const number = Number(episode)
const crop43 = Number(values.crop43)
const crop34 = Number(values.crop34)
if (positionals.length !== 2 || !Number.isInteger(number) || number < 1 || number > 999) {
  throw Error('从项目根目录运行 node docs/skills/episode-social-cover/scripts/render.mjs 集数 剧照路径 [--crop43=480] [--crop34=608]')
}
if (![crop43, crop34].every(Number.isInteger) || crop43 < 0 || crop43 > 960 || crop34 < 0 || crop34 > 1216) {
  throw Error('裁切起点须为整数，crop43 取 0–960，crop34 取 0–1216')
}
const id = String(number).padStart(3, '0')
const dirs = readdirSync('scripts').filter(d => d.startsWith(id + '-'))
if (dirs.length !== 1) throw Error('请核对 scripts 下该集的唯一目录')
const script = join('scripts', dirs[0], 'index.md')
const heading = readFileSync(script, 'utf8').match(/^#\s*(第[^《\n]+集)《([^》\n]+)》/m)
if (!heading || dirs[0] !== `${id}-${heading[1]}-${heading[2]}`) throw Error('请核对剧本标题和目录名')
const [, episodeName, title] = heading

const chrome = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sources = {
  still: relative(process.cwd(), resolve(still)),
  book: 'assets/other/书封/index.png',
  sky: 'storyboard/opening/关键帧/03-深空寻星.png',
  logo: 'assets/other/片名/index.png',
}
function inspect(file) {
  const info = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', '-g', 'hasAlpha', file], { encoding: 'utf8' })
  const width = Number(info.match(/pixelWidth: (\d+)/)?.[1])
  const height = Number(info.match(/pixelHeight: (\d+)/)?.[1])
  if (!width || !height) throw Error(`无法读取图片，请检查原文件及 Git LFS 状态 ${file}`)
  return { width, height, alpha: info.includes('hasAlpha: yes') }
}
const inputs = {}
const images = {}
for (const [key, file] of Object.entries(sources)) {
  inputs[key] = { file, ...inspect(file), sha256: createHash('sha256').update(readFileSync(file)).digest('hex') }
  images[key] = pathToFileURL(file).href
}
const { book, logo } = inputs
if (book.width !== 3840 || book.height !== 2160 || !book.alpha || !logo.alpha) {
  throw Error('请核对 3840×2160 透明书封与透明字标')
}
if (Math.abs(inputs.still.width / inputs.still.height - 16 / 9) > 0.01) {
  throw Error('当前模板的剧照位是横屏 16:9，请先核对剧照构图')
}
if (inputs.still.width < 3840) console.warn('剧照宽度不足 3840，请核对是否有更清晰的同版素材')

// 每次渲染都在独立目录，交付前可并排比较不同的取景。
mkdirSync('.kacha/tmp', { recursive: true })
const tmp = mkdtempSync(`.kacha/tmp/cover-ep${number}-`)
const dest = join(tmp, 'ep' + number)
const records = join(dest, 'archive/书封制作')
mkdirSync(records, { recursive: true })
const profile = resolve(tmp, 'chrome')
const outputs = []
try {
  for (const { key, width, height, html } of layout({ number, title, crop43, crop34, images })) {
    const overlay = key === 'overlay'
    const page = join(tmp, key + '.html')
    const file = overlay ? join(records, `${id}-${title}.png`)
      : join(dest, `星契${episodeName}-集名书封-${key}.jpg`)
    const png = overlay ? file : join(tmp, key + '.png')
    writeFileSync(page, html)
    execFileSync(chrome, ['--headless', '--no-first-run', '--disable-background-networking',
      '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000',
      '--user-data-dir=' + profile, `--window-size=${width},${height}`,
      '--screenshot=' + resolve(png), pathToFileURL(page).href], { timeout: 60000, stdio: 'pipe' })
    if (!overlay) {
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '98', png, '--out', file])
    }
    const info = inspect(file)
    if (width !== info.width || height !== info.height || info.alpha !== overlay) {
      throw Error('成品尺寸或透明通道异常 ' + file)
    }
    outputs.push({ file: relative(dest, file), ...info })
    console.log(`${width}×${height}  ${file}`)
  }
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
}
const record = { number, title, script, inputs, crop43, crop34, jpegQuality: 98, outputs,
  renderer: 'docs/skills/episode-social-cover/scripts/render.mjs' }
writeFileSync(join(records, 'index.json'), JSON.stringify(record, null, 2) + '\n')
