import { readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const index = await readFile(new URL('index.html', dist), 'utf8')
const script = index.match(/<script\b[^>]*?src="([^"]+)"[^>]*><\/script>/)
const stylesheet = index.match(/<link\b(?=[^>]*rel="stylesheet")[^>]*?href="([^"]+)"[^>]*>/)

if (!script || !stylesheet) throw new Error('请先执行 Vite 构建，确认生成的入口包含 JS 和 CSS。')

const code = await readFile(new URL(script[1], dist), 'utf8')
const css = await readFile(new URL(stylesheet[1], dist), 'utf8')
const exhibits = JSON.parse(await readFile(new URL('../src/exhibit/assets.json', import.meta.url), 'utf8'))
let inline = ''
// The full exhibit already contains its keyboard and attention layer. The smaller
// replacement models remain in public/models for users of the separate host API.
for (const { assetId, url } of [exhibits.language_model]) {
  const bytes = await readFile(new URL(url, dist))
  inline +=
    '<script id="inline-' +
    assetId +
    '" data-url="' +
    url +
    '" type="application/octet-stream">' +
    bytes.toString('base64') +
    '</script>'
}
const standalone = index
  .replace(
    script[0],
    () => '<script type="module">' + code.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(stylesheet[0], () => '<style>' + css + '</style>')
  .replace('</body>', () => inline + '</body>')

await writeFile(new URL('../探秘语言模型-3D交互展.html', import.meta.url), standalone)
