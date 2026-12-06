import * as THREE from "three";
import { GLSL3 } from "three";

const DIR = new URL("./", import.meta.url).href;

async function loadText(file) {
  const res = await fetch(DIR + file);
  if (!res.ok) throw new Error(`Falha ao carregar ${DIR + file} (${res.status})`);
  return res.text();
}

export async function createSky(scene, { radius = 500 } = {}) {
  const [vertexShader, common, dayBody, nightBody] = await Promise.all([
    loadText("sky.vert"),
    loadText("sky_common.glsl"),
    loadText("sky_day.frag"),
    loadText("sky_night.frag"),
  ]);

  const makeSky = (body) => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: common + "\n" + body,
      glslVersion: GLSL3,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uLightDir: { value: new THREE.Vector3(0, 1, 0) },
      },
    });

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
    mesh.renderOrder = -1000; // desenhada antes de tudo
    mesh.frustumCulled = false;

    // Acompanha a câmera que está renderizando (inclusive a câmera do reflexo da água)
    mesh.onBeforeRender = (renderer, sc, camera) => {
      mesh.position.setFromMatrixPosition(camera.matrixWorld);
      mesh.updateMatrixWorld();
    };

    scene.add(mesh);
    return mesh;
  };

  const day = makeSky(dayBody);
  const night = makeSky(nightBody);
  night.visible = false;

  const skies = [day, night];

  return {
    name: "sky",
    mesh: day,

    update(elapsed) {
      for (const s of skies) s.material.uniforms.uTime.value = elapsed;
    },

    // posição do Sol/Lua vem da luz direcional do LightingSystem
    setLight(direction) {
      for (const s of skies) s.material.uniforms.uLightDir.value.copy(direction).normalize();
    },

    setTimeOfDay(mode) {
      day.visible = mode === "day";
      night.visible = mode === "night";
    },

    dispose() {
      for (const s of skies) {
        scene.remove(s);
        s.geometry.dispose();
        s.material.dispose();
      }
    },
  };
}
