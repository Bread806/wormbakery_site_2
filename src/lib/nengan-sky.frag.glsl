#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uLight;
uniform float uTime;
uniform float uLightStrength;
uniform float uSectionLight;
uniform int uQuality;

out vec4 sky;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.13, 0.37, 0.71)) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 point) {
  vec3 cell = floor(point);
  vec3 f = fract(point);
  vec3 w = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(hash(cell), hash(cell + vec3(1, 0, 0)),
                hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)));
  cell.z += 1.0;
  vec4 b = vec4(hash(cell), hash(cell + vec3(1, 0, 0)),
                hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)));
  vec4 z = mix(a, b, w.z);
  return mix(mix(z.x, z.y, w.x), mix(z.z, z.w, w.x), w.y);
}

vec3 stars(vec2 p) {
  const float scale = 20.0;
  vec2 cell = floor(p * scale);
  if (hash(vec3(cell, 3.0)) < 0.944) return vec3(0.0);

  vec2 position = 0.18 + 0.64 * vec2(hash(vec3(cell, 4.0)), hash(vec3(cell, 5.0)));
  float radius = length(fract(p * scale) - position);
  float pixel = scale / min(uResolution.x, uResolution.y);
  float glow = exp(-2.8 * pow(radius / pixel, 2.0));
  float twinkle = 0.79 + 0.21 * sin(uTime * 0.63 + position.x * 35.0);
  return vec3(0.24, 0.31, 0.43) * glow * twinkle;
}

float cloudLobe(vec2 point) {
  return 1.0 - smoothstep(0.05, 1.0, dot(point, point));
}

float cloudBank(vec2 ray, vec2 center, vec2 size, float phase) {
  center += vec2(sin(uTime * 0.13 + phase) * 0.09,
                 sin(uTime * 0.09 + phase) * 0.026);
  vec2 p = (ray - center) / size;
  p.y += p.x * sin(phase) * 0.19;
  float body = cloudLobe(p);
  float crest = cloudLobe((p - vec2(-0.26 + 0.23 * cos(phase), 0.27)) / vec2(0.71, 0.77));
  float tail = cloudLobe((p - vec2(0.82, -0.18)) / vec2(0.82, 0.38));
  return 1.0 - (1.0 - body) * (1.0 - crest) * (1.0 - tail);
}

// Sample each depth layer through a group of separately drifting cloud banks.
vec4 cloudVolume(vec2 ray, vec2 pointer, float layer) {
  int steps = uQuality == 0 ? 6 : (uQuality == 1 ? 4 : 2);
  float stepLength = 1.0 / float(steps);
  vec2 drift = uTime * vec2(0.039 + layer * 0.027, -0.017 + layer * 0.009);
  vec2 plane = ray * vec2(5.1 - layer * 0.8, 9.0 - layer * 1.1);
  vec3 weather = vec3(plane * 0.52 + drift * 0.36, 8.0 + layer * 3.8 + uTime * 0.018);
  vec2 curl = vec2(noise(weather), noise(weather + vec3(4.2, 2.4, 7.1))) - 0.5;
  float width = uResolution.x / min(uResolution.x, uResolution.y);
  vec2 edge = ray + curl * vec2(0.11, 0.071);
  float profile;
  if (layer < 0.5) {
    profile = max(cloudBank(edge, vec2(-width * 0.31, 0.29), vec2(0.29, 0.14), 0.7),
                  cloudBank(edge, vec2(width * 0.23, 0.16), vec2(0.34, 0.15), 2.6));
    profile = max(profile, cloudBank(edge, vec2(-width * 0.13, -0.13), vec2(0.25, 0.11), 4.0));
  } else {
    profile = max(cloudBank(edge, vec2(width * 0.29, -0.16), vec2(0.30, 0.15), 4.8),
                  cloudBank(edge, vec2(-width * 0.35, -0.31), vec2(0.37, 0.13), 1.9));
  }
  if (profile < 0.025) return vec4(0.0);
  vec3 origin = vec3(plane + curl * vec2(1.05, 1.44) + drift, 2.0 + layer * 7.2);
  vec3 rayStep = vec3(plane * 0.12, 0.54 + layer * 0.17);

  vec2 toLight = pointer - ray;
  float beam = exp(-dot(toLight, toLight) * (12.0 + layer * 3.0)) * uLightStrength * uSectionLight;
  vec3 lightProbe = normalize(vec3(toLight, -0.34)) * 0.24;
  vec3 cloudColor = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < steps; ++i) {
    float depth = (float(i) + 0.5) * stepLength;
    vec3 samplePoint = origin + rayStep * depth;
    vec3 foldPoint = samplePoint * 2.07 + vec3(4.1, 9.2, -uTime * 0.041);
    float body = noise(samplePoint);
    float folds = noise(foldPoint);
    float wisps = noise(samplePoint * 4.70 + vec3(-uTime * 0.12, 6.2, 3.8));
    float field = 0.47 * body + 0.34 * folds + 0.19 * wisps;
    // The bank bounds the volume, while turbulence erodes its outline and
    // opens gaps in the body instead of filling the entire silhouette.
    float threshold = mix(0.71, 0.31, profile);
    float density = smoothstep(threshold, threshold + 0.20, field) * sin(depth * 3.14159);
    float absorbed = 1.0 - exp(-density * stepLength * 3.9);

    float rim = clamp(0.36 + (folds - noise(foldPoint + vec3(-0.19, 0.43, -0.17))) * 1.9, 0.0, 1.0);
    float ambientLight = (0.29 + rim * 0.71) * exp(-density * 0.96);
    vec3 scattered = vec3(0.042, 0.051, 0.071)
                   + vec3(0.19, 0.23, 0.30) * ambientLight;
    if (beam > 0.012) {
      // A density probe toward the light shades the folds; optical depth
      // keeps the cloud core darker while light reaches its thinner edges.
      float facing = clamp(0.54 + (body - noise(samplePoint + lightProbe)) * 2.2, 0.12, 1.0);
      float penetration = exp(-density * (1.6 + depth * 1.2));
      scattered += vec3(0.32, 0.41, 0.56) * beam * facing * penetration;
    }
    cloudColor += scattered * (transmittance * absorbed);
    transmittance *= 1.0 - absorbed;
  }

  return vec4(cloudColor, 1.0 - transmittance);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 aspect = uResolution / min(uResolution.x, uResolution.y);
  vec2 ray = (uv - 0.5) * aspect;
  vec2 pointer = (uLight - 0.5) * aspect;
  vec2 parallax = (uLight - 0.5) * uLightStrength;

  vec3 color = mix(vec3(0.020, 0.024, 0.043), vec3(0.030, 0.039, 0.066), uv.y);
  color += stars(ray - parallax * 0.007);
  vec4 farCloud = cloudVolume(ray - parallax * 0.013, pointer, 0.0);
  vec4 nearCloud = cloudVolume(ray - parallax * 0.037, pointer, 1.0);
  color = farCloud.rgb + color * (1.0 - farCloud.a);
  color = nearCloud.rgb + color * (1.0 - nearCloud.a);

  float vignette = smoothstep(0.3, 0.95, length((uv - 0.5) * 1.24));
  color *= 1.0 - vignette * 0.32;
  color += (hash(vec3(gl_FragCoord.xy, 2.0)) - 0.5) / 255.0;
  sky = vec4(color, 1.0);
}
