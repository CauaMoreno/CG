vec3 skyColor(vec3 dir) {
  vec3 sunDir = normalize(uLightDir);

  // gradiente do horizonte ao zênite
  vec3 horizon = vec3(0.72, 0.86, 0.96);
  vec3 zenith  = vec3(0.16, 0.42, 0.82);
  vec3 col = mix(horizon, zenith, pow(clamp(dir.y, 0.0, 1.0), 0.55));
  if (dir.y < 0.0) col = horizon; // esconde a borda do plano da água

  // sol: halo + disco
  float sd = max(dot(dir, sunDir), 0.0);
  col += vec3(1.0, 0.85, 0.55) * pow(sd, 8.0) * 0.25;
  col += vec3(1.0, 0.95, 0.8) * smoothstep(0.9990, 0.9996, sd) * 1.5;

  // nuvens, sombreadas olhando um pouco em direção ao sol
  float c  = cloudDensity(dir, 1.4, 0.012, 0.45);
  float c2 = cloudDensity(normalize(dir + sunDir * 0.05), 1.4, 0.012, 0.45);
  float shade = clamp(1.0 - (c2 - c) * 2.5, 0.0, 1.0);
  vec3 cloudCol = mix(vec3(0.55, 0.62, 0.74), vec3(1.0), shade);
  col = mix(col, cloudCol, c * 0.9);

  return col;
}
