uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uLightDir;    // direção PARA a luz (normalizada)
uniform vec3 uLightColor;
uniform float uAmbient;

in vec3 vWorldPos;
in vec3 vNormal;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);   // cameraPosition já vem do three
  vec3 L = normalize(uLightDir);

  // cor base: mistura conforme a inclinação da onda
  vec3 base = mix(uDeepColor, uShallowColor, N.y * N.y);

  // difusa (Lambert) + ambiente
  float diff = max(dot(N, L), 0.0);
  vec3 color = base * (uAmbient + diff * uLightColor);

  // brilho especular (Blinn-Phong)
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0);
  color += uLightColor * spec * 0.6;

  // Fresnel: mais "reflexo" em ângulos rasantes
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  color = mix(color, vec3(0.8, 0.9, 1.0), fres * 0.35);

  gl_FragColor = vec4(color, 0.92);
}
