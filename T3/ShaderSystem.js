import * as THREE from "three";
import { createWater } from "./assets/shaders/water/water.js";

export class ShaderSystem {
  constructor(scene) {
    this.scene = scene;
    this.clock = new THREE.Clock();
    this.effects = new Map();
    this.light = null; // última luz recebida
  }

  add(effect) {
    this.effects.set(effect.name, effect);
    if (this.light) effect.setLight?.(...this.light); // aplica a luz que já estava ativa
    return effect;
  }

  // repassa a luz atual para os efeitos que usam luz
  setLight(direction, color, ambient) {
    this.light = [direction.clone(), color.clone(), ambient];
    for (const effect of this.effects.values())
      effect.setLight?.(direction, color, ambient);
  }

  // carrega os shaders (assíncrono); chame uma vez antes do loop
  async init() {
    this.add(await createWater(this.scene));
  }

  get(name) {
    return this.effects.get(name);
  }

  // chamar a cada frame
  update() {
    const t = this.clock.getElapsedTime();
    for (const effect of this.effects.values()) effect.update(t);
  }

  dispose() {
    for (const effect of this.effects.values()) effect.dispose?.();
    this.effects.clear();
  }
}
