// 精簡 GLB：只保留指定的動作片段，去掉用不到的資料，並把動作名稱的「Armature|」前綴拿掉。
// 用法：node scripts/slim-glb.mjs <輸入.glb> <輸出.glb> [動作名,...]
// 只用 Node 內建模組，不需要安裝套件。
import fs from 'node:fs';

const [input, output, keepArg = 'Idle,Walk,Run,Wave'] = process.argv.slice(2);
if (!input || !output) {
  console.error('用法：node scripts/slim-glb.mjs <輸入.glb> <輸出.glb> [動作名,...]');
  process.exit(1);
}
const keep = new Set(keepArg.split(','));

const src = fs.readFileSync(input);
if (src.readUInt32LE(0) !== 0x46546c67) throw new Error('不是 GLB 檔');
const jsonLen = src.readUInt32LE(12);
const json = JSON.parse(src.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = src.subarray(binStart, binStart + src.readUInt32LE(20 + jsonLen));

// 1. 篩選動作並改名
const shortName = (n) => n.split('|').pop();
json.animations = (json.animations ?? [])
  .filter((a) => keep.has(shortName(a.name)))
  .map((a) => ({ ...a, name: shortName(a.name) }));

// 2. 找出還有被用到的 accessor
const used = new Set();
const use = (i) => i != null && used.add(i);
for (const m of json.meshes ?? []) {
  for (const p of m.primitives) {
    use(p.indices);
    Object.values(p.attributes).forEach(use);
    for (const t of p.targets ?? []) Object.values(t).forEach(use);
  }
}
for (const s of json.skins ?? []) use(s.inverseBindMatrices);
for (const a of json.animations) for (const s of a.samplers) { use(s.input); use(s.output); }

// 3. 重新排列 accessor 與 bufferView，壓緊二進位資料
const accMap = new Map();
const newAcc = [];
const viewMap = new Map();
const newViews = [];
const chunks = [];
let offset = 0;
const copyView = (vi) => {
  if (viewMap.has(vi)) return viewMap.get(vi);
  const v = json.bufferViews[vi];
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
  const data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  chunks.push(data);
  const nv = { ...v, buffer: 0, byteOffset: offset };
  offset += v.byteLength;
  newViews.push(nv);
  viewMap.set(vi, newViews.length - 1);
  return newViews.length - 1;
};
[...used].sort((a, b) => a - b).forEach((ai) => {
  const a = { ...json.accessors[ai] };
  if (a.bufferView != null) a.bufferView = copyView(a.bufferView);
  if (a.sparse) throw new Error('不支援 sparse accessor');
  newAcc.push(a);
  accMap.set(ai, newAcc.length - 1);
});
for (const img of json.images ?? []) if (img.bufferView != null) img.bufferView = copyView(img.bufferView);

const remap = (i) => (i == null ? i : accMap.get(i));
for (const m of json.meshes ?? []) {
  for (const p of m.primitives) {
    if (p.indices != null) p.indices = remap(p.indices);
    for (const k of Object.keys(p.attributes)) p.attributes[k] = remap(p.attributes[k]);
    for (const t of p.targets ?? []) for (const k of Object.keys(t)) t[k] = remap(t[k]);
  }
}
for (const s of json.skins ?? []) if (s.inverseBindMatrices != null) s.inverseBindMatrices = remap(s.inverseBindMatrices);
for (const a of json.animations) for (const s of a.samplers) { s.input = remap(s.input); s.output = remap(s.output); }
json.accessors = newAcc;
json.bufferViews = newViews;
const pad = (4 - (offset % 4)) % 4;
if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
json.buffers = [{ byteLength: offset }];

// 4. 寫回 GLB
let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
const jpad = (4 - (jsonBuf.length % 4)) % 4;
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jpad, 0x20)]);
const binBuf = Buffer.concat(chunks);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
fs.writeFileSync(output, Buffer.concat([header, ch(jsonBuf.length, 0x4e4f534a), jsonBuf, ch(binBuf.length, 0x004e4942), binBuf]));
console.log(`${input} → ${output}：${src.length} → ${12 + 16 + jsonBuf.length + binBuf.length} bytes，動作 ${json.animations.map((a) => a.name).join(',')}`);
