out vec3 vDir;

void main() {
  vDir = position; // a esfera é centrada na câmera: a posição já é a direção
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
