import * as THREE from "three";
import Fire from "./fire.js";

const DIR = new URL("./", import.meta.url).href;

// Shaders e textura são carregados uma vez e compartilhados entre todos os fogos
let sharedPromise = null;

async function loadText(file) {
  const res = await fetch(DIR + file);
  if (!res.ok) throw new Error(`Falha ao carregar ${DIR + file} (${res.status})`);
  return res.text();
}

function getShared() {
  if (!sharedPromise) {
    sharedPromise = (async () => {
      const [vertexShader, fragmentShader] = await Promise.all([
        loadText("fire.vert"),
        loadText("fire.frag"),
      ]);

      const fireTex = new THREE.TextureLoader().load(DIR + "fire.png");
      fireTex.magFilter = fireTex.minFilter = THREE.LinearFilter;
      fireTex.wrapS = fireTex.wrapT = THREE.ClampToEdgeWrapping;
      fireTex.generateMipmaps = false;

      return { vertexShader, fragmentShader, fireTex };
    })();
  }
  return sharedPromise;
}

/**
 * Cria um fogo volumétrico.
 *  - name:     único por fogo (o ShaderSystem usa como chave)
 *  - parent:   onde o fogo é adicionado (scene ou, por exemplo, castle.group)
 *  - position: ponto da BASE da chama, no espaço do parent
 *  - size:     largura x altura x profundidade do volume da chama
 */
export async function createFire(
  scene,
  {
    name = "fire",
    parent = scene,
    position = new THREE.Vector3(0, 0, 0),
    size = new THREE.Vector3(2, 5, 2),
    color = 0xffffff,
    magnitude = 1.3,
    lacunarity = 2.0,
    gain = 0.5,
    seed = Math.random() * 100, // defasa o tempo para fogos vizinhos não ficarem iguais
  } = {},
) {
  const { vertexShader, fragmentShader, fireTex } = await getShared();

  const fire = new Fire(fireTex, vertexShader, fragmentShader);

  // o volume é uma caixa centrada na malha; a chama sobe a partir da base dela
  fire.position.set(position.x, position.y + size.y / 2, position.z);
  fire.scale.copy(size);
  fire.setFileScale(size);

  const u = fire.material.uniforms;
  u.color.value.set(color);
  u.magnitude.value = magnitude;
  u.lacunarity.value = lacunarity;
  u.gain.value = gain;
  u.seed.value = seed;

  parent.add(fire);

  // O Fire.update espera um objeto com update() e getElapsed() (THREE.Timer).
  // Aqui o tempo vem do ShaderSystem, então usamos um adaptador mínimo.
  const timer = {
    t: 0,
    update() {},
    getElapsed() {
      return this.t;
    },
  };

  return {
    name,
    mesh: fire,
    material: fire.material,

    update(elapsed) {
      timer.t = elapsed;
      fire.update(timer);
    },

    // o fogo emite luz própria, então não implementa setLight

    dispose() {
      parent.remove(fire);
      fire.geometry.dispose();
      fire.material.dispose(); // a textura é compartilhada, não é descartada aqui
    },
  };
}
