import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map();
const ANISOTROPY = 8;

function loadTexture(url, { srgb = false, repeat, offset, rotation, mirrored = false } = {}) {
    const key = url + JSON.stringify({ srgb, repeat, offset, rotation, mirrored });
    if (cache.has(key)) return cache.get(key);

    const tex = loader.load(url);
    tex.wrapS = tex.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    tex.anisotropy = ANISOTROPY;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat)   tex.repeat.set(repeat[0], repeat[1]);
    if (offset)   tex.offset.set(offset[0], offset[1]);
    if (rotation) { tex.center.set(0.5, 0.5); tex.rotation = rotation; }

    cache.set(key, tex);
    return tex;
}

const T = './assets/textures/';
const PRESETS = {
    muralha:  { map: T + 'muralha.jpg',  normalMap: T + 'muralha_normal.jpg',  normalScale: new THREE.Vector2(2.5, 2.5) },
    concreto: { map: T + 'concreto.jpg', normalMap: T + 'concreto_normal.jpg',    normalScale: 1.0 },
    areia:    { map: T + 'areia.jpg',    normalMap: T + 'areia_normal.jpg',    normalScale: 0.5 },
    madeira:  { map: T + 'madeira.jpg',  normalMap: T + 'madeira_normal.jpg',  normalScale: 0.6 },
    portal:   { map: T + 'portal.jpg',   normalMap: T + 'portal_normal.jpg',  normalScale: new THREE.Vector2(2.5, 2.5) },
    altar:    { map: T + 'altar.jpg',   normalMap: T  + 'altar_normal.jpg',  normalScale: new THREE.Vector2(2.5, 2.5) },
    grama:    { map: T + 'grama.jpg',    normalMap: T + 'grama_normal.jpg',    normalScale: 0.5, mirrored: true },
    metal:    { map: T + 'metal.jpg',    normalMap: T + 'metal_normal.jpg',    normalScale: 0.5 },
    fabric:   { map: T + 'fabric.jpg',    normalMap: T + 'fabric_normal.jpg',    normalScale: new THREE.Vector2(2.5, 2.5) },
    slime:    { map: T + 'slime.jpg'},
};

function applyPreset(material, preset, extra = {}) {
    const opts = { ...preset, ...extra };
    material.map = loadTexture(opts.map, { srgb: true, ...pick(opts) });
    if (opts.normalMap) {
        material.normalMap = loadTexture(opts.normalMap, pick(opts));
        material.normalScale = new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1);
    }
    material.needsUpdate = true;
    return material;
}
const pick = ({ repeat, offset, rotation, mirrored }) => ({ repeat, offset, rotation, mirrored });

// Um apply por material
export const applyMuralha = (m, extra) => applyPreset(m, PRESETS.muralha, extra);
export const applyAreia  = (m, extra) => applyPreset(m, PRESETS.areia, extra);
export const applyMadeira = (m, extra) => applyPreset(m, PRESETS.madeira, extra);
export const applyGrama   = (m, extra) => applyPreset(m, PRESETS.grama, extra);
export const applyAltar   = (m, extra) => applyPreset(m, PRESETS.altar, extra);
export const applyConcreto  = (m, extra) => applyPreset(m, PRESETS.concreto, extra);
export const applyPortal  = (m, extra) => applyPreset(m, PRESETS.portal, extra);
export const applyMetal  = (m, extra) => applyPreset(m, PRESETS.metal, extra);
export const applyFabric  = (m, extra) => applyPreset(m, PRESETS.fabric, extra);
export const applySlime  = (m, extra) => applyPreset(m, PRESETS.slime, extra);

// Pedestal: textura neutra tingida com a cor da chave
export function createPedestalFaceMaterial(keyColor) {
    const m = new THREE.MeshStandardMaterial({
        color: keyColor,
        emissive: keyColor,
        emissiveIntensity: 0.15,
    });
    return applyPreset(m, PRESETS.pedestalFace);
}

// UV planar pelo tamanho real (caixas, CSG, planos)
export function fitUVs(geometry, tile = 4, [ou = 0, ov = 0] = []) {
    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    const uv = geometry.attributes.uv
        ?? new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
        let u, v;
        if (ax >= ay && ax >= az) { u = z; v = y; }
        else if (ay >= az)        { u = x; v = z; }
        else                      { u = x; v = y; }
        uv.setXY(i, u / tile + ou, v / tile + ov);
    }
    geometry.setAttribute('uv', uv);
    uv.needsUpdate = true;
    return geometry;
}

// UV cilíndrico para torres redondas (geometria não indexada, como a saída do CSG)
export function fitUVsCylindrical(geometry, tile = 4) {
    if (geometry.index) geometry = geometry.toNonIndexed();

    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    const uv = geometry.attributes.uv
        ?? new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);

    let r = 0;
    for (let i = 0; i < pos.count; i++) r = Math.max(r, Math.hypot(pos.getX(i), pos.getZ(i)));
    const period = (2 * Math.PI * r) / tile; // quantas repetições dão a volta

    for (let i = 0; i < pos.count; i += 3) {
        const flatTop = Math.abs(nor.getY(i)) > 0.7; // tampas e pisos
        const us = [0, 0, 0];

        for (let k = 0; k < 3; k++) {
            const x = pos.getX(i + k), z = pos.getZ(i + k);
            us[k] = flatTop ? x / tile : (Math.atan2(z, x) / (2 * Math.PI)) * period;
        }
        if (!flatTop) { // corrige triângulos que atravessam a emenda do atan2
            for (let k = 1; k < 3; k++) {
                while (us[k] - us[0] > period / 2) us[k] -= period;
                while (us[0] - us[k] > period / 2) us[k] += period;
            }
        }
        for (let k = 0; k < 3; k++) {
            const v = flatTop ? pos.getZ(i + k) / tile : pos.getY(i + k) / tile;
            uv.setXY(i + k, us[k], v);
        }
    }
    geometry.setAttribute('uv', uv);
    uv.needsUpdate = true;
    return geometry;
}