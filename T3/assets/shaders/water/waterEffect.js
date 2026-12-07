import * as THREE from "three";
import { Water } from "./Water.js";

export async function createWater(
  scene,
  { y = -0.3, size = 500, speed = 1 } = {},
) {
  const baseWaterColor = new THREE.Color(0x1d5f8a);

  const normals = new THREE.TextureLoader().load(
    new URL("./waternormals.jpg", import.meta.url).href,
  );
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;

  const water = new Water(new THREE.PlaneGeometry(size, size), {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: normals,
    sunDirection: new THREE.Vector3(-0.6, 1.0, 0.5).normalize(),
    sunColor: 0xffffff,
    waterColor: baseWaterColor.clone(),
    distortionScale: 3.5,
  });

  // gire a malha, não a geometria (o reflexo usa a normal local (0,0,1))
  water.rotation.x = -Math.PI / 2;
  water.position.y = y;
  water.material.uniforms.size.value = 4; // maior = ondulações menores
  scene.add(water);

  return {
    name: "water",
    mesh: water,
    material: water.material,

    update(elapsed) {
      water.material.uniforms.time.value = elapsed * speed;
    },

    setLight(direction, color, ambient) {
      const u = water.material.uniforms;
      const k = ambient !== undefined ? ambient / 0.45 : 1; // 0.45 = valor de dia
      u.sunDirection.value.copy(direction).normalize();
      u.sunColor.value.set(color).multiplyScalar(k);
      u.waterColor.value.copy(baseWaterColor).multiplyScalar(Math.min(k, 1));
    },

    dispose() {
      scene.remove(water);
      water.geometry.dispose();
      water.material.dispose();
      normals.dispose();
    },
  };
}
