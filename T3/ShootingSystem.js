import * as THREE from "three";
import { fitUVs, applyMadeira, applyMetal, applyFabric } from "./Textures.js";
import { GLTFLoader } from "../build/jsm/loaders/GLTFLoader.js";

const WOOD_TILE = 0.5;
const METAL_TILE = 0.3;
const DART_TILE = 0.4;

export class ShootingSystem {
  constructor(scene, camera, castle, enemySystem, soundSystem = null) {
    this.scene = scene;
    this.camera = camera;
    this.castle = castle;
    this.enemySystem = enemySystem;
    this.soundSystem = soundSystem;

    this.projectiles = []; // Vetor para armazenar os projéteis ativos

    // Posição original da besta
    this.crossbowPosition = new THREE.Vector3(
      0.35, -0.30, -0.65
    );

    // Posição da besta quando guardada
    this.crossbowHiddenPosition = new THREE.Vector3(
      0.65, -1.1, -0.45
    );

    // Posição do escudo em primeira pessoa
    this.shieldPosition = new THREE.Vector3(
      -0.15, -0.60, -0.75
    );

    // Posição do escudo quando guardado
    this.shieldHiddenPosition = new THREE.Vector3(
      -0.75, -1.2, -0.45
    );

    // Configurações dos disparos
    this.projectileSpeed = 60;
    this.maxDistance = 100;
    this.fireRate = 0.25; // Tempo mínimo entre disparos em segundos
    this.timeSinceLastShot = this.fireRate;

    // Criação dos assets da besta e do dardo
    this.createWeapon();
    this.createDartGeometry();

    // Sistema de troca entre besta e escudo
    this.weaponMode = "crossbow";
    this.targetWeaponMode = "crossbow";

    this.weaponTransitionSpeed = 8;

    this.shield = null;
    this.shieldLoaded = false;

    // Carrega o modelo do escudo
    this.loadShield();

    // Estado da besta
    this.loadedDart = null;
    this.isLoaded = false;

    // Cria o primeiro dardo encaixado na besta
    this.loadDart();

    // Vetores reutilizáveis
    this.direction = new THREE.Vector3(); // Direção do disparo
    this.muzzlePosition = new THREE.Vector3(); // Posição do cano da besta
    this.nextPosition = new THREE.Vector3(); // Próxima posição do projétil
    this.movement = new THREE.Vector3(); // Movimento do projétil
    this.localMuzzle = new THREE.Vector3(0.35, -0.28, -1.15); // Posição do cano da besta em relação à câmera
    this.forward = new THREE.Vector3(0, 0, 1); // Vetor de direção para frente +Z

    this.raycaster = new THREE.Raycaster(); // Raycaster para detecção de colisões
  }

  // Carrega o modelo 3D do escudo
  async loadShield() {
    const loader = new GLTFLoader();

    try {
      const gltf = await loader.loadAsync("./Models/Shield.glb");

      this.shield = new THREE.Group();

      const model = gltf.scene;

      // Calcula as dimensões originais
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();

      box.getSize(size);

      // Ajusta o escudo para uma altura adequada à tela
      const desiredHeight = 1.35;

      if (size.y > 0) {
        const scale = desiredHeight / size.y;
        model.scale.setScalar(scale);
      }

      model.updateMatrixWorld(true);

      // Centraliza o modelo
      const scaledBox = new THREE.Box3().setFromObject(model);
      const center = scaledBox.getCenter(new THREE.Vector3());

      model.position.sub(center);

      // Corrige a orientação do escudo
      model.rotation.y = Math.PI;

      this.shield.add(model);

      // Posicionamento inicial: escondido abaixo da tela
      this.shield.position.copy(this.shieldHiddenPosition);

      this.camera.add(this.shield);

      this.shieldLoaded = true;

      console.log("Modelo do escudo carregado!");

    } catch (error) {
      console.error("Erro ao carregar o modelo do escudo:", error);
    }
  }

  // Ativa ou desativa o escudo
  setShieldActive(active) {
    this.targetWeaponMode = active ? "shield" : "crossbow";
  }

  // Anima a transição entre a besta e o escudo
  updateWeaponTransition(delta) {
    const alpha = 1 - Math.exp(
      -this.weaponTransitionSpeed * delta
    );

    const shieldActive = this.targetWeaponMode === "shield";

    // Define os destinos das armas
    const crossbowTarget = shieldActive
      ? this.crossbowHiddenPosition
      : this.crossbowPosition;

    const shieldTarget = shieldActive
      ? this.shieldPosition
      : this.shieldHiddenPosition;

    // Anima a besta
    this.weapon.position.lerp(
      crossbowTarget,
      alpha
    );

    // Anima o escudo, se já tiver sido carregado
    if (this.shieldLoaded) {
      this.shield.position.lerp(
        shieldTarget,
        alpha
      );
    }

    // Considera a troca concluída quando ambas as armas
    // estiverem suficientemente próximas de suas posições finais
    const crossbowDistance = this.weapon.position.distanceTo(
      crossbowTarget
    );

    const shieldDistance = this.shieldLoaded
      ? this.shield.position.distanceTo(shieldTarget)
      : 0;

    if (
      crossbowDistance < 0.005 &&
      shieldDistance < 0.005
    ) {
      this.weapon.position.copy(crossbowTarget);

      if (this.shieldLoaded) {
        this.shield.position.copy(shieldTarget);
      }

      this.weaponMode = this.targetWeaponMode;
    }
  }

  // Criação do modelo da besta
  createWeapon() {
    this.weapon = new THREE.Group();

    // Materiais
    const wood = new THREE.MeshLambertMaterial({
      color: 'khaki',
    });

    const darkWood = new THREE.MeshLambertMaterial({
      color: 'brown',
    });

    const metal = new THREE.MeshLambertMaterial({
      color: 0x555b61,
    });

    const darkMetal = new THREE.MeshLambertMaterial({
      color: 0x24282c,
    });

    applyMadeira(wood);
    applyMadeira(darkWood);

    applyMetal(metal);
    applyMetal(darkMetal);

    const tileOf = (m) => (m === metal || m === darkMetal ? METAL_TILE : WOOD_TILE);

    const addBox = (size, position, material, rotation = null) => {
      const geo = new THREE.BoxGeometry(...size);
      fitUVs(geo, tileOf(material));
      const mesh = new THREE.Mesh(geo, material);

      mesh.position.set(...position);
      if (rotation) mesh.rotation.set(...rotation);

      this.weapon.add(mesh);
      return mesh;
    };
    // Corpo principal da besta
    addBox(
      [0.17, 0.16, 0.85],
      [0, 0, 0],
      wood
    );

    // Acabamento superior do corpo
    addBox(
      [0.20, 0.045, 0.55],
      [0, 0.10, -0.03],
      darkWood
    );

    // Trilho metálico superior
    addBox(
      [0.055, 0.025, 0.75],
      [0, 0.115, -0.03],
      metal
    );

    // Empunhadura
    const grip = addBox(
      [0.15, 0.38, 0.19],
      [0, -0.23, 0.24],
      darkWood,
      [-0.2, 0, 0]
    );

    // Base da empunhadura
    addBox(
      [0.19, 0.045, 0.23],
      [0, -0.43, 0.27],
      metal
    );

    // Gatilho
    const triggerGeo = new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI);
    fitUVs(triggerGeo, METAL_TILE);
    const trigger = new THREE.Mesh(triggerGeo, darkMetal);

    trigger.position.set(0, -0.12, 0.31);
    trigger.rotation.x = Math.PI / 2;
    this.weapon.add(trigger);

    addBox(
      [0.035, 0.12, 0.035],
      [0, -0.08, 0.22],
      metal
    );

    // Arco transversal da besta
    const bow = addBox(
      [1.0, 0.085, 0.12],
      [0, 0.025, -0.34],
      darkMetal
    );

    // Revestimento de madeira nas extremidades
    addBox(
      [0.27, 0.105, 0.14],
      [-0.37, 0.025, -0.34],
      wood,
      [0, 0, -0.12]
    );

    addBox(
      [0.27, 0.105, 0.14],
      [0.37, 0.025, -0.34],
      wood,
      [0, 0, 0.12]
    );

    // Reforço metálico central
    addBox(
      [0.15, 0.15, 0.16],
      [0, 0.025, -0.34],
      metal
    );

    // Corda do arco
    this.stringOriginalCenter = new THREE.Vector3(0, 0.15, 0.235);
    this.stringCurrentCenter = this.stringOriginalCenter.clone();

    const stringGeometry = new THREE.BufferGeometry();

    const stringPoints = [
      new THREE.Vector3(-0.39, 0.085, -0.34),
      this.stringCurrentCenter.clone(),
      new THREE.Vector3(0.39, 0.085, -0.34)
    ];

    stringGeometry.setFromPoints(stringPoints);

    // Permite atualizar os vértices da corda
    stringGeometry.attributes.position.setUsage(
      THREE.DynamicDrawUsage
    );

    this.bowString = new THREE.Line(
      stringGeometry,
      new THREE.LineBasicMaterial({
        color: 0xd6c5a0
      })
    );

    this.weapon.add(this.bowString);

    // Estado da animação da corda
    this.stringFollowDart = null;
    this.stringFollowTimer = 0;
    this.stringFollowDuration = 0.03;
    this.stringReturning = false;

    const screwGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.015, 12);
    fitUVs(screwGeo, METAL_TILE);

    // Pequenos parafusos metálicos
    for (const side of [-1, 1]) {
      const screw = new THREE.Mesh(screwGeo, metal);

      screw.rotation.z = Math.PI / 2;
      screw.position.set(side * 0.39, 0.085, -0.34);

      this.weapon.add(screw);
    }

    // Posição da arma em relação à câmera
    this.weapon.position.copy(this.crossbowPosition);

    this.camera.add(this.weapon);
  }

  // Criação do modelo do dardo
  createDartGeometry() {
    this.dartMaterial = {
      shaft: new THREE.MeshLambertMaterial({
        color: 0x49301e,
        roughness: 0.8
      }),

      metal: new THREE.MeshLambertMaterial({
        color: 0x9ca5aa,
        metalness: 0.9,
        roughness: 0.25
      }),

      feather: new THREE.MeshLambertMaterial({
        color: 0x7a1414,
        side: THREE.DoubleSide,
        roughness: 0.8
      })
    };
    applyMadeira(this.dartMaterial.shaft);
    applyMetal(this.dartMaterial.metal);
    applyFabric(this.dartMaterial.feather);

    this.dartGeometry = new THREE.Group();

    // Haste principal
    const shaftGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8);
    fitUVs(shaftGeo, DART_TILE);
    const shaft = new THREE.Mesh(shaftGeo, this.dartMaterial.shaft);

    shaft.rotation.x = Math.PI / 2;
    this.dartGeometry.add(shaft);

    // Ponta metálica
    const tipGeo = new THREE.ConeGeometry(0.055, 0.20, 8);
    fitUVs(tipGeo, DART_TILE);
    const tip = new THREE.Mesh(tipGeo, this.dartMaterial.metal);

    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.46;
    this.dartGeometry.add(tip);

    // Anel metálico próximo à ponta
    const ringGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.035, 8);
    fitUVs(ringGeo, DART_TILE);
    const ring = new THREE.Mesh(ringGeo, this.dartMaterial.metal);

    ring.rotation.x = Math.PI / 2;
    ring.position.z = 0.34;
    this.dartGeometry.add(ring);

    // Penas
    const featherGeo = new THREE.BoxGeometry(0.015, 0.12, 0.19);
    fitUVs(featherGeo, DART_TILE);
    for (let i = 0; i < 3; i++) {
      const feather = new THREE.Mesh(featherGeo, this.dartMaterial.feather);


      feather.position.set(0, 0, -0.27);

      // Distribui as penas ao redor da haste
      feather.rotation.z = (Math.PI * 2 * i) / 3;

      this.dartGeometry.add(feather);
    }
  }

  createDart() {
    // Cada disparo possui seu próprio grupo visual
    const dart = this.dartGeometry.clone();

    dart.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.geometry = child.geometry;
        child.material = child.material;
      }
    });

    return dart;
  }

  loadDart() {
    if (this.isLoaded) return;

    const dart = this.createDart();

    dart.scale.setScalar(0.75);

    dart.position.set(0, 0.15, -0.05);

    // A ponta do modelo originalmente aponta para +Z.
    dart.rotation.set(0, Math.PI, 0);

    this.weapon.add(dart);

    this.loadedDart = dart;
    this.isLoaded = true;
  }

  updateBowString(delta) {
    const positionAttribute =
      this.bowString.geometry.attributes.position;

    // Enquanto estiver acompanhando o dardo
    if (this.stringFollowDart) {
      this.stringFollowTimer += delta;

      if (this.stringFollowTimer < this.stringFollowDuration) {
        // Posição da parte traseira do dardo no mundo
        const dartTailWorld = this.stringFollowDart.localToWorld(
          new THREE.Vector3(0, 0, 0.27)
        );

        // Converte para o espaço local da besta
        const dartTailLocal = this.weapon.worldToLocal(
          dartTailWorld
        );

        this.stringCurrentCenter.copy(dartTailLocal);
      } else {
        // Termina o acompanhamento e começa o retorno
        this.stringFollowDart = null;
        this.stringReturning = true;
      }
    }

    // Retorna a corda à posição original suavemente
    if (this.stringReturning) {
      const alpha = 1 - Math.exp(-18 * delta);

      this.stringCurrentCenter.lerp(
        this.stringOriginalCenter,
        alpha
      );

      if (
        this.stringCurrentCenter.distanceTo(
          this.stringOriginalCenter
        ) < 0.001
      ) {
        this.stringCurrentCenter.copy(
          this.stringOriginalCenter
        );

        this.stringReturning = false;
      }
    }

    // Atualiza somente o ponto central da corda
    positionAttribute.setXYZ(
      1,
      this.stringCurrentCenter.x,
      this.stringCurrentCenter.y,
      this.stringCurrentCenter.z
    );

    positionAttribute.needsUpdate = true;
    this.bowString.geometry.computeBoundingSphere();
  }

  // Função para disparar o dardo
  shoot() {
    // Não permite disparar enquanto o escudo estiver selecionado
    if (this.targetWeaponMode === "shield") {
      return;
    }

    // Só dispara se houver um dardo carregado
    if (!this.isLoaded || !this.loadedDart) {
      return;
    }

    if (this.timeSinceLastShot < this.fireRate) {
      return;
    }

    this.timeSinceLastShot = 0;
    this.soundSystem?.play("playerShooting");

    // Obtém a direção da câmera
    this.camera.getWorldDirection(this.direction);

    // Guarda a posição mundial do dardo antes de removê-lo da arma
    const dart = this.loadedDart;

    dart.getWorldPosition(this.muzzlePosition);

    // Retira o dardo da besta
    this.weapon.remove(dart);

    this.loadedDart = null;
    this.isLoaded = false;

    // Transfere o mesmo objeto para a cena
    this.scene.add(dart);

    dart.position.copy(this.muzzlePosition);

    // Orienta o dardo na direção da câmera
    dart.quaternion.setFromUnitVectors(
      this.forward,
      this.direction
    );

    // Define a velocidade do projétil
    dart.userData.velocity = this.direction
      .clone()
      .multiplyScalar(this.projectileSpeed);

    dart.userData.distanceTraveled = 0;

    this.projectiles.push(dart);

    // Faz a corda acompanhar a traseira do dardo
    this.stringFollowDart = dart;
    this.stringFollowTimer = 0;
    this.stringReturning = false;
  }

  // Atualiza a posição dos projéteis e verifica colisões
  update(delta) {

    // Atualiza a animação de troca das armas
    this.updateWeaponTransition(delta);
    this.updateBowString(delta);
    this.timeSinceLastShot += delta;

    // Recarrega a besta quando a cadência permitir
    if (!this.isLoaded && this.timeSinceLastShot >= this.fireRate) {
      this.loadDart();
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.projectiles[i];

      const oldPosition = projectile.position.clone();

      this.movement
        .copy(projectile.userData.velocity)
        .multiplyScalar(delta);

      this.nextPosition
        .copy(oldPosition)
        .add(this.movement);

      const movementDistance = this.movement.length();

      // Verifica colisões utilizando Raycast
      if (movementDistance > 0) {
        this.raycaster.set(
          oldPosition,
          this.movement.clone().normalize()
        );

        this.raycaster.far = movementDistance;

        const objects = [
          ...this.castle.walls,
          ...this.castle.floors,
          ...this.castle.ramps,
          ...this.enemySystem.raycastTargets
        ];

        const intersections = this.raycaster.intersectObjects(
          objects,
          true
        );

        if (intersections.length > 0) {
          const hit = intersections[0];

          const enemy = hit.object.userData.enemy;

          if (enemy) {
            this.enemySystem.damageEnemy(enemy, 1);
          }

          this.removeProjectile(i);
          continue;
        }
      }

      projectile.position.copy(this.nextPosition);

      projectile.userData.distanceTraveled += movementDistance;

      if (
        projectile.userData.distanceTraveled >= this.maxDistance
      ) {
        this.removeProjectile(i);
      }
    }
  }

  // Remove o projétil da cena e do vetor de projéteis ativos
  removeProjectile(index) {
    const projectile = this.projectiles[index];

    this.scene.remove(projectile);

    // Os modelos compartilham geometrias e materiais, então não é necessário descartar explicitamente

    this.projectiles.splice(index, 1);
  }
}
