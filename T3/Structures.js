import { applyMuralha, applyAreia, applyConcreto, applyGrama, applyMadeira, applyPortal, applyAltar, fitUVs, fitUVsCylindrical } from './Textures.js';
import { CSG } from "../libs/other/CSGMesh.js";
import * as THREE from "three";
import { createWater } from "./assets/shaders/water/waterEffect.js";
import { createFire } from "./assets/shaders/fire/fireEffect.js";
import { GLTFLoader } from "../build/jsm/loaders/GLTFLoader.js";


// ============================================================
// MATERIAIS
// ============================================================

  const materialMuralha = new THREE.MeshLambertMaterial({ color: "lightgrey" });
  applyMuralha(materialMuralha)

  const materialAreia = new THREE.MeshLambertMaterial({ color: "blanchedalmond" });
  applyAreia(materialAreia);

  const materialConcreto = new THREE.MeshLambertMaterial({ color: "lightgrey" });
  applyConcreto(materialConcreto);

  const materialGrama = new THREE.MeshLambertMaterial({ color: "#84cc16" });
  applyGrama(materialGrama);

  const materialMadeira = new THREE.MeshLambertMaterial();
  applyMadeira(materialMadeira);

  const materialPortal = new THREE.MeshLambertMaterial();
  applyPortal(materialPortal);

  const materialAltar = new THREE.MeshLambertMaterial({ color: "gray" });
  applyAltar(materialAltar);
  const materialInvisivel = new THREE.MeshBasicMaterial({ visible: false });

  const materialPonte = materialAreia.clone();
  materialPonte.polygonOffset = true;
  materialPonte.polygonOffsetFactor = -2;
  materialPonte.polygonOffsetUnits = -2;

// ============================================================
// CONSTANTES
// ============================================================

const toRad = THREE.MathUtils.degToRad;

const AMEIAS = { height: 1.5, depth: 1.0, spacing: 2, fill: 0.6 };

const CORNER_SLITS = [
  { altura: 0.2, posicoes: [90, 150, 280] },
  { altura: 0.5, posicoes: [90, 230] },
  { altura: 0.8, posicoes: [150, 280] },
];

const SLIT = { W: 1, H: 2 };

const TILE = new Map([
  [materialMuralha, 20],
  [materialConcreto, 20],
  [materialMadeira, 10],
  [materialAltar,   4],
  [materialGrama,   8],
  [materialAreia,   8],
  [materialPortal,  4],
  [materialPonte,   8],
]);
const tileOf = (mat) => TILE.get(mat) ?? 4;

const PEDESTAL_COLORS = [0xe53935, 0x43a047, 0x1e88e5, 0xfdd835];

// Profundidade do fosso: do topo da grama (y = 0) até o leito
const MOAT_DEPTH = 10;
const WATER_Y = -3;

// Retângulo com cantos arredondados (para o contorno do fosso)
function roundedRectPath(path, minX, maxX, minZ, maxZ, r) {
  path.moveTo(minX + r, minZ);
  path.lineTo(maxX - r, minZ);
  path.absarc(maxX - r, minZ + r, r, -Math.PI / 2, 0, false);
  path.lineTo(maxX, maxZ - r);
  path.absarc(maxX - r, maxZ - r, r, 0, Math.PI / 2, false);
  path.lineTo(minX + r, maxZ);
  path.absarc(minX + r, maxZ - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(minX, minZ + r);
  path.absarc(minX + r, minZ + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

// ============================================================
// ESTRUTURA
// ============================================================

export class Structure {
  constructor(scene, position = new THREE.Vector3(0, 0, 0), rotation = 0) {
    this.scene = scene;
    this.position = position;
    this.rotation = rotation;

    this.walls = [];
    this.floors = [];
    this.ramps = [];
    this.decor = [];
    this.doors = [];
    this.altarObjects = [];

    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.group.rotation.y = rotation;
    this.scene.add(this.group);
  }

  addWall(wall) {
    this.walls.push(wall);
    this.group.add(wall);
  }

  addFloor(floor) {
    this.floors.push(floor);
    this.group.add(floor);
  }

  addRamp(ramp) {
    this.ramps.push(ramp);
    this.group.add(ramp);
  }

  addDecor(mesh) {
    this.decor.push(mesh);
    this.group.add(mesh);
  }

  addDoor(pivots, { triggerDistance = 6, openSpeed = Math.PI * 0.8 } = {}) {
    const door = {
      pivots: pivots.map(({ group, openAngle }) => ({
        group,
        closedAngle: 0,
        openAngle,
      })),
      triggerDistance,
      openSpeed,
      isOpen: false,
    };

    this.doors.push(door);
    return door;
  }

  remove(object) {
    for (const list of [this.walls, this.floors, this.ramps, this.decor]) {
      const i = list.indexOf(object);
      if (i !== -1) list.splice(i, 1);
    }
    this.group.remove(object);
  }
}

// ============================================================
// GEOMETRIA AUXILIAR
// ============================================================

// Criador de malhas para CSG
function csgOperand(geometry, x, y, z, rotX = 0, rotY = 0) {
  const mesh = new THREE.Mesh(geometry);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, 0);
  mesh.updateMatrix();
  return mesh;
}

// Criador de 'arco pleno' (Retângilo + Semicírculo)
function semicircularArch(width, height, thickness, posX = 0, posZ = 0, segments = 32) {
  const radius = width / 2;
  const straightHeight = height - radius;

  const rect = csgOperand(
    new THREE.BoxGeometry(width, straightHeight, thickness),
    posX,
    straightHeight / 2,
    posZ,
  );
  const arch = csgOperand(
    new THREE.CylinderGeometry(radius, radius, thickness, segments),
    posX,
    straightHeight,
    posZ,
    Math.PI / 2,
  );

  return CSG.fromMesh(rect).union(CSG.fromMesh(arch));
}

// Criador de ameias retas (adiciona direto no pai)
function addStraightBattlements(parent, width, baseY, mat) {
  const count = Math.max(1, Math.floor(width / AMEIAS.spacing));
  const gap = width / count;
  const geo = new THREE.BoxGeometry(
    gap * AMEIAS.fill,
    AMEIAS.height,
    AMEIAS.depth,
  );
  fitUVs(geo, tileOf(mat));

  for (let i = 0; i < count; i++) {
    const merlao = new THREE.Mesh(geo, mat);
    merlao.position.set(
      -width / 2 + (i + 0.5) * gap,
      baseY + AMEIAS.height / 2,
      0,
    );
    parent.add(merlao);
  }
}

// Criador de ameias circulares (adiciona direto no pai)
function addRoundBattlements(towerMesh, radius, height, mat) {
  const inset = 0.65;
  const r = radius - inset;
  const perimeter = 2 * Math.PI * r;
  const count = Math.floor(perimeter / AMEIAS.spacing);
  const geo = new THREE.BoxGeometry(
    (perimeter / count) * AMEIAS.fill,
    AMEIAS.height,
    AMEIAS.depth,
  );
  fitUVs(geo, tileOf(mat));

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const merlao = new THREE.Mesh(geo, mat);
    merlao.position.set(
      Math.cos(angle) * r,
      height / 2 + AMEIAS.height / 2,
      Math.sin(angle) * r,
    );
    merlao.rotation.y = Math.PI / 2 - angle;
    towerMesh.add(merlao);
  }
}

// Criador de seteiras
function slitCutter(width, height, depth, x, y, z, radius, theta) {
    const slitMesh = CSG.toMesh(
      semicircularArch(width, height, depth, 0, 0, 8),
      new THREE.Matrix4(),
      materialInvisivel
    );

  return csgOperand(
    slitMesh.geometry,
    x + radius * Math.sin(theta),
    y,
    z + radius * Math.cos(theta),
    0,
    theta,
  );
}

// Criador de passagens entre muralhas e torres
function passageCutter(
  { dir: [dx, dz], offset = 0, width, height, y },
  radius,
  wallDepth,
  x,
  z,
) {
  const alongX = dx !== 0;
  const reach = radius - wallDepth * 1.5;
  const cutDepth = wallDepth * 5;

  return csgOperand(
    new THREE.BoxGeometry(
      alongX ? cutDepth : width,
      height,
      alongX ? width : cutDepth,
    ),
    x + dx * reach + (alongX ? 0 : offset),
    y + height / 2,
    z + dz * reach + (alongX ? offset : 0),
  );
}

// Conversor de ângulo relativo ao canto do castelo para ângulo absoluto (graus)
function centerRelativeToAbsolute(cx, cz, graus) {
  const ix = -Math.sign(cx);
  const iz = -Math.sign(cz);
  const ang = Math.PI / 4 - toRad(graus);

  const dx = Math.cos(ang) * ix;
  const dz = Math.sin(ang) * iz;
  return (Math.atan2(dx, dz) * 180) / Math.PI;
}

// ============================================================
// CASTELO
// ============================================================

export function createCastle(
  scene,
  position = new THREE.Vector3(0, 0, 0),
  rotation = 0,
) {
  const castle = new Structure(scene, position, rotation);

  // Dimensões gerais
  const wallHeight = 20;
  const wallThickness = 1.0;
  const castleWidth = 70;
  const castleDepth = 80;

  const towerHeight = 30;
  const cornerRadius = 7;
  const sTowerSize = castleDepth / 6; // torres quadradas
  const offset = sTowerSize / 2;

  const platformHeight = 1.0;
  const platformDepth = sTowerSize / 3;
  const platformY = wallHeight - 2;
  const innerWallHeight = platformY - platformHeight / 2;

  const halfW = castleWidth / 2;
  const halfD = castleDepth / 2;

  // ==========================================================
  // FUNÇÕES AUXILIARES PARA CRIAÇÃO DE PAREDES
  // ==========================================================

  // Criador de paredes
  function createWall(
    width,
    depth,
    height,
    posX,
    posZ,
    rotY = 0,
    mat = materialMuralha,
    addAmeias = true,
    slits = [],
  ) {
    let mesh;

    if (slits.length === 0) {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      mesh.position.set(posX, height / 2, posZ);
    } else {
      const base = csgOperand(
        new THREE.BoxGeometry(width, height, depth),
        posX,
        height / 2,
        posZ,
      );
      let wallCSG = CSG.fromMesh(base);

      for (const { altura, posicoes } of slits) {
        for (const pos of posicoes) {
          const cutter = slitCutter(
            SLIT.W,
            SLIT.H,
            depth * 3,
            posX + (pos - 0.5) * width,
            height * altura,
            posZ,
            0,
            0,
          );
          wallCSG = wallCSG.subtract(CSG.fromMesh(cutter));
        }
      }

      mesh = CSG.toMesh(wallCSG, base.matrix, mat);
    }

    fitUVs(mesh.geometry, tileOf(mat));

    mesh.rotation.y = toRad(rotY);

    if (addAmeias) addStraightBattlements(mesh, width, height / 2, mat);

    castle.addWall(mesh);
  }

  // Criador de parede com portal
  function createWallWithPortal(
    wallW,
    thickness,
    wallH,
    doorW,
    doorH,
    posX,
    posZ,
    rotY = 0,
    mat = materialMuralha,
    addAmeias = true,
    slits = [],
  ) {
    const base = csgOperand(
      new THREE.BoxGeometry(wallW, wallH, thickness),
      posX,
      wallH / 2,
      posZ,
    );

    let wallCSG = CSG.fromMesh(base).subtract(
      semicircularArch(doorW, doorH, thickness, posX, posZ),
    );

    for (const { altura, posicoes } of slits) {
      for (const pos of posicoes) {
        // pos e altura são frações (0..1) da PAREDE, não da porta
        const x = posX + (pos - 0.5) * wallW;
        const y = wallH * altura;

        // evita cortar dentro do vão do portal (seria inútil)
        const dentroDoPortal =
          Math.abs(x - posX) < doorW / 2 + SLIT.W && y < doorH;
        if (dentroDoPortal) continue;

        const cutter = slitCutter(
          SLIT.W,
          SLIT.H,
          thickness * 3,
          x,
          y,
          posZ,
          0,
          0,
        );
        cutter.updateMatrix(); // garante que a matriz está aplicada antes do CSG
        wallCSG = wallCSG.subtract(CSG.fromMesh(cutter));
      }
    }

    const wall = CSG.toMesh(wallCSG, base.matrix, mat);
    fitUVs(wall.geometry, tileOf(mat));
    wall.rotateY(toRad(rotY));
    castle.addWall(wall);

    if (addAmeias) {
      const ameias = new THREE.Group();
      ameias.position.set(posX, wallH, posZ);
      ameias.rotation.y = toRad(rotY);
      addStraightBattlements(ameias, wallW, 0, mat);
      castle.addDecor(ameias);
    }
  }

  // Criador de parede interna com porta
  function createInnerDoorway(wallW, thickness, posX, posZ, rotY) {
    createWallWithPortal(
      wallW,
      thickness,
      innerWallHeight,
      3,
      5,
      posX,
      posZ,
      rotY,
      materialMuralha,
      false,
    );
    createSimpleDoor(3, 5, 0.3, posX, posZ, rotY, materialPortal, Math.PI / 2);
  }

  // Criador de parede com janela
  function createWallWithWindow(
    width,
    depth,
    height,
    winW,
    winH,
    winX,
    winY,
    posX,
    posY,
    posZ,
    rotY = 0,
    mat = materialMuralha,
  ) {
    const wallMesh = csgOperand(
      new THREE.BoxGeometry(width, height, depth),
      posX,
      posY + height / 2,
      posZ,
    );

    // O corte é mais fundo que a parede para não deixar faces coplanares
    const windowMesh = csgOperand(
      new THREE.BoxGeometry(winW, winH, depth * 2),
      posX + winX,
      posY + winY + winH / 2,
      posZ,
    );

    const wallCSG = CSG.fromMesh(wallMesh).subtract(CSG.fromMesh(windowMesh));

    const wall = CSG.toMesh(wallCSG, wallMesh.matrix, mat);
    fitUVs(wall.geometry, tileOf(mat));
    wall.rotateY(toRad(rotY));
    castle.addWall(wall);
  }

  // Criador de parede com dois andares de janelas
  function createDoubleWindowedWall(width, winW, posX, posZ, rotY = 0) {
    for (const posY of [0, innerWallHeight / 2]) {
      createWallWithWindow(
        width,
        wallThickness,
        innerWallHeight / 2,
        winW,
        3,
        0,
        1.5,
        posX,
        posY,
        posZ,
        rotY,
      );
    }
  }

  // ==========================================================
  // FUNÇÕES AUXILIARES PARA CRIAÇÃO DE PISOS E ESCADAS
  // ==========================================================

  // Criador de pisos (plataformas, passarelas, tetos)
  function createFloor(
    width,
    depth,
    height,
    posX,
    posY,
    posZ,
    rotY = 0,
    mat = materialMadeira,
  ) {
    const geo = new THREE.BoxGeometry(width, height, depth);
    fitUVs(geo, tileOf(mat));

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(posX, posY, posZ);
    mesh.rotation.y = toRad(rotY);

    castle.addFloor(mesh);

    return mesh;
  }

  // Criador de piso circular
  function createRoundFloor({
    radius,
    x,
    y,
    z,
    start,
    length = Math.PI / 2,
    height = platformHeight,
    segments = 32,
    mat = materialMadeira,
  }) {
    const geo = new THREE.CylinderGeometry(
      radius,
      radius,
      height,
      segments,
      1,
      false,
      start,
      length,
    );
    fitUVs(geo, tileOf(mat));

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    castle.addFloor(mesh);
    return mesh;
  }

  // Bloco de pedra sob um piso, da base dele até o leito do fosso
  function addPlinth(mesh, mat = materialMuralha) {
    const p = mesh.geometry.parameters;
    const top = mesh.position.y + p.height / 2 - 0.01;
    const h = top + MOAT_DEPTH;

    const geo = p.width !== undefined
      ? new THREE.BoxGeometry(p.width + 0.02, h, p.depth + 0.02)
      : new THREE.CylinderGeometry(
          p.radiusTop + 0.01, p.radiusBottom + 0.01, h,
          p.radialSegments, 1, false, p.thetaStart, p.thetaLength,
        );
    fitUVs(geo, tileOf(mat));

    const plinth = new THREE.Mesh(geo, mat);
    plinth.position.set(mesh.position.x, (top - MOAT_DEPTH) / 2, mesh.position.z);
    plinth.rotation.y = mesh.rotation.y;
    castle.addDecor(plinth); // decor: não entra na colisão

    return mesh;
  }

  // Criador de escadas
  function createStairs(
    width,
    totalHeight,
    totalDepth,
    numSteps,
    startX,
    startY,
    startZ,
    directionZ = 1,
    mat = materialMadeira,
    closeBack = true, // false se o topo da escada se conecta a um piso/passarela
  ) {
    const stepHeight = totalHeight / numSteps;
    const stepDepth = totalDepth / numSteps;

    const sideThickness = 0.01; // paredes invisíveis laterais e traseira
    const railHeight = 0.9;
    const railSize = 0.1;

    const slopeAngle = Math.atan2(totalHeight, totalDepth);
    const slopeLength = Math.hypot(totalDepth, totalHeight);
    const tilt = directionZ === 1 ? -slopeAngle : slopeAngle;

    const stepZ = (i) => startZ + directionZ * (i * stepDepth + stepDepth / 2);

    // Degraus + paredes laterais invisíveis
    for (let i = 0; i < numSteps; i++) {
      const currentHeight = (i + 1) * stepHeight;
      const zPos = stepZ(i);

      const stepGeo = new THREE.BoxGeometry(width, currentHeight, stepDepth);
      fitUVs(stepGeo, tileOf(mat));
      const step = new THREE.Mesh(stepGeo, mat);

      step.position.set(startX, startY + currentHeight / 2, zPos);
      castle.addDecor(step);

      const sideHeight = currentHeight + railHeight;
      const sideGeo = new THREE.BoxGeometry(sideThickness, sideHeight, stepDepth);
      const sideOffset = width / 2 + sideThickness / 2;

      for (const side of [-1, 1]) {
        const sideWall = new THREE.Mesh(sideGeo, materialInvisivel);
        sideWall.position.set(
          startX + side * sideOffset,
          startY + sideHeight / 2,
          zPos,
        );
        castle.addWall(sideWall);
      }
    }

    // Parede invisível no fim da escada
    if (closeBack) {
      const backHeight = totalHeight - 0.3;
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(width + sideThickness * 2, backHeight, sideThickness),
        materialInvisivel,
      );
      backWall.position.set(
        startX,
        startY + backHeight / 2,
        startZ + directionZ * (totalDepth + sideThickness / 2),
      );
      castle.addWall(backWall);
    }

    // Corrimãos
    const postGeo = new THREE.BoxGeometry(railSize, railHeight, railSize);
    const barGeo  = new THREE.BoxGeometry(railSize, railSize, slopeLength);
    fitUVs(postGeo, tileOf(mat));
    fitUVs(barGeo, tileOf(mat));

    const railX = width / 2 - railSize / 2;

    for (const side of [-1, 1]) {
      const x = startX + side * railX;

      for (let i = 0; i < numSteps; i++) {
        if (i % 2 !== 0 && i !== numSteps - 1) continue;

        const post = new THREE.Mesh(postGeo, mat);
        post.position.set(
          x,
          startY + (i + 1) * stepHeight + railHeight / 2,
          stepZ(i),
        );
        castle.addDecor(post);
      }

      const bar = new THREE.Mesh(barGeo, mat);
      bar.rotation.x = tilt;
      bar.position.set(
        x,
        startY + totalHeight / 2 + stepHeight / 2 + railHeight,
        startZ + directionZ * (totalDepth / 2),
      );
      castle.addDecor(bar);
    }

    // Rampa invisível por onde o jogador sobe (folga só nas pontas)
    const extension = 0.1;
    const rampThickness = 0.4;
    const rampCenter = slopeLength / 2;

    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(width, rampThickness, slopeLength + 2 * extension),
      materialInvisivel,
    );
    ramp.rotation.x = tilt;
    ramp.position.set(
      startX,
      startY + rampCenter * Math.sin(slopeAngle) + 0.08,
      startZ + directionZ * rampCenter * Math.cos(slopeAngle),
    );
    castle.addRamp(ramp);
  }

  // ==========================================================
  // FUNÇÕES AUXILIARES PARA CRIAÇÃO DE PORTAS
  // ==========================================================

  // Criador de porta de uma folha
  function createSimpleDoor(
    width,
    height,
    thickness,
    posX,
    posZ,
    rotY = 0,
    mat = materialPortal,
    openAngle = -Math.PI / 2,
  ) {
    const halfWidth = width / 2;

    const doorMesh = CSG.toMesh(
      semicircularArch(width, height, thickness),
      new THREE.Matrix4(),
      mat,
    );
    doorMesh.geometry.translate(halfWidth, 0, 0);
    fitUVs(doorMesh.geometry, tileOf(mat));

    const pivot = new THREE.Group();
    pivot.position.set(-halfWidth, 0, 0);
    pivot.add(doorMesh);

    const group = new THREE.Group();
    group.position.set(posX, 0, posZ);
    group.rotation.y = toRad(rotY);
    group.add(pivot);

    castle.addDoor([{ group: pivot, openAngle }]);
    castle.addDecor(group);
  }

  // Criador de porta com duas folhas
  function createDoubleDoor(
    width,
    height,
    thickness,
    posX,
    posZ,
    rotY = 0,
    mat = materialPortal,
  ) {
    const halfWidth = width / 2;
    const body = semicircularArch(width, height, thickness);

    // Criador de folhas para porta central
    function makeLeaf(side) {
      const half = csgOperand(
        new THREE.BoxGeometry(halfWidth, height * 2, thickness * 2),
        (side * halfWidth) / 2,
        height,
        0,
      );

      const folha = CSG.toMesh(
        body.intersect(CSG.fromMesh(half)),
        new THREE.Matrix4(),
        mat,
      );
      folha.geometry.translate(-side * halfWidth, 0, 0);
      fitUVs(folha.geometry, tileOf(mat));
      return folha;
    }

    const leftPivot = new THREE.Group();
    leftPivot.position.set(posX - halfWidth, 0, posZ);
    leftPivot.add(makeLeaf(-1));

    const rightPivot = new THREE.Group();
    rightPivot.position.set(posX + halfWidth, 0, posZ);
    rightPivot.add(makeLeaf(1));

    const group = new THREE.Group();
    group.add(leftPivot, rightPivot);
    group.rotation.y = toRad(rotY);

    castle.addDoor([
      { group: leftPivot, openAngle: -Math.PI / 2 },
      { group: rightPivot, openAngle: Math.PI / 2 },
    ]);
    castle.addDecor(group);
  }

  // ==========================================================
  // FUNÇÕES AUXILIARES PARA CRIAÇÃO DE TORRES
  // ==========================================================

  // Criador de torre quadrada
  function createSquareTower(
    sizeX,
    sizeZ,
    height,
    posX,
    posZ,
    depth = 1.0,
    mat = materialMuralha,
    topMat = materialConcreto
  ) {
    const halfX = sizeX / 2;
    const halfZ = sizeZ / 2;
    const halfT = depth / 2;

    createWall(sizeX-2*wallThickness, depth, height, posX, posZ - halfZ + halfT, 0, mat, true, 
      [{altura: 0.2, posicoes: [0.5]}, {altura: 0.5, posicoes: [0.5]}, {altura: 0.7, posicoes: [0.5]}]);
    createWall(sizeX-2*wallThickness, depth, height, posX, posZ + halfZ - halfT, 0, mat, true, 
      [{altura: 0.2, posicoes: [0.5]}, {altura: 0.5, posicoes: [0.5]}, {altura: 0.7, posicoes: [0.5]}]);
    createWall(sizeZ, depth, height, posX + halfX - halfT, posZ, 90, mat, true, 
      [{altura: 0.2, posicoes: [0.5]}, {altura: 0.5, posicoes: [0.5]}, {altura: 0.7, posicoes: [0.5]}]);
    createWall(sizeZ, depth, height, posX - halfX + halfT, posZ, 90, mat, true, 
      [{altura: 0.2, posicoes: [0.5]}, {altura: 0.5, posicoes: [0.7]}, {altura: 0.7, posicoes: [0.3]}]);

    createFloor(sizeX-depth, sizeZ-depth, depth, posX, height - 2, posZ, 0, topMat);
  }

  // Criador de torre redonda
  function createRoundTower({
    radius,
    height,
    x,
    z,
    wallDepth = wallThickness,
    segments = 32,
    slits = [],
    passages = [],
    mat = materialMuralha,
    topMat = materialConcreto,
  }) {
    const innerRadius = radius - wallDepth;

    const outer = csgOperand(
      new THREE.CylinderGeometry(radius, radius, height, segments),
      x,
      height / 2,
      z,
    );

    // Cavidade aberta no topo (mantém 0,5 de fundo e passa 1 unidade do alto)
    const innerH = height - wallDepth / 2 + 1;
    const inner = csgOperand(
      new THREE.CylinderGeometry(innerRadius, innerRadius, innerH, segments),
      x,
      wallDepth / 2 + innerH / 2,
      z,
    );

    let shell = CSG.fromMesh(outer).subtract(CSG.fromMesh(inner));

    // Seteiras
    for (const { altura, posicoes } of slits) {
      for (const graus of posicoes) {
        const cutter = slitCutter(
          SLIT.W,
          SLIT.H,
          wallDepth * 3,
          x,
          height * altura,
          z,
          radius,
          toRad(graus),
        );
        shell = shell.subtract(CSG.fromMesh(cutter));
      }
    }

    // Passagens para as muralhas
    for (const passage of passages) {
      const cutter = passageCutter(passage, radius, wallDepth, x, z);
      shell = shell.subtract(CSG.fromMesh(cutter));
    }

    const tower = CSG.toMesh(shell, outer.matrix, mat);
    tower.geometry = fitUVsCylindrical(tower.geometry, tileOf(mat));
    addRoundBattlements(tower, radius, height, mat);
    castle.addWall(tower);

    // Topo de concreto, equivalente ao createFloor da torre quadrada
    createRoundFloor({
      radius: radius - wallDepth / 2, // entra um pouco na parede, sem fresta
      x,
      y: height - 2,
      z,
      start: 0,
      length: 2 * Math.PI,
      height: wallDepth,
      segments,
      mat: topMat,
    });
  }

  // Criador de torre redonda no canto do castelo
  function createCornerTower(cx, cz) {
    // Sentido do canto para o centro do castelo
    const sx = -Math.sign(cx);
    const sz = -Math.sign(cz);

    const lateral = wallThickness / 2 + platformDepth / 2;
    const passage = { width: platformDepth * 0.7, height: 5, y: platformY };

    createRoundTower({
      radius: cornerRadius,
      height: towerHeight,
      x: cx,
      z: cz,
      slits: CORNER_SLITS.map(({ altura, posicoes }) => ({
        altura,
        posicoes: posicoes.map((p) => centerRelativeToAbsolute(cx, cz, p)),
      })),
      passages: [
        { ...passage, dir: [sx, 0], offset: sz * lateral },
        { ...passage, dir: [0, sz], offset: sx * lateral },
      ],
    });

    // Plataforma arredondada no canto da torre (1/4 do círculo)
    const facingStart =
      Math.atan2(-cx, -cz) - Math.PI / 4 + ((cx / halfW) * (cz / halfD)) * 0.1;

    createRoundFloor({
      radius: cornerRadius + platformDepth,
      x: cx,
      y: platformY-0.01,
      z: cz,
      start: facingStart,
    });

    // Restante do interior da torre (3/4 do círculo)
    createRoundFloor({
      radius: cornerRadius - wallThickness,
      x: cx,
      y: platformY,
      z: cz,
      start: facingStart + Math.PI / 2,
      length: (3 * Math.PI) / 2,
    });
  }

  // ==========================================================
  // FUNÇÃO AUXILIAR PARA CRIAÇÃO DE PEDESTAIS
  // ==========================================================

    // Criador de pedestal para o altar
  // Faces leste/oeste neutras; faces norte/sul do fuste na cor da chave
  function createPedestal(posX, posZ, width, depth, height, keyColor, mat = materialAltar) {
    const baseH = height * 0.15;
    const capH = height * 0.1;
    const shaftH = height - baseH - capH;

    // Material próprio de cada pedestal: mesma textura, cor da chave
    const faceMat = mat.clone();
    faceMat.color.set(keyColor);
    faceMat.emissive.set(keyColor);
    faceMat.emissiveIntensity = 0.2;

    // Ordem do BoxGeometry: +x (leste), -x (oeste), +y, -y, +z (sul), -z (norte)
    const shaftMats = [mat, mat, mat, mat, faceMat, faceMat];

    // base e tampo são um pouco maiores que o fuste
    const parts = [
      { w: width, d: depth, h: baseH, y: baseH / 2, mats: mat },
      { w: width * 0.8, d: depth * 0.8, h: shaftH, y: baseH + shaftH / 2, mats: shaftMats },
      { w: width, d: depth, h: capH, y: baseH + shaftH + capH / 2, mats: mat },
    ];

    const pedestal = new THREE.Group();
    for (const p of parts) {
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      fitUVs(geo, tileOf(mat));
      const mesh = new THREE.Mesh(geo, p.mats);
      mesh.position.set(0, p.y, 0);
      pedestal.add(mesh);
    }

    pedestal.position.set(posX, 0, posZ);
    castle.addWall(pedestal);

    return pedestal;
  }

  // ==========================================================
  // 1. TORRES CIRCULARES
  // ==========================================================

  const corners = [
    [-halfW, -halfD],
    [halfW, -halfD],
    [-halfW, halfD],
    [halfW, halfD],
  ];
  corners.forEach(([cx, cz]) => createCornerTower(cx, cz));

  // ==========================================================
  // 2. MURALHA OESTE
  // ==========================================================
  const sideSegmentLength = (castleDepth - sTowerSize) / 2 - cornerRadius;
  const posZ1 = wallThickness / 5 - halfD / 2;
  const tower2PosX = -halfW - sTowerSize / 2 + wallThickness / 2;
  const tower2PosZ = 0;

  createWall(sideSegmentLength, wallThickness, wallHeight, -halfW, posZ1, 90);
  createWall(sideSegmentLength, wallThickness, wallHeight, -halfW, -posZ1, 90);
  createSquareTower(sTowerSize, sTowerSize, towerHeight, tower2PosX, tower2PosZ);
  createFloor(
    halfD,
    platformDepth,
    platformHeight,
    tower2PosX + sTowerSize / 2 + platformDepth / 2,
    platformY+0.01,
    -halfD / 2 + cornerRadius,
    90,
  );

  // ==========================================================
  // 3. MURALHA LESTE
  // ==========================================================
  const tower1PosX = halfW + sTowerSize / 2 - wallThickness / 2;
  const tower1PosZ = 0;
  const firstWallWidth = offset;
  const posZ2 = halfD / 2 - wallThickness / 5;

  createWall(sideSegmentLength, wallThickness, wallHeight, halfW, posZ2, 90);
  createWall(
    firstWallWidth,
    wallThickness,
    wallHeight,
    halfW,
    -halfD + firstWallWidth / 2 + cornerRadius,
    90,
  );
  createWall(
    offset + wallThickness,
    wallThickness,
    wallHeight,
    halfW + offset / 2,
    -halfD + firstWallWidth + cornerRadius,
    0,
  );
  createWall(
    halfD - cornerRadius - firstWallWidth - sTowerSize / 2,
    wallThickness,
    wallHeight,
    offset + halfW,
    -(halfD - cornerRadius) / 2,
    90,
  );

  createFloor(
    sideSegmentLength + sTowerSize + platformDepth,
    platformDepth,
    platformHeight,
    halfW - platformDepth / 2 - wallThickness / 2,
    platformY+0.01,
    posZ2 - sTowerSize / 2 - platformDepth / 2,
    90,
  );

  createSquareTower(sTowerSize, sTowerSize, towerHeight, tower1PosX, tower1PosZ);

  // ==========================================================
  // 4. FACHADA NORTE E ENTRADA PRINCIPAL
  // ==========================================================

  const gateTowerSize = 10;
  const gateOpening = 6.0;
  const gateZ = -halfD;

  const northSegmentLength =
    (castleWidth - (gateTowerSize * 2 + gateOpening)) / 2 -
    cornerRadius +
    wallThickness / 2;
  const northWallX = halfW - cornerRadius - northSegmentLength / 2;

  for (const s of [-1, 1]) {
    createWall(northSegmentLength, wallThickness, wallHeight, s * northWallX, -halfD);
  }

  // Abreviações só para as expressões densas da entrada
  const G = gateTowerSize;
  const T = wallThickness;

  // Plataformas ao lado da entrada (espelhadas) e a central
  for (const s of [-1, 1]) {
    createFloor(
      halfW - cornerRadius - G / 2 + T / 2 - 0.1,
      platformDepth,
      platformHeight,
      s * (halfW / 2 - cornerRadius / 2 + G / 4 - T / 4 + 0.2),
      platformY,
      platformDepth / 2 - halfD + T / 2,
      0,
    );
  }
  createFloor(
    G + 2 * platformDepth,
    platformDepth,
    platformHeight,
    0,
    platformY+0.01,
    platformDepth / 2 - halfD + G / 3,
    0,
  );

  // Duas passagens em arco com portão duplo
  const gateDoorway = (width, z) => {
    createWallWithPortal(width, T, towerHeight, 5, 8, 0, z, 0, materialMuralha, true, [{ altura: 0.8, posicoes: [0.5] }, { altura: 0.5, posicoes: [0.5] }]);
    createDoubleDoor(5, 8, 0.3, 0, z, 0, materialPortal);
  };
  gateDoorway(G, gateZ + G / 3);
  gateDoorway(G - 2 * T, gateZ - G / 2 - G / 3 + 2 * T);

  // Paredes do portão, definidas só para x > 0 e espelhadas em -x
  const gateWalls = [
    // [largura, x, z, rotY]
    [G / 3, G / 2, gateZ + G / 6, 90, []], // recorte central de dentro
    [G / 1.5, G / 3 + G / 2, gateZ, 0, []], // barras internas
    [G - 2 * T, G / 2 + G / 3 - T, gateZ - G / 3 - G / 2, 0, [{altura: 0.8, posicoes: [0.75]}, {altura: 0.5, posicoes: [0.35]}]], // barras externas
    [G / 1.5, G + 2 * T, gateZ - G / 3 + T / 2, 90, []], // laterais
    [G / 4, G / 1.5 + G / 3 + T, gateZ - G / 1.5, 90, []], // pequenas paredes externas
    [T * 2, G / 2 - T, gateZ - G / 2 - G / 3 + T, 90, []], // recorte central de fora
  ];
  for (const [w, x, z, rotY, slits] of gateWalls) {
    for (const s of [-1, 1]) {
      let correctSlits = slits.map(({ altura, posicoes }) => ({
        altura,
        posicoes: posicoes.map((p) => ((2 * p - 1) * s + 1) / 2),
      }));
      createWall(w, T, towerHeight, s * x, z, rotY, materialMuralha, true, correctSlits);
    }
  }

  const gateRoofY = towerHeight - 2;
  const gateRoof = [
    [G, G / 3, 0, gateZ + G / 6],
    [G, T, 0, gateZ],
    [G * (7 / 3), G * 0.75 - T, 0, gateZ - G / 5 - T],
    [G - 3 * T, G / 4, -G / 1.5 - T/2, gateZ - G / 3 - G / 2 + 1.5 * T],
    [G - 2 * T, G / 4, G / 1.5 + T, gateZ - G / 3 - G / 2 + 1.5 * T],
  ];
  for (const [w, d, x, z] of gateRoof) {
    createFloor(w, d, T, x, gateRoofY, z, 0, materialConcreto);
  }

  // ==========================================================
  // 5. MURALHA SUL & TORRE
  // ==========================================================

  const southSegmentLength = (castleWidth - sTowerSize) / 2 - cornerRadius;
  const southWallX = halfW - cornerRadius - southSegmentLength / 2;
  const tower3PosX = 0;
  const tower3PosZ = halfD + sTowerSize / 2 - wallThickness / 2;

  for (const s of [-1, 1]) {
    createWall(southSegmentLength, wallThickness, wallHeight, s * southWallX, halfD);
  }
  createFloor(
    castleWidth - 2 * cornerRadius,
    platformDepth,
    platformHeight,
    tower3PosX,
    platformY,
    tower3PosZ - sTowerSize / 2 - platformDepth / 2,
    0,
  );

  createSquareTower(sTowerSize, sTowerSize, towerHeight, tower3PosX, tower3PosZ);

  // ==========================================================
  // 6. APOSENTOS PRINCIPAIS (CASA)
  // ==========================================================

  // Parede da porta
  createInnerDoorway(sTowerSize, wallThickness, tower3PosX, tower3PosZ - sTowerSize, 90);

  // Parede do fundo
  createDoubleWindowedWall(
    halfW - sTowerSize - wallThickness,
    8,
    sTowerSize / 2 - halfW / 2,
    halfD - sTowerSize,
  );

  // Parede lateral
  createWall(
    halfD - sTowerSize,
    wallThickness,
    innerWallHeight,
    sTowerSize - halfW,
    halfD / 2 - sTowerSize / 2 + wallThickness/2,
    90,
    materialMuralha,
    false,
  );

  // Parede da frente
  createDoubleWindowedWall(sTowerSize, 5, tower2PosX + sTowerSize, tower2PosZ);

  // Primeiro andar
  createFloor(halfW, sTowerSize, 0.015, -halfW / 2, 0, halfD - sTowerSize / 2);
  createFloor(sTowerSize, halfD, 0.01, sTowerSize / 2 - halfW, 0, halfD / 2);

  // Segundo andar
  createFloor(halfW, sTowerSize, platformHeight, -halfW / 2, platformY / 2 + 0.02, halfD - sTowerSize / 2);
  createFloor(
    sTowerSize - platformDepth + wallThickness - 1,
    halfD,
    platformHeight,
    platformDepth - halfW + wallThickness / 2 - 0.5,
    platformY / 2,
    halfD / 2,
  );
  createFloor(
    platformDepth + 1,
    halfD - cornerRadius - sTowerSize / 2 - platformY / 2,
    platformHeight,
    sTowerSize - halfW - platformDepth / 2 - wallThickness / 2,
    platformY / 2 + 0.01,
    sTowerSize / 2 + platformY / 2 + (halfD - cornerRadius - sTowerSize / 2 - platformY / 2) / 2,
  );
  createFloor(
    platformDepth + 1,
    sTowerSize / 2,
    platformHeight,
    sTowerSize - halfW - platformDepth / 2 - wallThickness / 2,
    platformY / 2 - 0.01,
    sTowerSize / 4,
  );

  // Teto
  createFloor(
    halfW,
    sTowerSize,
    platformHeight,
    wallThickness / 2 - halfW / 2,
    platformY+0.02,
    halfD - sTowerSize / 2 - wallThickness / 2,
  );
  createFloor(
    sTowerSize - platformDepth + wallThickness - 1,
    halfD,
    platformHeight,
    2 * platformDepth - halfW + 0.5,
    platformY+0.002,
    halfD / 2 - wallThickness / 2,
  );
  createFloor(
    platformDepth + 1,
    halfD - cornerRadius - sTowerSize / 2 - platformY / 2,
    platformHeight,
    platformDepth / 2 - halfW + 0.5,
    platformY+0.015,
    sTowerSize / 2 + platformY / 2 + (halfD - cornerRadius - sTowerSize / 2 - platformY / 4) / 2,
  );

  createStairs(
    platformDepth,
    platformY / 2 + platformHeight / 2,
    platformY / 2,
    platformY,
    2 * wallThickness - halfW,
    platformY / 2,
    sTowerSize / 2 + platformY / 2,
    -1,
  );
  createStairs(
    platformDepth,
    platformY / 2 + platformHeight / 2,
    platformY / 2,
    platformY,
    sTowerSize - halfW - 2 * wallThickness,
    0,
    sTowerSize / 2,
    1,
  );

  // ==========================================================
  // 7. ARMAZÉM
  // ==========================================================

  const warehouseWidth = halfW - sTowerSize - wallThickness;
  const warehouseDepth = halfD;

  createInnerDoorway(
    warehouseWidth,
    wallThickness / 2,
    halfW - warehouseWidth / 2 - wallThickness / 2,
    wallThickness / 4,
    0,
  );
  createDoubleWindowedWall(warehouseDepth / 2, 7, halfW - warehouseWidth, -warehouseDepth / 4, 90);
  createDoubleWindowedWall(warehouseDepth / 2, 7, halfW - warehouseWidth, (-3 * warehouseDepth) / 4, 90);

  // Primeiro andar
  createFloor(warehouseWidth, warehouseDepth, 0.01, halfW - warehouseWidth / 2, 0, -warehouseDepth / 2);
  createFloor(
    offset,
    halfD - cornerRadius - firstWallWidth - sTowerSize / 2,
    0.01,
    halfW + offset / 2,
    0,
    -(halfD - cornerRadius) / 2,
  );

  // Segundo andar
  createFloor(
    warehouseWidth,
    warehouseDepth,
    platformHeight,
    halfW - warehouseWidth / 2,
    platformY / 2,
    -warehouseDepth / 2,
  );
  createFloor(
    offset,
    platformDepth - wallThickness,
    platformHeight,
    halfW + offset / 2 - wallThickness / 2,
    platformY / 2,
    -halfD + firstWallWidth + cornerRadius + platformDepth / 2,
  );
  createFloor(
    offset,
    offset,
    platformHeight,
    halfW + offset / 2 - wallThickness / 2,
    platformY / 2,
    -sTowerSize / 2 - offset / 2,
  );

  // Teto
  createFloor(
    warehouseWidth,
    warehouseDepth,
    platformHeight,
    halfW - warehouseWidth / 2 - wallThickness / 2,
    platformY+0.015,
    -warehouseDepth / 2 + wallThickness / 4,
  );
  createFloor(
    offset,
    platformDepth - wallThickness,
    platformHeight,
    halfW + offset / 2 - wallThickness / 2,
    platformY,
    -halfD + firstWallWidth + cornerRadius + platformDepth / 2,
  );

  createStairs(
    platformDepth - wallThickness * 2,
    platformY / 2,
    platformY / 2 + 0.1,
    platformY,
    halfW + offset - platformDepth / 2,
    platformY / 2 + platformHeight / 2,
    -sTowerSize,
    -1,
  );
  createStairs(
    platformDepth - wallThickness * 2,
    platformY / 2 + platformHeight / 2,
    platformY / 2,
    platformY,
    halfW + platformDepth / 2 - wallThickness * 0.5,
    0,
    -sTowerSize - platformY / 2,
    1,
  );

  // ==========================================================
  // 8. ALTAR
  // ==========================================================

  const pedestalHeight = 1.5;
  const pedestalPositions = [
    [5, -5],
    [-5, 5],
    [5, 5],
    [-5, -5],
  ];
  castle.pedestals = pedestalPositions.map(([x, z]) => new THREE.Vector3(x, pedestalHeight, z));
  castle.pedestalColors = PEDESTAL_COLORS;

  pedestalPositions.forEach(([x, z], i) => {
    castle.altarObjects.push(createPedestal(x, z, 1, 1, pedestalHeight, PEDESTAL_COLORS[i]));
  });

  // ==========================================================
  // 9. PONTE E CHÃO DO CASTELO
  // ==========================================================

    const floorBase = csgOperand(
      new THREE.BoxGeometry(castleWidth, wallThickness, castleDepth),
      0,
      -wallThickness / 2,
      0,
    );

  const hole = csgOperand(new THREE.CylinderGeometry(5, 5, 2, 32), 0, -0.25, 0);

  const floor = CSG.toMesh(
    CSG.fromMesh(floorBase).subtract(CSG.fromMesh(hole)),
    floorBase.matrix,
    materialAreia,
  );
  fitUVs(floor.geometry, tileOf(materialAreia));
  castle.addFloor(floor);

  const altarGeo = new THREE.CylinderGeometry(5, 5, 1, 32);
  fitUVs(altarGeo, tileOf(materialAltar));
  const altar = new THREE.Mesh(altarGeo, materialAltar);
  altar.position.set(0, -0.25, 0);
  altar.updateMatrix();
  altar.matrixAutoUpdate = false;
  castle.addFloor(altar);
  castle.altarObjects.push(altar);

  // Torres quadradas
   const islandGeo = new THREE.CylinderGeometry(2 * gateOpening, 2 * gateOpening, T, 8);
  fitUVs(islandGeo, tileOf(materialGrama));
  const island = new THREE.Mesh(islandGeo, materialGrama);
  island.position.set(0, -T/2, -1.25*castleDepth);
  island.rotation.y = Math.PI / 8;
  castle.addFloor(island);

  const wall = CSG.toMesh(semicircularArch(5, 8, T, 0, 0, 32), new THREE.Matrix4(), materialMuralha);
  fitUVs(wall.geometry, tileOf(materialMuralha));
  wall.rotateY(Math.PI/2);
  wall.position.set(-2.5, 0, -castleDepth);
  castle.addWall(wall);
  
  // Base do piso principal
  const plinthH = MOAT_DEPTH - 0.01;
  const plinthBase = csgOperand(
    new THREE.BoxGeometry(castleWidth + wallThickness, plinthH, castleDepth + wallThickness),
    0,
    -0.01 - plinthH/2,
    0,
  );
  const plinthHole = csgOperand(new THREE.CylinderGeometry(5.02, 5.02, MOAT_DEPTH + 2, 32), 0, -3, 0);
  const plinthMesh = CSG.toMesh(
    CSG.fromMesh(plinthBase).subtract(CSG.fromMesh(plinthHole)),
    plinthBase.matrix,
    materialMuralha,
  );
  fitUVs(plinthMesh.geometry, tileOf(materialMuralha));
  castle.addDecor(plinthMesh);

  addPlinth(  createFloor(
    offset,
    halfD - cornerRadius - firstWallWidth - sTowerSize / 2,
    T,
    halfW + offset / 2,
    -T/2,
    -(halfD - cornerRadius) / 2,
  ))

  // Torres quadradas
  for (const [px, pz] of [[tower1PosX, tower1PosZ], [tower2PosX, tower2PosZ], [tower3PosX, tower3PosZ]]) {
    addPlinth(createFloor(sTowerSize, sTowerSize, T, px, -T/2, pz, 0, materialAreia));
  }

  // Torres circulares nos cantos
  corners.forEach(([cx, cz]) =>
    addPlinth(createRoundFloor({
      radius: cornerRadius,
      x: cx,
      y: -T/2,
      z: cz,
      start: 0,
      length: 2 * Math.PI,
      height: T,
      segments: 32,
      mat: materialAreia,
    }))
  );

  // Portão

  let gateFloor = gateRoof
  gateFloor[0].push(0.01)
  gateFloor[1].push(0)
  gateFloor[2].push(-0.01)
  gateFloor[3].push(0.01)
  gateFloor[4].push(0.01)

  for (const [w, d, x, z, y] of gateFloor) {
    createFloor(w, d, T, x, -T/2 + y, z, 0, materialAreia);
  }
  for (const [w, x, z, rotY] of gateWalls) {
    for (const s of [-1, 1]) {
      addPlinth(createFloor(w, T, T, s * x, -T/2, z, rotY, materialAreia));
    }
  }
  
  // Ponte
  addPlinth(createFloor(4, 1.5*castleDepth, T, 0, -T/2, -1.35*castleDepth, 0, materialPonte));
  
  // Plataformas de grama e ilha, no meio do fosso
  addPlinth(createFloor(gateOpening+3, 0.375*castleDepth, T, 0, -T/2, -0.875*castleDepth, 0, materialGrama));
  addPlinth(createFloor(gateOpening+1, 5*T/2, T, 0, -T/2, -halfD-gateTowerSize+5*T/2, 0, materialGrama));

  addPlinth(island);
  
  // ==========================================================
  // 10. TOCHAS (só as posições; createCastleTorches cria as tochas)
  // ==========================================================

  // x, y, z em coordenadas locais do castelo; (dx, dz) é a direção para onde a
  // tocha aponta, sempre para longe da parede onde está fixada
  const torchSpots = [];
  const addSpot = (x, y, z, dx, dz, extra = {}) =>
    torchSpots.push({ x, y, z, dir: [dx, dz], ...extra });

  // Pórtico: uma de cada lado do arco externo
  for (const s of [-1, 1]) {
    addSpot(s * (G / 2 - 1.5 * T), 4.5, gateZ - G / 2 - G / 3 + 0.75 * T, -s, 0);
  }

  // Torres cilíndricas: parede interna, nível da plataforma
  const innerR = cornerRadius - wallThickness - 0.03;
  for (const [cx, cz] of corners) {
    const ux = Math.sign(cx);
    const uz = Math.sign(cz);
    addSpot(
      cx + ux * innerR * Math.SQRT1_2,
      platformY + 2.5,
      cz + uz * innerR * Math.SQRT1_2,
      -ux,
      -uz,
    );
  }

  // Torres quadradas: face do pátio, acima do passadiço (z/x = -3 evita as seteiras centrais)
  addSpot(-halfW + wallThickness / 2, platformY + 2.5, -3, 1, 0);
  addSpot(halfW - wallThickness / 2, platformY + 2.5, -3, -1, 0);
  addSpot(-3, platformY + 2.5, halfD - wallThickness / 2, 0, -1);

  // Casa
  addSpot(-halfW + wallThickness / 2, 3.5, 24, 1, 0);          // térreo, parede oeste
  addSpot(-17, 3.5, halfD - wallThickness / 2, 0, -1);         // térreo, parede sul
  addSpot(-12, 13, halfD - wallThickness / 2, 0, -1);          // 2º andar, parede sul

  // Armazém
  addSpot(northWallX, 3.5, -halfD + wallThickness / 2, 0, 1);                       // térreo, parede norte
  addSpot(halfW - warehouseWidth + wallThickness / 2, 3.5, -warehouseDepth / 2, 1, 0); // térreo, parede das janelas
  addSpot(halfW + offset - wallThickness / 2, 3.5, -(halfD - cornerRadius) / 2, -1, 0); // térreo, anexo leste
  addSpot(halfW - wallThickness / 2, 13, -halfD + firstWallWidth / 2 + cornerRadius, -1, 0); // 2º andar

  // Pedestais: na face leste/oeste do fuste, virada para fora do altar
  const shaftHalf = 0.4;
  pedestalPositions.forEach(([x, z], i) => {
    const s = Math.sign(x);
    addSpot(x + s * shaftHalf, 0.8, z, s, 0, {
      scale: 0.5,
      intensity: 6,
      parent: castle.altarObjects[i],
    });
  });

  castle.torchSpots = torchSpots;


  castle.dimensions = { halfW, halfD, wallThickness, wallHeight };
  return castle;
}





// ============================================================
// CHÃO
// ============================================================

export async function createGround(scene, shaderSystem, castle) {
  const before = new Set(scene.children);
  const water = await createWater(scene);
  for (const obj of scene.children) {
    if (!before.has(obj)) obj.position.y = WATER_Y;
  }
  shaderSystem.add(water);

  // Contorno do fosso, em coordenadas locais do castelo
  const { halfW, halfD } = castle.dimensions;
  const minX = -halfW - 40;
  const maxX = halfW + 40;
  const minZ = -4.2 * halfD; // onde a ponte termina (z = -112)
  const maxZ = 3 * halfD;

  // Terra firme: quadrado grande com um furo para o fosso
  const land = new THREE.Shape();
  land.moveTo(-300, -300);
  land.lineTo(300, -300);
  land.lineTo(300, 300);
  land.lineTo(-300, 300);
  land.closePath();
  land.holes.push(roundedRectPath(new THREE.Path(), minX, maxX, minZ, maxZ, 14));

  const landGeo = new THREE.ExtrudeGeometry(land, {
    depth: MOAT_DEPTH,
    bevelEnabled: false,
    curveSegments: 24,
  });
  landGeo.rotateX(Math.PI / 2); // extrusão para baixo; o y do shape vira z
  fitUVs(landGeo, tileOf(materialGrama));

  // Grupo 0 = topo (grama), grupo 1 = barrancos do fosso (areia)
  const terrain = new THREE.Mesh(landGeo, [materialGrama, materialAreia]);
  terrain.position.copy(castle.group.position);
  terrain.rotation.y = castle.group.rotation.y;
  scene.add(terrain);

  // // Leito do fosso, para não ver o vazio por baixo da água
  const bedGeo = new THREE.BoxGeometry(500, 0.5, 500);
  fitUVs(bedGeo, tileOf(materialAreia));
  const bed = new THREE.Mesh(bedGeo, materialAreia);
  bed.position.set(terrain.position.x, -MOAT_DEPTH - 0.25, terrain.position.z);
  scene.add(bed);

  const colliderGeo = new THREE.ExtrudeGeometry(land, {
    depth: 0.5,
    bevelEnabled: false,
    curveSegments: 24,
  });
  colliderGeo.rotateX(Math.PI / 2);


  // ----------------------------------------------------------
  // Caminho ao redor do fosso, ligado ao fim da ponte
  // ----------------------------------------------------------
  const PATH_GAP = 2;      // faixa de grama entre o fosso e o caminho
  const PATH_WIDTH = 4;    // largura do caminho (igual à da ponte)
  const PATH_THICK = 0.03; // espessura; o topo fica um pouco acima da grama
  const R = 14;            // raio dos cantos do fosso (o mesmo usado em land.holes)

  const d1 = PATH_GAP;
  const d2 = PATH_GAP + PATH_WIDTH;

  // Anel: contorno externo com furo interno, ambos paralelos ao fosso
  const ring = roundedRectPath(
    new THREE.Shape(),
    minX - d2, maxX + d2, minZ - d2, maxZ + d2, R + d2,
  );
  ring.holes.push(
    roundedRectPath(new THREE.Path(), minX - d1, maxX + d1, minZ - d1, maxZ + d1, R + d1),
  );

  const ringGeo = new THREE.ExtrudeGeometry(ring, {
    depth: PATH_THICK,
    bevelEnabled: false,
    curveSegments: 24,
  });
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.translate(0, PATH_THICK, 0); // topo em y = PATH_THICK
  fitUVs(ringGeo, tileOf(materialPonte));

  // Trecho que liga a ponte (x = 0, z = minZ) ao anel (z = minZ - d1)
  const linkShape = new THREE.Shape();
  linkShape.moveTo(-2, minZ - d1);
  linkShape.lineTo(2, minZ - d1);
  linkShape.lineTo(2, minZ);
  linkShape.lineTo(-2, minZ);
  linkShape.closePath();

  const linkGeo = new THREE.ExtrudeGeometry(linkShape, {
    depth: PATH_THICK,
    bevelEnabled: false,
  });
  linkGeo.rotateX(Math.PI / 2);
  linkGeo.translate(0, PATH_THICK, 0);
  fitUVs(linkGeo, tileOf(materialPonte));

  // Filhos do terreno: herdam posição e rotação do castelo
  terrain.add(new THREE.Mesh(ringGeo, materialPonte));
  terrain.add(new THREE.Mesh(linkGeo, materialPonte));


  const ground = new THREE.Mesh(colliderGeo, materialInvisivel);
  ground.position.copy(castle.group.position);
  ground.rotation.y = castle.group.rotation.y;
  scene.add(ground);
  return ground;
}

export async function createTrees(
  scene,
  castle,
  { scale = 1, distance = 10, perSide = 5 } = {},
) {
  const { halfW, halfD } = castle.dimensions;

  // Fora do fosso e do caminho (6) + distância extra
  const off = 6 + distance;
  const minX = -halfW - 40 - off;
  const maxX = halfW + 40 + off;
  const minZ = -4.2 * halfD - off;
  const maxZ = 3 * halfD + off;

  const loader = new GLTFLoader();
  const models = await Promise.all(
    ["./Models/tree1.glb", "./Models/tree2.glb"].map((p) => loader.loadAsync(p)),
  );

  // Grupo com a mesma posição e rotação do castelo
  const forest = new THREE.Group();
  forest.position.copy(castle.group.position);
  forest.rotation.y = castle.group.rotation.y;
  scene.add(forest);

  // Cada lado: ponto inicial e final
  const sides = [
    [[minX, minZ], [maxX, minZ]], // norte
    [[minX, maxZ], [maxX, maxZ]], // sul
    [[minX, minZ], [minX, maxZ]], // oeste
    [[maxX, minZ], [maxX, maxZ]], // leste
  ];

  for (const [[x0, z0], [x1, z1]] of sides) {
    for (let i = 0; i < perSide; i++) {
      const t = (i + 0.5) / perSide; // distribui igualmente, longe dos cantos
      const tree = models[i % models.length].scene.clone();
      tree.position.set(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t);
      tree.scale.setScalar(scale);
      forest.add(tree);
    }
  }

  return forest;
}

export async function createTorch(
  scene,
  shaderSystem,
    {
    name = "torch",
    position = new THREE.Vector3(),
    rotationY = 0,
    scale = 1,
    fireSize = new THREE.Vector3(1.6, 3.2, 1.6),
    light = true,
    lightIntensity = 20,
  } = {},
) {
  const torch = new THREE.Group();
  torch.position.copy(position);
  torch.rotation.y = rotationY;
  torch.scale.setScalar(scale);

  const tilt = toRad(20); // inclinação do cabo, afastando o topo da parede
  const dir = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  const handleLen = 2;
  const handleBase = new THREE.Vector3(0, 0, 0.2);

  const addPart = (geometry, material, center, rotX = 0) => {
    fitUVs(geometry, tileOf(material) / 4);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(center);
    mesh.rotation.x = rotX;
    mesh.castShadow = true;
    torch.add(mesh);
  };

  // Placa fixada na parede
  addPart(
    new THREE.BoxGeometry(0.8, 0.8, 0.2),
    materialMuralha,
    new THREE.Vector3(0, 0, 0.1),
  );

  // Cabo
  addPart(
    new THREE.CylinderGeometry(0.12, 0.16, handleLen, 8),
    materialConcreto,
    handleBase.clone().addScaledVector(dir, handleLen / 2),
    tilt,
  );

  // Copa onde o fogo nasce
  addPart(
    new THREE.CylinderGeometry(0.4, 0.22, 0.5, 12),
    materialMuralha,
    handleBase.clone().addScaledVector(dir, handleLen + 0.2),
    tilt,
  );

  // Topo da copa = base da chama
  const flameBase = handleBase.clone().addScaledVector(dir, handleLen + 0.45);

  scene.add(torch);
  torch.updateMatrixWorld(true);

  // Fogo: filho da tocha, então acompanha posição e rotação
  const fire = await createFire(scene, {
    name,
    parent: torch,
    position: flameBase,
    size: fireSize,
  });
  shaderSystem.add(fire);

  // Luz alaranjada com leve tremulação (opcional)
  if (light) {
    const flameLight = new THREE.PointLight(0xff7a1a, lightIntensity, 30, 2);
    flameLight.position
      .copy(flameBase)
      .add(new THREE.Vector3(0, fireSize.y * 0.4, 0));
    torch.add(flameLight);

    const phase = Math.random() * 100;
    shaderSystem.add({
      name: `${name}-light`,
      update(t) {
        flameLight.intensity =
          lightIntensity *
          (0.85 + 0.15 * Math.sin(t * 12 + phase) * Math.sin(t * 5.3 + phase));
      },
      dispose() {
        torch.remove(flameLight);
        flameLight.dispose?.();
      },
    });
  }

  return torch;
}

// Duas tochas na face externa da muralha norte, uma de cada lado do portão
export async function createCastleTorches(castle, shaderSystem) {
  castle.group.updateMatrixWorld(true);

  await Promise.all(castle.torchSpots.map(async (spot, i) => {
    const world = castle.group.localToWorld(new THREE.Vector3(spot.x, spot.y, spot.z));

    const torch = await createTorch(castle.scene, shaderSystem, {
      name: `torch-${i}`,
      position: world,
      rotationY: castle.group.rotation.y + Math.atan2(spot.dir[0], spot.dir[1]),
      scale: spot.scale ?? 1,
      lightIntensity: spot.intensity ?? 20,
      light: spot.light ?? true,
    });

    // As tochas dos pedestais viram filhas do pedestal e somem junto com o altar
    if (spot.parent) spot.parent.attach(torch);
  }));
}
