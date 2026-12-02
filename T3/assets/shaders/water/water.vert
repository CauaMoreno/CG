uniform float uTime;
uniform float uAmplitude;

out vec3 vWorldPos;
out vec3 vNormal;

// soma de senoides: altura da onda num ponto (x,z) do mundo
float waveHeight(vec2 p) {
  return sin(p.x * 0.35 + uTime * 1.2) * 0.5
       + sin(p.y * 0.50 + uTime * 0.9) * 0.3
       + sin((p.x + p.y) * 0.80 + uTime * 1.7) * 0.2;
}

void main() {
  vec3 pos = position;
  vec3 wp = (modelMatrix * vec4(pos, 1.0)).xyz;

  pos.y += waveHeight(wp.xz) * uAmplitude;

  // normal por diferenças finitas (derivada numérica da altura)
  float e = 0.1;
  float dx = waveHeight(wp.xz + vec2(e, 0.0)) - waveHeight(wp.xz - vec2(e, 0.0));
  float dz = waveHeight(wp.xz + vec2(0.0, e)) - waveHeight(wp.xz - vec2(0.0, e));
  vNormal = normalize(vec3(-dx * uAmplitude, 2.0 * e, -dz * uAmplitude));

  vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
