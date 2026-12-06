uniform float uTime;
uniform vec3 uLightDir; // direção PARA o Sol/Lua

in vec3 vDir;
out vec4 fragColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += noise2(p) * amp;
    p = p * 2.03 + vec2(17.1, 9.2);
    amp *= 0.5;
  }
  return sum;
}

// Densidade de nuvens: projeta a direção num plano e desloca com o vento
float cloudDensity(vec3 dir, float scale, float speed, float coverage) {
  if (dir.y <= 0.0) return 0.0;
  vec2 uv = dir.xz / (dir.y + 0.15) * scale
          + vec2(uTime * speed, uTime * speed * 0.35);
  float n = fbm(uv);
  float d = smoothstep(coverage, coverage + 0.25, n);
  return d * smoothstep(0.0, 0.2, dir.y); // some perto do horizonte
}

// definida em sky_day.frag / sky_night.frag
vec3 skyColor(vec3 dir);

void main() {
  fragColor = vec4(skyColor(normalize(vDir)), 1.0);
}
