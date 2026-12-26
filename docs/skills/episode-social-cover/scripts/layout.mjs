// 坐标沿用第三集的三张社媒成图。剧照、透明书封与字标各自保持原比例。
const gold = `<linearGradient id="gold">
  <stop stop-color="#ad6838"/><stop offset=".18" stop-color="#fff4be"/>
  <stop offset=".43" stop-color="#c98548"/><stop offset=".74" stop-color="#fff4cc"/>
  <stop offset="1" stop-color="#bd7431"/>
</linearGradient>`

function caption(number, title, transform) {
  const label = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const digits = String(number).length
  const size = digits === 1 ? 354 : Math.floor(374 / digits)
  const scale = Math.min(1, 4 / [...title].length)
  return `<g transform="${transform}" style="filter:drop-shadow(0 5px 9px #040519)">
    <text x="2370" y="${1900 + Math.round(size * 0.31)}" font-family="Baskerville" font-size="${size}" fill="url(#gold)">${number}</text>
    <path d="M2585 1818v170" stroke="#efd09a" stroke-width="4"/>
    <text x="2642" y="${1900 + 52 * scale}" font-family="Songti SC" font-weight="bold" font-size="${146 * scale}"
      letter-spacing="${9 * scale}" fill="#fff3d7">${label}</text>
  </g>`
}

// 4:3 单独左移字标，3:4 把星空延伸至下半幅，分别沿用原版曲线。
function reflow({ sky, logo }, portrait) {
  const edge = portrait
    ? 'M-10 2275 C690 1750 2020 2410 2890 1650 V3860 H-10Z'
    : 'M-10 2140 C760 1160 3020 2250 3850 950 V2180 H-10Z'
  const star = portrait
    ? 'x="-555" y="1610" width="4000" height="2250"'
    : 'y="940" width="3840" height="2160"'
  const shade = portrait
    ? 'cx="1440" cy="2930" rx="1780" ry="1150"'
    : 'cx="1920" cy="1910" rx="1220" ry="560"'
  const mark = portrait
    ? 'x="360" y="2230" width="2160" height="722"'
    : 'x="860" y="1670" width="1350" height="451"'
  return `<defs>
    <path id="edge" d="${edge}"/>
    <clipPath id="mask"><use href="#edge"/></clipPath>
    <radialGradient id="shade">
      <stop stop-color="#020420" stop-opacity=".94"/>
      <stop offset="1" stop-color="#060825" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g clip-path="url(#mask)">
    <image href="${sky}" ${star}/>
    <ellipse ${shade} fill="url(#shade)"/>
    <use href="#edge" transform="translate(0 28)" fill="none" stroke="url(#gold)" stroke-width="3"/>
  </g>
  <use href="#edge" stroke="url(#gold)" stroke-width="13" fill="none"/>
  <image href="${logo}" ${mark}/>`
}

export function layout({ number, title, crop43, crop34, images }) {
  const photo = (x, width, height) => `<image href="${images.still}" x="${x}" width="${width}"
    height="${height}" preserveAspectRatio="xMidYMin slice"/>`
  const wide = `<image href="${images.book}" width="3840" height="2160"/>`
    + caption(number, title, 'translate(405 0)')
  const titleCenter = 2800 - Math.max(0, 4 - [...title].length) * 155 / 2

  function page(key, width, height, x, layers) {
    return { key, width, height, html: `<!doctype html><meta charset="utf-8">
      <style>*{margin:0}svg{display:block}</style>
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"
        viewBox="${x} 0 ${width} ${height}"><defs>${gold}</defs>${layers}</svg>` }
  }
  return [
    page('16x9', 3840, 2160, 0, photo(0, 3840, 2160) + wide),
    page('4x3', 2880, 2160, 480, photo(480 - crop43, 3840, 2160) + reflow(images, false)
      + caption(number, title, 'translate(-10 0)')),
    page('3x4', 2880, 3840, 0, photo(-crop34, 4096, 2304) + reflow(images, true)
      + caption(number, title, `translate(1440 3340) scale(1.48) translate(-${titleCenter} -1900)`)),
    page('overlay', 3840, 2160, 0, wide),
  ]
}
