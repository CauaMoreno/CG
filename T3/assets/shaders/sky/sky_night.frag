vec3 stars(vec3 dir) {
  vec3 p = dir * 70.0;
  vec3 id = floor(p);
  vec3 f = fract(p);

  float h = hash13(id);
  vec3 pos = vec3(hash13(id + 1.7), hash13(id + 5.1), hash13(id + 9.3));
  float d = length(f - pos);

  float s = smoothstep(0.2, 0.0, d) * step(0.96, h); // ~4% das células têm estrela
  float h2 = hash13(id + 7.7);
  float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + h2 * 4.0) + h2 * 100.0);
  vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash13(id + 3.3));

  return tint * s * twinkle * 1.6;
}

vec3 skyColor(vec3 dir) {
  vec3 moonDir = normalize(uLightDir);

  vec3 horizon = vec3(0.07, 0.11, 0.22);
  vec3 zenith  = vec3(0.005, 0.01, 0.04);
  vec3 col = mix(horizon, zenith, pow(clamp(dir.y, 0.0, 1.0), 0.5));
  if (dir.y < 0.0) col = horizon;

  // estrelas (somem perto do horizonte)
  col += stars(dir) * smoothstep(0.0, 0.15, dir.y);

  // lua: halo + disco com crateras procedurais
  float md = max(dot(dir, moonDir), 0.0);
  col += vec3(0.45, 0.55, 0.8) * pow(md, 24.0) * 0.35;

  vec3 up = abs(moonDir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t = normalize(cross(up, moonDir));
  vec3 b = cross(moonDir, t);
  vec2 mp = vec2(dot(dir, t), dot(dir, b)) * 40.0;
  vec3 moonCol = vec3(0.92, 0.94, 1.0) * (0.75 + 0.25 * fbm(mp * 2.5));
  col = mix(col, moonCol, smoothstep(0.9990, 0.9994, md));

  // nuvens escuras com a borda iluminada pela lua
  float c = cloudDensity(dir, 1.2, 0.008, 0.5);
  float rim = pow(md, 6.0);
  vec3 cloudCol = vec3(0.04, 0.06, 0.12) + vec3(0.25, 0.30, 0.45) * rim * (1.0 - c * 0.5);
  col = mix(col, cloudCol, c * 0.85);

  return col;
}
