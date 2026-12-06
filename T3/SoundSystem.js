import * as THREE from "three";

export const SOUND_EFFECTS = Object.freeze({
  doorClosing: "Misc/door_closing.wav",
  doorOpening: "Misc/door_opening.wav",
  keyPlaced: "Misc/magic_key_being_placed.wav",
  backgroundMusic: "Misc/background.mp3",
  octopusDamage: "Octopus/octopus_damage.mp3",
  octopusDeath: "Octopus/octopus_death.wav",
  octopusShooting: "Octopus/octopus_shooting.wav",
  playerGrabbingKey: "Player/player_grabbing_key.wav",
  playerHit: "Player/player_hit.wav",
  playerShooting: "Player/player_shooting.wav",
  snailDamage: "Snail/snail_damage.wav",
  snailDeath: "Snail/snail_death.wav",
  snailShooting: "Snail/snail_shooting.wav",
});

export class SoundSystem {
  constructor(camera) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    this.loader = new THREE.AudioLoader();
    this.buffers = new Map();
    this.backgroundMusic = null;
    this.backgroundMusicPromise = null;
  }

  async loadBuffer(soundName) {
    if (!Object.hasOwn(SOUND_EFFECTS, soundName)) {
      throw new Error(`Efeito sonoro desconhecido: ${soundName}`);
    }

    if (!this.buffers.has(soundName)) {
      const bufferPromise = this.loader.loadAsync(
        `./assets/sounds/${SOUND_EFFECTS[soundName]}`
      );
      this.buffers.set(soundName, bufferPromise);
    }

    try {
      return await this.buffers.get(soundName);
    } catch (error) {
      this.buffers.delete(soundName);
      throw error;
    }
  }

  async play(soundName) {
    if (soundName === "backgroundMusic") {
      console.error("Use playBackgroundMusic() para tocar a música de fundo.");
      return null;
    }

    try {
      const buffer = await this.loadBuffer(soundName);
      const sound = new THREE.Audio(this.listener);
      sound.setBuffer(buffer);
      sound.setVolume(0.7);
      sound.play();
      return sound;
    } catch (error) {
      console.error(`Não foi possível tocar o efeito "${soundName}":`, error);
      return null;
    }
  }

  playBackgroundMusic() {
    if (this.backgroundMusic?.isPlaying) {
      return Promise.resolve(this.backgroundMusic);
    }

    if (!this.backgroundMusicPromise) {
      this.backgroundMusicPromise = this.startBackgroundMusic().finally(() => {
        this.backgroundMusicPromise = null;
      });
    }

    return this.backgroundMusicPromise;
  }

  async startBackgroundMusic() {
    try {
      await this.listener.context.resume();
      const buffer = await this.loadBuffer("backgroundMusic");

      if (!this.backgroundMusic) {
        this.backgroundMusic = new THREE.Audio(this.listener);
        this.backgroundMusic.setBuffer(buffer);
        this.backgroundMusic.setLoop(true);
        this.backgroundMusic.setVolume(0.25);
      }

      if (!this.backgroundMusic.isPlaying) {
        this.backgroundMusic.play();
      }

      return this.backgroundMusic;
    } catch (error) {
      console.error("Não foi possível tocar a música de fundo:", error);
      return null;
    }
  }
}
