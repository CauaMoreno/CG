import * as THREE from "three";
import { Water } from "./Water.js";

export async function createWater(scene, { y = -0.3, size = 500 } = {}) {
  const loader = new THREE.TextureLoader();
  const dir = new URL("./", import.meta.url).href;
  const normalMap0 = loader.load(dir + "Water_1_M_Normal.jpg");
  const normalMap1 = loader.load(dir + "Water_2_M_Normal.jpg");

  const baseColor = new THREE.Color(0x5aa9d6);

  const water = new Water(new THREE.PlaneGeometry(size, size), {
    color: baseColor.clone(),
    textureWidth: 512,
    textureHeight: 512,
    normalMap0,
    normalMap1,
    flowDirection: new THREE.Vector2(1, 1),
    flowSpeed: 0.05,
    reflectivity: 0.05,
    scale: 60, // quantas vezes a textura repete no plano
  });

  // gire a malha, não a geometria (reflexo e refração usam a normal local)
  water.rotation.x = -Math.PI / 2;
  water.position.y = y;
  scene.add(water);

  return {
    name: "water",
    mesh: water,
    material: water.material,

    // o Water2 tem relógio próprio, não precisa do tempo de fora
    update() {},

    // não há sol/especular aqui: só escurecemos a cor à noite
    setLight(direction, color, ambient) {
      const k = ambient !== undefined ? ambient / 0.45 : 1; // 0.45 = valor de dia
      water.material.uniforms.color.value
        .copy(baseColor)
        .multiplyScalar(Math.min(k, 1));
    },

    dispose() {
      scene.remove(water);
      water.geometry.dispose();
      water.material.dispose();
    },
  };
}
