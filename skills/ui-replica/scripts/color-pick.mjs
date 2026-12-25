#!/usr/bin/env node
// color-pick: sample colors from a PNG screenshot. No dependencies.
// Usage:
//   node color-pick.mjs --image shot.png --x 320 --y 180 [--dpr 2]
//   node color-pick.mjs --image shot.png --region 0,0,400,200 [--top 5]
import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function decodePng(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error("不是 PNG 文件")
  let pos = 8
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0
  const idat = []
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos); pos += 4
    const type = buf.toString("ascii", pos, pos + 4); pos += 4
    if (pos + len > buf.length) throw new Error("PNG 数据截断")
    const data = buf.subarray(pos, pos + len); pos += len + 4
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4)
      bitDepth = data[8]; colorType = data[9]; interlace = data[12]
    } else if (type === "IDAT") idat.push(data)
    else if (type === "IEND") break
  }
  if (!width || !height) throw new Error("缺少 IHDR")
  if (bitDepth !== 8) throw new Error("只支持 8-bit PNG，当前 " + bitDepth)
  if (interlace) throw new Error("不支持交错 PNG")
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : colorType === 4 ? 2 : 0
  if (!channels) throw new Error("不支持的颜色类型 " + colorType)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  if (raw.length < height * (stride + 1)) throw new Error("像素数据不完整")
  const out = Buffer.alloc(height * stride)
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const cur = out.subarray(y * stride, (y + 1) * stride)
    raw.copy(cur, 0, y * (stride + 1) + 1, y * (stride + 1) + 1 + stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0
      const b = prev[x]
      const c = x >= channels ? prev[x - channels] : 0
      let v = cur[x]
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      } else if (filter !== 0) throw new Error("未知 filter " + filter)
      cur[x] = v & 255
    }
    prev = cur
  }
  return { width, height, channels, data: out }
}

function pixel(img, x, y) {
  const i = (y * img.width + x) * img.channels
  const d = img.data
  if (img.channels === 1) return { r: d[i], g: d[i], b: d[i], a: 255 }
  if (img.channels === 2) return { r: d[i], g: d[i], b: d[i], a: d[i + 1] }
  if (img.channels === 3) return { r: d[i], g: d[i + 1], b: d[i + 2], a: 255 }
  return { r: d[i], g: d[i + 1], b: d[i + 2], a: d[i + 3] }
}

const hex2 = (n) => n.toString(16).padStart(2, "0").toUpperCase()

function toColor(c) {
  const hex = "#" + hex2(c.r) + hex2(c.g) + hex2(c.b) + (c.a < 255 ? hex2(c.a) : "")
  return { hex, rgb: [c.r, c.g, c.b], alpha: Number((c.a / 255).toFixed(3)) }
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (!k.startsWith("--")) throw new Error("未知参数 " + k)
    const key = k.slice(2)
    const val = argv[i + 1]
    if (val === undefined || val.startsWith("--")) throw new Error("缺少参数值: " + k)
    args[key] = val; i++
  }
  return args
}

function int(v, name) {
  const n = Number(v)
  if (!Number.isInteger(n)) throw new Error(name + " 需要整数")
  return n
}

function region(img, x, y, w, h, top) {
  if (w <= 0 || h <= 0) throw new Error("区域宽高必须大于 0")
  const x2 = Math.min(img.width, x + w)
  const y2 = Math.min(img.height, y + h)
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) throw new Error("区域起点超出图片")
  const counts = new Map()
  let sr = 0, sg = 0, sb = 0, sa = 0, n = 0
  for (let yy = y; yy < y2; yy++) {
    for (let xx = x; xx < x2; xx++) {
      const c = pixel(img, xx, yy)
      sr += c.r; sg += c.g; sb += c.b; sa += c.a; n++
      const key = c.r + "," + c.g + "," + c.b + "," + c.a
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  }
  const dominant = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([key, count]) => {
      const [r, g, b, a] = key.split(",").map(Number)
      return { ...toColor({ r, g, b, a }), count, share: Number((count / n).toFixed(3)) }
    })
  return {
    region: { x, y, w: x2 - x, h: y2 - y, pixels: n },
    average: toColor({ r: Math.round(sr / n), g: Math.round(sg / n), b: Math.round(sb / n), a: Math.round(sa / n) }),
    dominant
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.image) throw new Error("需要 --image <png>")
  const img = decodePng(readFileSync(args.image))
  const base = { source: "image", image: { path: args.image, width: img.width, height: img.height } }
  if (args.region) {
    const parts = String(args.region).split(",").map(Number)
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) throw new Error("--region 需要 x,y,w,h")
    const top = args.top ? int(args.top, "--top") : 5
    console.log(JSON.stringify({ ...base, ...region(img, parts[0], parts[1], parts[2], parts[3], top) }, null, 2))
    return
  }
  if (args.x === undefined || args.y === undefined) throw new Error("需要 --x 和 --y，或 --region")
  const x = int(args.x, "--x"), y = int(args.y, "--y")
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) throw new Error("坐标超出图片")
  const c = pixel(img, x, y)
  console.log(JSON.stringify({
    ...base,
    point: { x, y, dpr: args.dpr ? Number(args.dpr) : null },
    value: toColor(c)
  }, null, 2))
}

try {
  main()
} catch (e) {
  console.error("color-pick: " + e.message)
  process.exit(1)
}
