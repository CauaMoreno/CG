export class PlayerHealthSystem {
  constructor() {
    this.maxHP = 100;
    this.hp = this.maxHP;

    this.isInvincible = false;

    // Elementos da interface
    this.healthBar = document.getElementById("player-health-fill");
    this.healthContainer = document.getElementById("player-health");

    if (!this.healthBar || !this.healthContainer) {
      console.error("Elementos da barra de HP não encontrados.");
      return;
    }

    this.updateUI();
  }

  // Recebe dano em porcentagem da vida máxima
  takeDamage(percent) {
    if (this.isInvincible || this.hp <= 0) return;

    const damage = this.maxHP * (percent / 100);

    this.hp = Math.max(0, this.hp - damage);

    this.updateUI();

    console.log(`HP do jogador: ${this.hp}/${this.maxHP}`);

    if (this.hp <= 0) {
      this.onPlayerDeath?.();
    }
  }

  // Alterna o modo de invencibilidade
  toggleInvincibility() {
    this.isInvincible = !this.isInvincible;

    this.updateUI();

    console.log(
      this.isInvincible
        ? "Modo de invencibilidade ativado."
        : "Modo de invencibilidade desativado."
    );
  }

  // Atualiza a interface da barra de vida
  updateUI() {
    if (!this.healthBar) return;

    const ratio = this.hp / this.maxHP;

    this.healthBar.style.width = `${ratio * 100}%`;

    // Altera a cor conforme a vida restante
    if (ratio > 0.5) {
      this.healthBar.style.backgroundColor = "#35df65";
    } else if (ratio > 0.25) {
      this.healthBar.style.backgroundColor = "#ffb52e";
    } else {
      this.healthBar.style.backgroundColor = "#ff3333";
    }

    // Destaque visual do modo de invencibilidade
    this.healthContainer.classList.toggle(
      "invincible",
      this.isInvincible
    );
  }

  // Restaura a vida do jogador
  restoreHP() {
    this.hp = this.maxHP;
    this.updateUI();
  }
}
