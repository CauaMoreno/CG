import * as THREE from "three";
export class ShaderSystem {
  constructor(scene) {
    this.scene = scene;
    this.clock = new THREE.Clock();
    this.effects = new Map();
    this.light = null; // última luz recebida
    this.timeOfDay = null;
  }

  // Registra um efeito. Se já existir um com o mesmo nome, o antigo é descartado.
  add(effect) {
    if (!effect?.name)
      throw new Error("ShaderSystem.add: o efeito precisa de um 'name'");

    this.remove(effect.name);
    this.effects.set(effect.name, effect);

    // aplica a luz que já estava ativa (o efeito pode ser criado depois dela)
    if (this.light) effect.setLight?.(...this.light);
    if (this.timeOfDay) effect.setTimeOfDay?.(this.timeOfDay);
    return effect;
  }

  get(name) {
    return this.effects.get(name);
  }

  remove(name) {
    const effect = this.effects.get(name);
    if (!effect) return;
    effect.dispose?.();
    this.effects.delete(name);
  }

  // Chamar a cada frame, uma vez só
  update() {
    const delta = this.clock.getDelta();
    const elapsed = this.clock.elapsedTime;
    for (const effect of this.effects.values()) effect.update?.(elapsed, delta);
  }

  // Repassa a luz atual para os efeitos que a usam
  setLight(direction, color, ambient) {
    this.light = [direction.clone(), color.clone(), ambient];
    for (const effect of this.effects.values()) {
      effect.setLight?.(direction, color, ambient);
    }
  }

  dispose() {
    for (const effect of this.effects.values()) effect.dispose?.();
    this.effects.clear();
  }

  // Troca tempo do dia pra shader que muda a depender da hora (so usado pro ceu)
  setTimeOfDay(mode) { 
    this.timeOfDay = mode;
    for (const effect of this.effects.values()) effect.setTimeOfDay?.(mode);
  }
}
