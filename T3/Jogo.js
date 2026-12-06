import * as THREE from "three";
import { PointerLockControls } from "../build/jsm/controls/PointerLockControls.js";
import { OrbitControls } from '../build/jsm/controls/OrbitControls.js';
import {
  initRenderer,
  setDefaultMaterial,
  onWindowResize,
} from "../libs/util/util.js";
import { createGround, createCastle, createCastleTorches, createTrees } from "./Structures.js";
import { CollisionSystem } from "./CollisionSystem.js";
import { animateDoors, fadeOut, updateFades } from "./Animations.js";
import { ShootingSystem } from "./ShootingSystem.js";
import { LightingSystem } from "./LightingSystem.js";
import { EnemySystem } from "./EnemySystem.js";
import { ShaderSystem } from "./ShaderSystem.js";
import { PlayerHealthSystem } from "./PlayerHealthSystem.js";
import { createSky } from "./assets/shaders/sky/skyEffect.js";
import { SoundSystem } from "./SoundSystem.js";

let scene, renderer, material;
let mode = 1;
let gameState = "playing";

let portalOpen = false;
let portalCenter = null;
const PORTAL_RADIUS = 6;
const PORTAL_TRIGGER_Y = -3;

let camera, camera1, camera2;
let controls, orbitControls, pointerControls;
const crosshair = document.getElementById("crosshair");

// Inicialização da Cena e Renderizador
scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB);
renderer = initRenderer();
material = setDefaultMaterial();

// Câmera 1 (Primeira Pessoa)
camera1 = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera1.position.set(0, 10, -100);
camera1.lookAt(new THREE.Vector3(0, 0, 0));

scene.add(camera1);
const soundSystem = new SoundSystem(camera1);

// Câmera 2 (Modo Espectador / Órbita)
camera2 = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera2.position.set(0, 50, -80);
camera2.lookAt(new THREE.Vector3(0, 0, 0));

// Configuração dos Controles
pointerControls = new PointerLockControls(camera1, renderer.domElement);
orbitControls = new OrbitControls(camera2, renderer.domElement);
orbitControls.enabled = false; // Desativado por padrão no modo 1

camera = camera1;
controls = pointerControls;

const collisionSystem = new CollisionSystem(camera1, scene);
collisionSystem.debug = true;

// Só trava o ponteiro se o modo atual for o de primeira pessoa (Modo 1)
renderer.domElement.addEventListener("click", function () {
  if (gameState !== "playing") return;
  void soundSystem.playBackgroundMusic();

  if (mode === 1) {
    pointerControls.lock();
  }
});

// Controle de Movimentação
let speed = 10;
let moveForward = false;
let moveBackward = false;
let moveLeft = false;
let moveRight = false;
let running = false;

window.addEventListener("keydown", function (event) {
  movementControls(event.keyCode, true);
});

window.addEventListener("keyup", function (event) {
  movementControls(event.keyCode, false);
});

// Botão esquerdo: dispara a besta
window.addEventListener("mousedown", function (event) {

   if (gameState !== "playing") return;

  if (event.button !== 0) return;

  if (mode !== 1) return;

  if (!pointerControls.isLocked) return;

  shootingSystem.shoot();
});

function movementControls(key, value) {

  if (gameState !== "playing") return;

  switch (key) {
    case 87: // W
    case 38: // Seta para cima
      moveForward = value;
      break;

    case 83: // S
    case 40: // Seta para baixo
      moveBackward = value;
      break;

    case 65: // A
    case 37: // Seta para esquerda
      moveLeft = value;
      break;

    case 68: // D
    case 39: // Seta para direita
      moveRight = value;
      break;

    case 16: // Shift
      running = value;
      break;

    case 67: // Tecla C
      if (value) {
        if (mode === 2) {
          mode = 1;
          camera = camera1;
          controls = pointerControls;
          orbitControls.enabled = false;
          pointerControls.lock();
          crosshair.style.display = "block"; // Exibe a mira no modo 1
        } else {
          mode = 2;
          camera = camera2;
          controls = orbitControls;
          pointerControls.unlock();
          orbitControls.enabled = true;
          crosshair.style.display = "none"; // Oculta a mira no modo 2
        }

        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
      }
      break;

    case 75: // Tecla K
      if (value) {
        enemySystem.toggleDefeatAll();
      }
      break;

    case 72: // Tecla H
      if (value) {
        lightingSystem.changeLighting(); // alterna entre dia e noite
        enemySystem.setNightMode(lightingSystem.lighting === "night"); // alterna entre dia e noite
      }
      break;
    case 32: // Tecla Espaço
      collisionSystem.jump();
      break;
  }
}

function moveAnimate(delta) {
  if (mode !== 1) return;

  if (running) {
    speed = 20;
  } else {
    speed = 10;
  }

  const oldPosition = controls.object.position.clone();

  if (moveForward) controls.moveForward(speed * delta);
  if (moveBackward) controls.moveForward(-speed * delta);
  if (moveRight) controls.moveRight(speed * delta);
  if (moveLeft) controls.moveRight(-speed * delta);

  collisionSystem.calculateCollision(structures, ground, controls, oldPosition, delta);
}

// Redimensionamento de Janela
window.addEventListener(
  "resize",
  function () {
    onWindowResize(camera, renderer, controls);
  },
  false
);



const shaderSystem = new ShaderSystem(scene);
const castle = createCastle(scene, new THREE.Vector3(0, 1, 0));
const ground = await createGround(scene, shaderSystem, castle);
const florest = await createTrees(scene, castle);
const structures = [castle];
await createCastleTorches(castle, shaderSystem);
shaderSystem.add(await createSky(scene));
collisionSystem.prepare(structures, ground);

const enemySystem = new EnemySystem(scene, camera1, null, soundSystem);
const shootingSystem = new ShootingSystem(
  scene,
  camera1,
  castle,
  enemySystem,
  soundSystem
);
const lightingSystem = new LightingSystem(scene, castle, shootingSystem, shaderSystem);
const playerHealthSystem = new PlayerHealthSystem();

playerHealthSystem.onPlayerDeath = () => {
  endGame("dead");
};

// Recebe o dano dos projéteis inimigos
enemySystem.onPlayerHit = () => {
  void soundSystem.play("playerHit");

  const shieldActive =
    shootingSystem.targetWeaponMode === "shield";

  const damage = shieldActive ? 1 : 10;

  playerHealthSystem.takeDamage(damage);
};

// Tecla G: alterna a invencibilidade
window.addEventListener("keydown", (event) => {
  if (gameState !== "playing") return;
  if (event.code === "KeyG" && !event.repeat) {
    playerHealthSystem.toggleInvincibility();
  }
});

// Botão direito: levantar e abaixar o escudo
window.addEventListener("mousedown", (event) => {
  if (gameState !== "playing") return;
  if (event.button === 2) {
    shootingSystem.setShieldActive(true);
  }
});

// Soltar o botão direito: retornar à besta
window.addEventListener("mouseup", (event) => {
  if (event.button === 2) {
    shootingSystem.setShieldActive(false);
  }
});

// Impede a abertura do menu de contexto ao clicar com o botão direito
window.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

// Garante que o escudo seja abaixado caso a janela perca o foco
window.addEventListener("blur", () => {
  shootingSystem.setShieldActive(false);
});

enemySystem.setProjectileCollisionObjects(castle);

castle.group.updateMatrixWorld(true);
const toWorld = (v) => castle.group.localToWorld(v.clone()); // vale mesmo se o castelo for movido/girado

enemySystem.setAltar({
  center: toWorld(new THREE.Vector3(0, 0, 0)),
  pedestals: castle.pedestals.map(toWorld),
  colors: castle.pedestalColors,
});

enemySystem.onAltarComplete = () => {
  const keyGroups = enemySystem.altarKeys.map((k) => k.group);

  fadeOut([...castle.altarObjects, ...keyGroups], {
    duration: 2,
    onDone: () => {
      collisionSystem.clearAltar();
      castle.altarObjects.forEach((o) => castle.remove(o));
      keyGroups.forEach((g) => scene.remove(g));
      enemySystem.altarKeys.length = 0;

      // Portal aberto: a partir daqui, cair nele encerra o jogo
      portalCenter = toWorld(new THREE.Vector3(0, 0, 0));
      portalOpen = true;
    },
  });
};

enemySystem.setWorldOctree(collisionSystem.worldOctree);

function endGame(result) {
  // Impede que o jogo seja encerrado mais de uma vez
  if (gameState !== "playing") return;

  gameState = result;

  // Para a movimentação
  moveForward = false;
  moveBackward = false;
  moveLeft = false;
  moveRight = false;
  running = false;

  // Libera o mouse
  pointerControls.unlock();

  // Esconde a mira
  crosshair.style.display = "none";

  // Configura a tela final
  const screen = document.getElementById("game-end-screen");
  const title = document.getElementById("game-end-title");
  const message = document.getElementById("game-end-message");

  if (result === "dead") {
    title.textContent = "VOCÊ MORREU";
    title.style.color = "#ff3333";

    message.textContent =
      "Sua jornada chegou ao fim. Nem todos conseguem sobreviver.";
  }

  if (result === "victory") {
    title.textContent = "VITÓRIA";
    title.style.color = "#35df65";

    message.textContent =
      "Você atravessou o portal e concluiu sua jornada.";
  }

  screen.style.display = "flex";

  // Esconde a interface de jogo
  document.getElementById("player-health").style.display = "none";

  const invincibilityLabel =
    document.getElementById("invincibility-label");

  if (invincibilityLabel) {
    invincibilityLabel.style.display = "none";
  }
}

document.getElementById("restart-button").addEventListener("click", () => {
  window.location.reload();
});

function checkPortal() {
  if (!portalOpen || gameState !== "playing") return;

  const p = camera1.position;
  const dx = p.x - portalCenter.x;
  const dz = p.z - portalCenter.z;
  const insideArea = Math.hypot(dx, dz) <= PORTAL_RADIUS;

  if (insideArea && p.y < PORTAL_TRIGGER_Y) {
    endGame("victory");
  }
}

// Loop Único de Renderização
const clock = new THREE.Clock();

function render() {
  requestAnimationFrame(render);
  const delta = Math.min(clock.getDelta(), 1 / 30);
  shaderSystem.update();
  if (mode === 1) {
    moveAnimate(delta);
    animateDoors(castle.doors, camera.position, delta, soundSystem);
    shootingSystem.update(delta);
    checkPortal();
  } else if (mode === 2) {
    orbitControls.update();
  }

  enemySystem.update(delta, camera1.position, camera);
  updateFades(delta);

  renderer.render(scene, camera);
}

render();
