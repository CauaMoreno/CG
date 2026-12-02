import * as THREE from "three";
import { GLSL3 } from "three";
const SHADER_DIR = new URL("./", import.meta.url).href;

async function loadShaders(dir, vertName, fragName) {
  const [vertexShader, fragmentShader] = await Promise.all(
    [vertName, fragName].map(async (name) => {
      const res = await fetch(dir + name);
      if (!res.ok)
        throw new Error(`Falha ao carregar ${dir + name} (${res.status})`);
      return res.text();
    }),
  );
  return { vertexShader, fragmentShader };
}

export async function createWater(
  scene,
  { y = -0.3, size = 500, segments = 250 } = {},
) {
  const { vertexShader, fragmentShader } = await loadShaders(
    SHADER_DIR,
    "water.vert",
    "water.frag",
  );

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    glslVersion: GLSL3,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uAmplitude: { value: 0.08 },
      uDeepColor: { value: new THREE.Color("#1d5f8a") },
      uShallowColor: { value: new THREE.Color("#7fd0e8") },
      uLightDir: { value: new THREE.Vector3(0.5, 1, 0.3).normalize() },
      uLightColor: { value: new THREE.Color("#ffffff") },
      uAmbient: { value: 0.45 },
    },
  });

  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  scene.add(mesh);

  return {
    name: "water",
    mesh,
    material,

    // chamado pelo ShaderSystem a cada frame
    update(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },

    // chamado pelo ShaderSystem quando a luz muda (dia/noite)
    setLight(direction, color, ambient) {
      material.uniforms.uLightDir.value.copy(direction).normalize();
      material.uniforms.uLightColor.value.set(color);
      if (ambient !== undefined) material.uniforms.uAmbient.value = ambient;
    },

    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
