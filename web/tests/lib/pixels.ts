import { inflateSync } from 'node:zlib'

// Reads single pixels out of a screenshot (8 bits, RGB or RGBA, as Chrome writes them)
export function PNG(file: Buffer) {
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20), n = file[25] === 6 ? 4 : 3, parts: Buffer[] = []
  for (let i = 8; i < file.length;) { const len = file.readUInt32BE(i); if (file.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(file.subarray(i + 8, i + 8 + len)); i += len + 12 }
  const raw = inflateSync(Buffer.concat(parts)), row = width * n, out = Buffer.alloc(row * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < row; x++) {
    const a = x >= n ? out[y * row + x - n] : 0, b = y ? out[(y - 1) * row + x] : 0, c = x >= n && y ? out[(y - 1) * row + x - n] : 0, p = a + b - c
    const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][raw[y * (row + 1)]]
  }
  return { width, height, at: (x: number, y: number) => [...out.subarray(y * row + x * n, y * row + x * n + 3)] }
}
