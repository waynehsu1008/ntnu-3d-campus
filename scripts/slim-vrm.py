#!/usr/bin/env python3
"""將 CC0 VRoid (.vrm) 精簡轉換為輕量日漫 .glb：
- 只保留 baseColorTexture，依用途縮放為 512px / 256px 並自動選 JPEG / 最佳化 PNG
- 移除 VRM 縮圖、未用貼圖與 KHR_materials_unlit，只保留眨眼 (blink) morph target
- 共享原始頂點 accessor（不重複複製），並合併同材質、同頂點集的 primitives 的 indices，大幅減少 draw calls
用法：python scripts/slim-vrm.py <輸入.vrm> <輸出.glb>
"""
import io
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path
from PIL import Image

COMP_SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COMP_FMT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
TYPE_COUNTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}


def read_accessor_bytes(j, bin_data, acc_idx):
    """取出 accessor 的緊密打包位元組（處理 byteStride 與 sparse）"""
    acc = j['accessors'][acc_idx]
    cnt = acc['count']
    ct = acc['componentType']
    tp = acc['type']
    ncomp = TYPE_COUNTS[tp]
    elem_size = COMP_SIZES[ct] * ncomp
    out = bytearray(cnt * elem_size)
    if 'bufferView' in acc:
        bv = j['bufferViews'][acc['bufferView']]
        base = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        stride = bv.get('byteStride', elem_size)
        if stride == elem_size:
            out[:] = bin_data[base:base + cnt * elem_size]
        else:
            for i in range(cnt):
                off = base + i * stride
                out[i * elem_size:(i + 1) * elem_size] = bin_data[off:off + elem_size]
    if 'sparse' in acc:
        sp = acc['sparse']
        scnt = sp['count']
        ibv = j['bufferViews'][sp['indices']['bufferView']]
        ibase = ibv.get('byteOffset', 0) + sp['indices'].get('byteOffset', 0)
        ict = sp['indices']['componentType']
        ifmt = '<' + COMP_FMT[ict]
        isz = COMP_SIZES[ict]
        vbv = j['bufferViews'][sp['values']['bufferView']]
        vbase = vbv.get('byteOffset', 0) + sp['values'].get('byteOffset', 0)
        for i in range(scnt):
            idx = struct.unpack_from(ifmt, bin_data, ibase + i * isz)[0]
            out[idx * elem_size:(idx + 1) * elem_size] = bin_data[vbase + i * elem_size:vbase + (i + 1) * elem_size]
    return bytes(out), cnt, ct, tp


def compute_minmax(raw, cnt, ct, tp):
    ncomp = TYPE_COUNTS[tp]
    fmt = '<' + COMP_FMT[ct] * ncomp
    esz = COMP_SIZES[ct] * ncomp
    mn = [float('inf')] * ncomp
    mx = [float('-inf')] * ncomp
    for i in range(cnt):
        vals = struct.unpack_from(fmt, raw, i * esz)
        for k, v in enumerate(vals):
            if v < mn[k]:
                mn[k] = v
            if v > mx[k]:
                mx[k] = v
    return mn, mx


def read_indices(j, bin_data, acc_idx):
    raw, cnt, ct, _ = read_accessor_bytes(j, bin_data, acc_idx)
    fmt = '<' + COMP_FMT[ct] * cnt
    return list(struct.unpack(fmt, raw))


def tex_max_size(mat_name):
    n = (mat_name or '').lower()
    if any(k in n for k in ('face_00_skin', 'eyeiris', 'tops', 'bottoms', 'body_00_skin', 'hair')):
        return 512
    return 256


def optimize_image(raw_bytes, max_size, opaque):
    im = Image.open(io.BytesIO(raw_bytes))
    w, h = im.size
    if max(w, h) > max_size:
        scale = max_size / max(w, h)
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    has_alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
    if has_alpha:
        rgba = im.convert('RGBA')
        alpha_min, _ = rgba.getchannel('A').getextrema()
        if alpha_min == 255:
            has_alpha = False
            im = rgba.convert('RGB')
        else:
            im = rgba
    else:
        im = im.convert('RGB')
    buf = io.BytesIO()
    if opaque or not has_alpha:
        im.convert('RGB').save(buf, format='JPEG', quality=84, optimize=True)
        return buf.getvalue(), 'image/jpeg'
    im.save(buf, format='PNG', optimize=True)
    return buf.getvalue(), 'image/png'


def convert_vrm(src_path: Path, dst_path: Path):
    src = src_path.read_bytes()
    if struct.unpack_from('<I', src, 0)[0] != 0x46546C67:
        raise ValueError(f'{src_path} 不是 GLB/VRM 檔')
    jlen = struct.unpack_from('<I', src, 12)[0]
    j = json.loads(src[20:20 + jlen].decode('utf-8'))
    blen = struct.unpack_from('<I', src, 20 + jlen)[0]
    bin_off = 20 + jlen + 8
    bin_data = src[bin_off:bin_off + blen]

    blink_binds = {}  # mesh_idx -> target_idx
    vrm = j.get('extensions', {}).get('VRM', {})
    for g in vrm.get('blendShapeMaster', {}).get('blendShapeGroups', []):
        if g.get('presetName') == 'blink':
            for b in g.get('binds', []):
                blink_binds[b['mesh']] = b['index']

    new_views = []
    new_accs = []
    chunks = []
    offset = 0
    acc_cache = {}  # (orig_acc_idx, target) -> new_acc_idx

    def add_view(data: bytes, target=None):
        nonlocal offset
        pad = (4 - (offset % 4)) % 4
        if pad:
            chunks.append(b'\x00' * pad)
            offset += pad
        bv = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(data)}
        if target is not None:
            bv['target'] = target
        chunks.append(data)
        offset += len(data)
        new_views.append(bv)
        return len(new_views) - 1

    def add_accessor(raw: bytes, cnt: int, ct: int, tp: str, target=None, minmax=False, normalized=False):
        vi = add_view(raw, target)
        acc = {'bufferView': vi, 'componentType': ct, 'count': cnt, 'type': tp}
        if normalized:
            acc['normalized'] = True
        if minmax:
            mn, mx = compute_minmax(raw, cnt, ct, tp)
            acc['min'] = mn
            acc['max'] = mx
        new_accs.append(acc)
        return len(new_accs) - 1

    def copy_accessor(orig_idx: int, target=None, minmax=False):
        ck = (orig_idx, target)
        if ck in acc_cache:
            return acc_cache[ck]
        orig = j['accessors'][orig_idx]
        raw, cnt, ct, tp = read_accessor_bytes(j, bin_data, orig_idx)
        ni = add_accessor(raw, cnt, ct, tp, target=target, minmax=minmax, normalized=orig.get('normalized', False))
        acc_cache[ck] = ni
        return ni

    # 1. 材質與貼圖（只留 baseColorTexture）
    new_images = []
    new_textures = []
    new_samplers = j.get('samplers', [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
    tex_cache = {}
    new_mats = []
    for mat in j.get('materials', []):
        pbr = mat.get('pbrMetallicRoughness', {})
        nm = {
            'name': mat.get('name', ''),
            'pbrMetallicRoughness': {
                'baseColorFactor': pbr.get('baseColorFactor', [1, 1, 1, 1]),
                'metallicFactor': 0.0,
                'roughnessFactor': 0.9,
            },
        }
        if mat.get('doubleSided'):
            nm['doubleSided'] = True
        alpha_mode = mat.get('alphaMode', 'OPAQUE')
        if alpha_mode != 'OPAQUE':
            nm['alphaMode'] = alpha_mode
            if alpha_mode == 'MASK':
                nm['alphaCutoff'] = mat.get('alphaCutoff', 0.5)
        bct = pbr.get('baseColorTexture')
        if bct is not None:
            orig_tex = j['textures'][bct['index']]
            img_idx = orig_tex['source']
            msz = tex_max_size(nm['name'])
            opaque = alpha_mode == 'OPAQUE'
            ck = (img_idx, msz, opaque)
            if ck not in tex_cache:
                img = j['images'][img_idx]
                bv = j['bufferViews'][img['bufferView']]
                off = bv.get('byteOffset', 0)
                raw_img = bin_data[off:off + bv['byteLength']]
                opt_bytes, mime = optimize_image(raw_img, msz, opaque)
                vi = add_view(opt_bytes)
                new_images.append({'bufferView': vi, 'mimeType': mime})
                new_textures.append({'sampler': orig_tex.get('sampler', 0), 'source': len(new_images) - 1})
                tex_cache[ck] = len(new_textures) - 1
            nm['pbrMetallicRoughness']['baseColorTexture'] = {'index': tex_cache[ck]}
        new_mats.append(nm)

    # 2. meshes：共用頂點 accessor 不重複複製；無 morph target 且共享同組頂點的同材質 primitives 直接合併 indices
    KEEP_ATTRS = ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')
    new_meshes = []
    for mi, mesh in enumerate(j.get('meshes', [])):
        blink_idx = blink_binds.get(mi)
        prims = mesh.get('primitives', [])
        has_targets = any(p.get('targets') for p in prims)
        out_prims = []

        if has_targets:
            for p in prims:
                np = {'mode': p.get('mode', 4), 'attributes': {}}
                if 'material' in p:
                    np['material'] = p['material']
                if 'indices' in p:
                    np['indices'] = copy_accessor(p['indices'], target=34963)
                for ak in KEEP_ATTRS:
                    if ak in p['attributes']:
                        np['attributes'][ak] = copy_accessor(p['attributes'][ak], target=34962, minmax=(ak == 'POSITION'))
                if blink_idx is not None and p.get('targets') and blink_idx < len(p['targets']):
                    t = p['targets'][blink_idx]
                    nt = {}
                    for ak in ('POSITION', 'NORMAL'):
                        if ak in t:
                            nt[ak] = copy_accessor(t[ak], minmax=(ak == 'POSITION'))
                    if nt:
                        np['targets'] = [nt]
                out_prims.append(np)
            nm = {'name': mesh.get('name', f'mesh_{mi}'), 'primitives': out_prims}
            if any(p.get('targets') for p in out_prims):
                nm['weights'] = [0.0]
                nm['extras'] = {'targetNames': ['blink']}
            new_meshes.append(nm)
        else:
            groups = defaultdict(list)
            for p in prims:
                attr_sig = tuple((ak, p['attributes'][ak]) for ak in KEEP_ATTRS if ak in p['attributes'])
                groups[(p.get('material'), attr_sig, p.get('mode', 4))].append(p)
            for (mat_i, attr_sig, mode), plist in groups.items():
                np = {'mode': mode, 'attributes': {}}
                if mat_i is not None:
                    np['material'] = mat_i
                for ak, orig_ai in attr_sig:
                    np['attributes'][ak] = copy_accessor(orig_ai, target=34962, minmax=(ak == 'POSITION'))
                if len(plist) == 1 and 'indices' in plist[0]:
                    np['indices'] = copy_accessor(plist[0]['indices'], target=34963)
                else:
                    all_indices = []
                    for p in plist:
                        if 'indices' in p:
                            all_indices.extend(read_indices(j, bin_data, p['indices']))
                    max_idx = max(all_indices) if all_indices else 0
                    ict = 5125 if max_idx > 65535 else 5123
                    ifmt = '<' + COMP_FMT[ict] * len(all_indices)
                    np['indices'] = add_accessor(struct.pack(ifmt, *all_indices), len(all_indices), ict, 'SCALAR', target=34963)
                out_prims.append(np)
            new_meshes.append({'name': mesh.get('name', f'mesh_{mi}'), 'primitives': out_prims})

    # 3. skins
    new_skins = []
    for s in j.get('skins', []):
        ns = {k: v for k, v in s.items() if k != 'inverseBindMatrices'}
        if 'inverseBindMatrices' in s:
            ns['inverseBindMatrices'] = copy_accessor(s['inverseBindMatrices'])
        new_skins.append(ns)

    pad = (4 - (offset % 4)) % 4
    if pad:
        chunks.append(b'\x00' * pad)
        offset += pad

    out_json = {
        'asset': {'version': '2.0', 'generator': 'ntnu-3d-campus slim-vrm.py'},
        'scene': j.get('scene', 0),
        'scenes': j.get('scenes', [{'nodes': [0]}]),
        'nodes': j.get('nodes', []),
        'meshes': new_meshes,
        'skins': new_skins,
        'materials': new_mats,
        'textures': new_textures,
        'images': new_images,
        'samplers': new_samplers,
        'accessors': new_accs,
        'bufferViews': new_views,
        'buffers': [{'byteLength': offset}],
    }
    jbytes = json.dumps(out_json, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    jpad = (4 - (len(jbytes) % 4)) % 4
    jbytes += b' ' * jpad
    bbytes = b''.join(chunks)
    total = 12 + 8 + len(jbytes) + 8 + len(bbytes)
    header = struct.pack('<III', 0x46546C67, 2, total)
    jchunk = struct.pack('<II', len(jbytes), 0x4E4F534A) + jbytes
    bchunk = struct.pack('<II', len(bbytes), 0x004E4942) + bbytes
    dst_path.write_bytes(header + jchunk + bchunk)
    orig_prims = sum(len(m['primitives']) for m in j.get('meshes', []))
    new_prims = sum(len(m['primitives']) for m in new_meshes)
    print(f'{src_path.name} -> {dst_path.name}: {len(src)/1e6:.2f}MB -> {total/1e6:.2f}MB | prims {orig_prims}->{new_prims} | imgs {len(j.get("images",[]))}->{len(new_images)}')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('用法：python scripts/slim-vrm.py <輸入.vrm> <輸出.glb>')
        sys.exit(1)
    convert_vrm(Path(sys.argv[1]), Path(sys.argv[2]))
