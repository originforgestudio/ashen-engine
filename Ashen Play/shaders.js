// Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
// What the graphics chip runs. Carried over to WebGL 2 and changed from Ashen Core by Nick; how light is put together, mirrored, focused
// and finished follows embw_l0x's Studio Film and Studio Crew releases.

export const VIEW = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
precision highp sampler2DShadow; precision highp sampler2DArrayShadow; precision highp sampler2DArray;
layout(std140) uniform View {
  mat4 camera; mat4 inverseCamera; mat4 sunMatrix;
  vec4 eye;       // where the camera is, time in seconds
  vec4 sun;       // towards the sun or moon, its power
  vec4 sunColor;  // its colour, ambient light
  vec4 horizon;   // colour low in the sky, fog
  vec4 zenith;    // colour overhead, number of lamps
  vec4 frame;     // width, height, clouds, stars
  vec4 wind;      // metres a second, gusts
  vec4 lampAt[16];     // place, radius
  vec4 lampLight[16];  // colour times power, which shadow it has (-1 for none)
  vec4 lampCut[2];     // for the lamps that cast shadows: where the seam is, how far they reach
  vec4 feet[32];       // where people stand: x, y, radius, how dark
  vec4 extra;          // beams, glow of the air towards the sun, lamps that are not remembered
  mat4 steady;         // the camera without the small shift that smooths edges, now
  mat4 before;         // and one picture ago
  vec4 sight;          // tangent of half the view across and up, near, far
  vec4 right; vec4 up; vec4 ahead;   // which way the camera faces. w: shift of this picture across, up, its number
};
#define saturate(x) clamp((x), 0., 1.)
const float PI = 3.14159265359;
`;

export const NOISE = `
uniform sampler3D cells;
float hash1(vec3 p) { p = fract(p * vec3(.1031, .11369, .13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
// Smooth noise. Ashen Core adds up eight hashes. This reads the same kind of lattice from a small 3D texture.
float grain(vec3 p) { vec3 c = floor(p), f = p - c; f = f * f * (3. - 2. * f); return texture(cells, (c + f + .5) / 32.).r; }
float grain2(vec3 p) { return .64 * grain(p) + .36 * grain(p * 2.13 + 7.7); }
`;

export const GIVE = `
layout(location = 0) out vec4 oDirect; layout(location = 1) out vec4 oAmbient; layout(location = 2) out vec4 oNormal; layout(location = 3) out vec4 oMaterial; layout(location = 4) out vec4 oMove;
in vec4 vNow, vWas;
vec2 octa(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return n.xy * .5 + .5; }
void give(vec3 direct, vec3 ambient, float hold, vec3 n, float rough, vec3 base, float metal) {
  oDirect = vec4(min(max(direct, vec3(0.)), vec3(60000.)), 0.); oAmbient = vec4(max(ambient, vec3(0.)), hold); oNormal = vec4(octa(n), rough, 1.); oMaterial = vec4(sqrt(saturate(base)), metal);
  oMove = vec4((vNow.xy / vNow.w - vWas.xy / vWas.w) * .5, 0., 1.);
}
`;

export const LIGHT = `
uniform sampler2DShadow sunMap;
uniform sampler2DArrayShadow lampMap;
uniform sampler2D skyMap;
vec3 toneOut(vec3 c) { return pow(1. - exp(-max(c, vec3(0.))), vec3(1. / 2.2)); }
vec3 toneBack(vec3 c) { return -log(1. - min(pow(max(c, vec3(0.)), vec3(2.2)), vec3(.992))); }

float sunlight(vec3 p, vec3 n) {
  vec4 c = sunMatrix * vec4(p + n * .02, 1.);
  vec3 u = c.xyz * .5 + .5;
  vec2 e = min(u.xy, 1. - u.xy);
  if (min(e.x, e.y) <= 0. || u.z >= 1.) return 1.;
  vec2 px = 1.6 / vec2(textureSize(sunMap, 0));
  float s = 0.;
  for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) s += texture(sunMap, vec3(u.xy + vec2(i, j) * px, u.z - .0006));
  return mix(1., s / 9., smoothstep(0., .04, min(e.x, e.y)));
}

float sunNear(vec3 p, vec3 n, float kept) {
  vec4 c = sunMatrix * vec4(p + n * .03, 1.); vec3 u = c.xyz * .5 + .5; vec2 e = min(u.xy, 1. - u.xy); if (min(e.x, e.y) <= 0. || u.z >= 1.) return kept;
  vec2 px = 1.5 / vec2(textureSize(sunMap, 0)); float s = 0.; for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) s += texture(sunMap, vec3(u.xy + vec2(i, j) * px, u.z - .0008));
  return mix(kept, s / 9., smoothstep(0., .10, min(e.x, e.y)));
}
// A fire's shadow map is a panorama: how far the first person or thing is in every direction round it.
vec3 panorama(vec3 d, vec2 cut) {
  float a = atan(d.y, d.x) - cut.x;
  a -= 2. * PI * floor((a + PI) / (2. * PI));
  return vec3(a / PI, (atan(d.z, length(d.xy)) + 1.35) / 1.95, length(d) / cut.y);
}
float lampShadow(int layer, vec3 p, vec3 n) {
  if (layer < 0) return 1.;
  vec3 l = lampAt[layer].xyz, q = p + n * .03;
  vec3 u = panorama(q - l, lampCut[layer].xy);
  u.xy = vec2(u.x * .5 + .5, u.y);
  if (u.z >= 1. || u.y <= 0. || u.y >= 1.) return 1.;
  float far = u.z * lampCut[layer].y, s = 0.;
  vec2 px = vec2(1.1 / 2048., 1.3 / 512.) * (1. + min(far, 6.) * .35);
  float z = u.z - .035 / lampCut[layer].y;
  for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) s += texture(lampMap, vec4(u.xy + vec2(i, j) * px, float(layer), z));
  return s / 9.;
}

// Light of the lamps on one point: soft on cloth and skin, with a highlight that tightens on smoother things.
int lampsUsed = 64;   // walls and ground already remember the lamps that never move, so they only add the ones that do
vec3 lamps(vec3 p, vec3 n, vec3 v, vec3 base, float rough, float metal, vec3 wrap, float open, vec3 through) {
  vec3 sum = vec3(0.), f0 = mix(vec3(.04), base, metal);
  float a = max(.07, rough * rough), a2 = a * a, nv = max(dot(n, v), .05);
  int count = min(int(zenith.w), lampsUsed);
  for (int i = 0; i < count; ++i) {
    vec3 l = lampAt[i].xyz - p;
    float d2 = max(dot(l, l), .02) + lampAt[i].w * lampAt[i].w * 1.5;      // a flame is not a point
    vec3 e = lampLight[i].rgb / d2;
    if (max(e.r, max(e.g, e.b)) < .0015) continue;
    l = normalize(l);
    float nl = dot(n, l); vec3 round_ = saturate((nl + wrap) / (1. + wrap)); float soft = round_.r;
    float seen = soft > 0. ? lampShadow(int(lampLight[i].w), p, n) : 0.;
    vec3 h = normalize(l + v);
    float nh = saturate(dot(n, h)), k = nh * nh * (a2 - 1.) + 1., vh = saturate(dot(v, h));
    float g = .25 / mix(nv * max(nl, .001), 1., .5 * a + .2);
    vec3 fresnel = f0 + (1. - f0) * pow(1. - vh, 5.);
    vec3 diffuse = base * (1. - metal) * (round_ * round_ + through * saturate(.5 - .5 * nl) * .22);
    sum += e * seen * (diffuse + fresnel * min(a2 / (k * k), 50.) * g * saturate(nl) * .32) * mix(open, 1., .35 * soft);
  }
  return sum;
}

// Fires and lanterns seen in wet stone. Every lamp counts here, also those the ground only remembers.
vec3 glints(vec3 p, vec3 n, vec3 v, float rough) {
  vec3 sum = vec3(0.); float a0 = max(.03, rough * rough), nv = max(dot(n, v), .06); int count = int(zenith.w);
  for (int i = 0; i < count; ++i) {
    if (lampAt[i].w < 0.) continue; vec3 l = lampAt[i].xyz - p; float d2 = dot(l, l), d = sqrt(d2); vec3 e = lampLight[i].rgb / (d2 + .05); if (max(e.r, max(e.g, e.b)) < .0006) continue; l /= d;
    float a = min(1., a0 + (lampAt[i].w + .05) / (2. * d)), thin = a0 / a, nl = saturate(dot(n, l)); vec3 h = normalize(l + v); float nh = saturate(dot(n, h)), a2 = a * a, k = nh * nh * (a2 - 1.) + 1., f = .03 + .97 * pow(1. - saturate(dot(v, h)), 5.);
    sum += e * (nl > 0. ? lampShadow(int(lampLight[i].w), p, n) : 0.) * f * min(a2 / (k * k) * thin * thin, 400.) * .25 / mix(nv, 1., .5) * smoothstep(0., .1, nl) * .55;
  }
  return sum;
}

// What the lamps leave in the air between the eye and a point: the glow round a fire on a misty night.
vec3 lampHaze(vec3 from, vec3 to) {
  vec3 ray = to - from, sum = vec3(0.);
  float reach = length(ray);
  ray /= max(reach, 1e-5);
  int count = int(zenith.w);
  for (int i = 0; i < count; ++i) {
    if (lampAt[i].w < 0.) continue;      // a light for faces only: it leaves nothing in the air
    vec3 q = lampAt[i].xyz - from;
    float along = dot(q, ray), d = sqrt(max(dot(q, q) - along * along, .03));
    sum += lampLight[i].rgb * (atan((reach - along) / d) + atan(along / d)) / d;
  }
  return sum;
}

// How real surfaces shine, after coreMirrored and coreGloss in embwl0x's Studio Crew update. First: the share of everything around that a
// surface mirrors, over its whole lobe. Second: what one light sends to the eye off it, for light of strength one.
vec3 mirrors(vec3 face, float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return face * (-1.04 * a + r.z) + (1.04 * a + r.w); }
vec3 gloss(vec3 n, vec3 v, vec3 l, float wide, vec3 face) {
  vec3 h = normalize(l + v); float nl = saturate(dot(n, l)), nv = max(abs(dot(n, v)), .002), nh = saturate(dot(n, h)), d = nh * nh * (wide - 1.) + 1.;
  float seen = .5 / max(1e-5, nl * sqrt(nv * nv * (1. - wide) + wide) + nv * sqrt(nl * nl * (1. - wide) + wide)); return (face + (1. - face) * pow(1. - saturate(dot(v, h)), 5.)) * (wide / max(1e-9, d * d) * seen * nl);
}
vec3 skyAt(vec3 ray) { return texture(skyMap, vec2(atan(ray.y, ray.x) / (2. * PI) + .5, sqrt(saturate(ray.z)))).rgb; }
vec3 mist(vec3 ray) { return toneBack(horizon.rgb) + extra.y * sunColor.rgb * sun.w * (.55 * pow(saturate(dot(ray, sun.xyz)), 5.) + .16 * pow(saturate(dot(ray, sun.xyz) * .5 + .5), 2.)); }
vec3 air(vec3 light, vec3 p) {
  float far = distance(eye.xyz, p), thick = horizon.w * (1. + .9 * exp(-max(p.z, 0.) * .8));
  return mix(mist((p - eye.xyz) / max(far, .001)), light, exp(-thick * far)) + horizon.w * .24 * lampHaze(eye.xyz, p);
}
float ground(vec2 p) {   // the ground is darker where people stand
  float g = 1.;
  for (int i = 0; i < 32; ++i) { if (feet[i].z <= 0.) break; vec2 d = (p - feet[i].xy) / feet[i].z; float k = dot(d, d); if (k < 4.) g *= 1. - feet[i].w * exp(-k * 1.5); }
  return g;
}
`;

export const SOLID_V =
  VIEW +
  `
in vec3 aPoint; in vec4 aNormal; in vec4 aColor; in vec4 aFinish; in float aKind;
out vec3 vPoint, vNormal; out vec4 vColor, vFinish, vNow, vWas; flat out float vKind;
void main() { vNow = steady * vec4(aPoint, 1.); vWas = before * vec4(aPoint, 1.); vPoint = aPoint; vNormal = aNormal.xyz; vColor = aColor; vFinish = aFinish; vKind = aKind; gl_Position = camera * vec4(aPoint, 1.); }
`;

export const SOLID_F =
  VIEW +
  NOISE +
  LIGHT +
  GIVE +
  `
in vec3 vPoint, vNormal; in vec4 vColor, vFinish; flat in float vKind;
// Courses of stone: how far this point is from the nearest joint, and a number of its own for every stone
vec3 courses(vec2 q, vec2 size) {
  float row = floor(q.y / size.y); q.x += size.x * (.5 * mod(row, 2.) + .22 * (hash1(vec3(row, 3., 1.)) - .5));
  float at = floor(q.x / size.x), own = hash1(vec3(at, row, 9.)); vec2 f = vec2(q.x / size.x - at, q.y / size.y - row), e = (.5 - abs(f - .5)) * size;
  return vec3(min(e.x, e.y), own, hash1(vec3(row, at, 4.)));
}
void main() {
  vec3 p = vPoint, n = normalize(vNormal), toEye = eye.xyz - p, v = normalize(toEye), base = vColor.rgb;
  float rough = vFinish.x, metal = vFinish.y, rugged = vFinish.z * 1.0, open = 1., wet = 0.; int kind = int(vKind + .5);
  float far = length(toEye), near = 1. - smoothstep(5., 26., far);
  if (kind == 1 || kind == 2) {           // 1 paving, 2 a wall
    vec2 q = kind == 1 ? p.xy : vec2(abs(n.x) > .6 ? p.y : p.x, p.z);
    q += .035 * (vec2(grain(p * 1.9), grain(p * 1.9 + 7.)) - .5);
    vec3 b = courses(q, kind == 1 ? vec2(.94, .60) : vec2(.86, .40));
    float joint = smoothstep(.004, .026 + .02 * (1. - near), b.x + .006 * (grain(p * 37.) - .5)), edge = 1. - smoothstep(0., .06, b.x);
    float mottle = grain2(p * 5.1), fine = grain(p * 29.);
    base *= (.70 + .52 * b.y) * (.72 + .56 * mottle) * (.84 + .32 * fine) * mix(.26, 1., joint);
    base = mix(base, base * vec3(.70, .80, .62), smoothstep(.55, .8, grain2(p * .9 + 3.)) * .55 * (kind == 2 ? smoothstep(1.6, 0., p.z) : .5));    // damp and moss low down
    vec3 t = vec3(b.y - .5, b.z - .5, 0.) * .13 + near * (.20 * (vec3(grain(p * 13.), grain(p * 13. + 3.1), grain(p * 13. + 9.7)) - .5) + .12 * (vec3(fine, grain(p * 29. + 5.), 0.) - .45));
    if (kind == 2) t = abs(n.x) > .6 ? t.zxy : t.xzy;
    n = normalize(n + t);
    open = mix(.55, 1., joint) * (kind == 2 ? .5 + .5 * smoothstep(0., .8, p.z) : 1.);
    if (kind == 1) { wet = smoothstep(.57, .70, grain2(vec3(p.xy * .42, 2.))) * mix(1., .35, edge); base *= 1. - .45 * wet; rough = mix(.80, .20, wet); n = normalize(mix(n, normalize(vNormal), wet * .8)); }
  } else if (kind == 3) {                 // cloth hung on a wall: folds that sway
    float s = p.x * 9. + sin(eye.w * .7 + p.x * 2.) * .5 * smoothstep(5., 1.5, p.z); n = normalize(n + vec3(cos(s) * .55, 0., 0.)); base *= .78 + .22 * sin(s + .8); base *= .9 + .2 * grain(p * vec3(60., 60., 90.));
  } else if (kind == 4) {                 // wood, grain along its length
    float g = grain(p * vec3(3., 3., 3.) * vec3(1., 14., 14.)); base *= .62 + .7 * g; base *= .85 + .3 * grain(p * vec3(8., 70., 70.)); n = normalize(n + .10 * (vec3(g, grain(p * 22.), grain(p * 22. + 4.)) - .5));
  } else base *= 1. + rugged * (.55 * (grain(p * 2.5) - .5) + .38 * (grain(p * 18.) - .5));
  float lit = sunlight(p, normalize(vNormal)), nl = saturate(dot(n, sun.xyz)), rim = pow(1. - saturate(dot(n, v)), 3.);
  vec3 h = normalize(sun.xyz + v), up = mix(toneBack(horizon.rgb), toneBack(zenith.rgb) * 1.5 + .012, .5 + .5 * n.z);
  float shine = pow(saturate(dot(n, h)), mix(190., 5., rough * rough));
  if (kind == 1 && n.z > .5) open *= ground(p.xy);
  vec3 spec = mix(vec3(.05), base, metal) * (1. - .72 * rough) * shine;
  vec3 light = sunColor.w * (mix(vec3(.50, .43, .39), vec3(.81, .94, 1.13), .5 + .5 * n.z) * .35 + up * 2.6) * base * open
             + lit * sun.w * sunColor.rgb * (base * nl + spec * nl * 2.8) * mix(open, 1., .4);
  light += metal * (.08 + .28 * rim) * up * base * 3.;
  light += lamps(p, n, v, base, max(rough, .16), metal, vec3(.05), open, vec3(0.)) * mix(open, 1., .3);
  if (wet > .02) { vec3 r = reflect(-v, normalize(mix(n, vNormal, .6))); light += wet * (.03 + .5 * pow(1. - saturate(dot(n, v)), 5.)) * toneBack(skyAt(r)) * open; }
  light += vColor.a * 8. * base;
  give(light, vec3(0.), 0., n, 1., base, metal);
}
`;

export const BODY = `
in vec4 aPoint; in vec4 aNormal; in vec2 aUv; in uvec4 aBone; in vec4 aWeight;
uniform sampler2D bones; uniform int who; uniform vec4 lag; uniform vec4 shift;   // shift: where on the body a carried thing sits
uniform sampler2D bonesWas;
vec3 spot(uint b, vec3 p) { int x = int(b) * 3; vec4 q = vec4(p, 1.); return vec3(dot(texelFetch(bonesWas, ivec2(x, who), 0), q), dot(texelFetch(bonesWas, ivec2(x + 1, who), 0), q), dot(texelFetch(bonesWas, ivec2(x + 2, who), 0), q)); }
vec3 was() { vec3 r = aPoint.xyz / 8000. + shift.xyz, p = aWeight.x * spot(aBone.x, r); if (aWeight.y > 0.) p += aWeight.y * spot(aBone.y, r); if (aWeight.z > 0.) p += aWeight.z * spot(aBone.z, r); if (aWeight.w > 0.) p += aWeight.w * spot(aBone.w, r); return p; }
uniform float moving; vec3 plain;      // how the body moved since the last picture: only looked up for people close by
void limb(uint b, float w, vec3 p, vec3 n, inout vec3 op, inout vec3 on) {
  if (w <= 0.) return;
  int x = int(b) * 3; vec4 a = texelFetch(bones, ivec2(x, who), 0), c = texelFetch(bones, ivec2(x + 1, who), 0), d = texelFetch(bones, ivec2(x + 2, who), 0);
  op += w * vec3(dot(a, vec4(p, 1.)), dot(c, vec4(p, 1.)), dot(d, vec4(p, 1.))); on += w * vec3(dot(a.xyz, n), dot(c.xyz, n), dot(d.xyz, n));
}
void body(out vec3 p, out vec3 n) {
  vec3 rest = aPoint.xyz / 8000. + shift.xyz; float cloth = aPoint.w / 8000.; p = vec3(0.); n = vec3(0.);
  limb(aBone.x, aWeight.x, rest, aNormal.xyz, p, n); limb(aBone.y, aWeight.y, rest, aNormal.xyz, p, n); limb(aBone.z, aWeight.z, rest, aNormal.xyz, p, n); limb(aBone.w, aWeight.w, rest, aNormal.xyz, p, n);
  plain = p;
  // Loose cloth trails behind the body and stirs in the wind. The back of a coat is freer than the front.
  float free = cloth * cloth * mix(.35, 1., smoothstep(-.10, .12, rest.y));
  float t = eye.w, s = sin(t * 2.1 + rest.x * 7. + rest.z * 3.) * .6 + sin(t * 3.7 + rest.x * 13. - rest.z * 5.) * .4;
  p += free * (lag.xyz + wind.xyz * (.022 + .016 * s) + vec3(.012 * s, .010 * s, 0.) * (1. + lag.w));
  p.z = max(p.z, .012 + float(who >= 0) * 0.);
}
`;

export const PERSON_V =
  VIEW +
  BODY +
  `
out vec3 vPoint, vNormal; out vec2 vUv; out float vOpen, vWorn, vHand, vHead; out vec4 vNow, vWas;
void main() {
  vec3 p, n; body(p, n); vPoint = p; vNormal = n; vUv = aUv; vOpen = aNormal.w; vWorn = aPoint.z / 8000. + shift.w; vNow = steady * vec4(p, 1.); vWas = before * vec4(moving > .5 ? p + was() - plain : p, 1.);
  vHand = 0.; vHead = 0.; for (int k = 0; k < 4; ++k) { uint b = aBone[k]; if (b == 8u || b == 9u || b == 11u || b == 12u) vHand += aWeight[k]; if (b == 4u || b == 5u || b == 6u) vHead += aWeight[k]; } gl_Position = camera * vec4(p, 1.);
}
`;

export const PERSON_F =
  VIEW +
  NOISE +
  LIGHT +
  GIVE +
  `
in vec3 vPoint, vNormal; in vec2 vUv; in float vOpen, vWorn, vHand, vHead;
uniform sampler2D paint, bump, finish; uniform vec3 amb[6]; uniform vec4 kept; uniform vec4 look; uniform vec4 dye;  // look: exposure of the paint, warmth of skin, metal, roughest. dye: another colour for the clothes, how strong
uniform vec4 burn; uniform float veins;   // burn: where the light took hold of them, and how far it has eaten; veins: gold under the skin
void main() {
  vec3 p = vPoint, geo = normalize(vNormal), toEye = eye.xyz - p, v = normalize(toEye);
  if (!gl_FrontFacing && dot(geo, v) < 0.) geo = -geo;
  vec3 dx = dFdx(p), dy = dFdy(p); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 a = cross(dy, geo), b = cross(geo, dx), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  vec3 m = texture(bump, vUv).xyz * 2. - 1.; vec3 n = normalize(T * s * m.x * .85 + B * s * m.y * .85 + geo * max(m.z, .2));
  if (any(isnan(n))) n = geo;
  vec3 base = texture(paint, vUv).rgb * look.x; vec3 f = texture(finish, vUv).rgb;
  float hi = max(base.r, max(base.g, base.b)), lo = min(base.r, min(base.g, base.b)), rg = base.r / max(base.g, .001), gb = base.g / max(base.b, .001);
  float own = max(look.y - 2., 0.), warm = own > 0. ? 0. : min(look.y, 1.);
  // Skin is only looked for on heads and arms. There it is warm, light and never far from the ratio of blood to melanin.
  float where = max(smoothstep(.35, .8, vHead), smoothstep(.25, .6, vHand)), skin = where * warm * smoothstep(.13, .24, hi) * smoothstep(1.12, 1.32, rg) * smoothstep(3.6, 2.8, rg) * smoothstep(1., 1.15, gb) * smoothstep(3.2, 2.2, gb);
  float told = step(f.r, .95); skin = mix(skin, smoothstep(.62, .76, f.r), told);     // sculpted people say themselves what is skin and what is hair
  float hair = mix(smoothstep(.35, .8, vHead) * warm * (1. - skin), smoothstep(.36, .44, f.r) * smoothstep(.62, .56, f.r), told);
  if (dye.a > 0.) { float g = dot(base, vec3(.30, .59, .11)); vec3 c = mix(base * dye.rgb, g * dye.rgb * 1.6, .45); base = mix(base, c, dye.a * (1. - skin) * mix(1. - smoothstep(0., .06, vWorn - (dye.a > .99 ? 1.600 : 1.51)), 1. - smoothstep(.18, .26, f.r), told)); }
  float metal = saturate(f.b * 1.2 - .1) * look.z * (1. - skin), rough = mix(clamp(f.g, .50, look.w), .50, skin); rough = mix(rough, clamp(f.g, .20, .62), metal);
  float open = saturate(1.30 * vOpen + .10), far = length(toEye);
  // pores and small differences of blood. They fade before they get finer than the picture
  if (skin > .01) { float wide = length(dx) * 620., pore = (grain(p * 0. + vec3(vUv * 900., 5.)) - .5) * (1. - smoothstep(.15, 1.2, wide)), patch_ = grain(vec3(vUv * 60., 11.)) - .5; base *= 1. + skin * (pore * .10 + patch_ * vec3(.05, .10, .11)); n = normalize(n + skin * .10 * (1. - smoothstep(.2, 1., wide)) * (vec3(grain(vec3(vUv * 700., 1.)), grain(vec3(vUv * 700., 9.)), .5) - .5)); }
  float lit = kept.y > .5 ? sunNear(p, geo, kept.x) : sunlight(p, geo), nl = dot(n, sun.xyz), rim = pow(1. - saturate(dot(n, v)), 3.);
  vec3 h = normalize(sun.xyz + v), up = mix(toneBack(horizon.rgb), toneBack(zenith.rgb) * 1.5 + .012, .5 + .5 * n.z), wrap = mix(vec3(.25), vec3(.30, .21, .17), skin), soft = saturate((nl + wrap) / (1. + wrap)); soft *= mix(soft, vec3(1.), skin * .6);
  vec3 blood = mix(vec3(0.), vec3(.38, .13, .075), skin); float nh = saturate(dot(n, h)), shine = pow(nh, mix(120., 7., rough * rough)) * (1. - .75 * rough);
  // metal has no colour of its own but what it mirrors: the sky over the walls, the walls, the ground
  vec3 face = mix(vec3(.04), base * 1.25 + .06, metal); float nv = saturate(abs(dot(n, v))), wide = min(1., max(rough * rough * rough * rough, 4e-4) + min(.18, .30 * (dot(dFdx(n), dFdx(n)) + dot(dFdy(n), dFdy(n)))));
  vec3 r = reflect(-v, n), r2 = r * r, round_ = kept.y > .5 ? (r2.x * (r.x > 0. ? amb[0] : amb[1]) + r2.y * (r.y > 0. ? amb[2] : amb[3]) + r2.z * (r.z > 0. ? amb[4] : amb[5])) * 1.12 : mix(sunColor.w * vec3(.44, .40, .36) + .25 * lit * sun.w * sunColor.rgb * saturate(sun.z), toneBack(horizon.rgb), smoothstep(-.1, .35, r.z));
  round_ = mix(round_, toneBack(skyAt(normalize(vec3(r.xy, max(r.z, .02))))), smoothstep(.34 - .4 * rough, .40 + .5 * rough, r.z) * mix(.55, 1., kept.x)); vec3 sheen = mirrors(face, rough, nv) * round_ * mix(.55 * (1. - rough), 1., metal) * (1. - .8 * skin) * open * mix(1., open, .6);
  vec3 spec = min(gloss(n, v, sun.xyz, wide, face), vec3(9.)) * mix(.8, 1., metal); spec = mix(spec, vec3(.026 * pow(nh, 28.) + .05 * pow(nh, 120.)) * 2.4, skin);     // skin has two highlights: a wide dull one and a small one of oil
  vec3 n2 = n * n, felt = n2.x * (n.x > 0. ? amb[0] : amb[1]) + n2.y * (n.y > 0. ? amb[2] : amb[3]) + n2.z * (n.z > 0. ? amb[4] : amb[5]), all = mix(sunColor.w * (mix(vec3(.50, .43, .39), vec3(.81, .94, 1.13), .5 + .5 * n.z) * .35 + up * 2.6), felt * 1.12, kept.y); up = mix(up, felt * .8, kept.y);
  float hem = mix(.72, 1., smoothstep(0., .55, p.z));       // less light reaches the hem
  vec3 ambient = all * base * open * (1. - metal) * hem;
  vec3 light = lit * sun.w * sunColor.rgb * (base * (1. - metal) * soft + spec * mix(1., saturate(nl), skin) + (rim * (.05 + .35 * base) * saturate(nl * 2. + .2) + skin * base * vec3(.18, .043, .02) * pow(saturate(-nl), 3.) * rim)) * mix(open, 1., .45);
  light += sheen + rim * (.10 * (1. - metal) + .12 * hair) * mix(vec3(.6), base * 2. + .05, hair) * up * open;     // the edge of cloth and hair catches the sky
  light += lamps(p, n, v, base, rough, metal, mix(vec3(.24), vec3(.28, .215, .185), skin), open, blood + hair * base * 1.5);
  light *= hem; light += base * own * 4.;
  if (burn.w > 0. || veins > 0.) {      // cracks of light run ahead over skin and cloth, then the edge comes and nothing is left behind it
    float reach = length(p - burn.xyz) + .30 * (grain(p * 5.3 + 2.) - .5) + .13 * (grain(p * 17.) - .5), ahead_ = reach - burn.w; vec3 wv = p + .034 * (vec3(grain(p * 23.), grain(p * 23. + 5.), grain(p * 23. + 9.)) - .5) + .017 * (vec3(grain(p * 71.), grain(p * 71. + 5.), grain(p * 71. + 9.)) - .5);
    float c1 = abs(grain(wv * 17. + 4.) - .5), c2 = abs(grain(wv * 43. + 9.) - .5), crackle = max(smoothstep(.020, .0, c1), .42 * smoothstep(.022, .0, c2)), on = smoothstep(veins, veins - .26, reach);
    if (burn.w > 0. && ahead_ < 0.) discard; float edge = burn.w > 0. ? exp(-ahead_ * 70.) : 0., warm_ = burn.w > 0. ? exp(-ahead_ * 13.) : 0.;
    light += vec3(1., .33, .035) * (crackle * on * 1.5 + on * base * .30 + warm_ * (.10 + base * 2.5) + edge * 5.) + vec3(1., .76, .36) * (crackle * crackle * on * .40 + edge * edge * 9.);
  }
  give(light, ambient, 1., n, own > 0. ? 1. : mix(max(rough, .34), 1., 1. - metal), base, metal);
}
`;

export const SUN_SOLID_V = VIEW + "in vec3 aPoint; void main() { gl_Position = sunMatrix * vec4(aPoint, 1.); }";

export const SUN_PERSON_V = VIEW + BODY + "void main() { vec3 p, n; body(p, n); gl_Position = sunMatrix * vec4(p, 1.); }";

export const PANORAMA = `
uniform int lamp; uniform vec3 centre; uniform float turn;
vec4 place(vec3 p) {
  vec3 l = lampAt[lamp].xyz, d = p - l, c = centre - l; vec2 cut = lampCut[lamp].xy;
  float mid = atan(c.y, c.x) - cut.x; mid -= 2. * PI * floor((mid + PI) / (2. * PI));
  float a = atan(d.y, d.x) - cut.x - mid; a -= 2. * PI * floor((a + PI) / (2. * PI));
  return vec4((mid + a) / PI + turn, (atan(d.z, length(d.xy)) + 1.35) / 1.95 * 2. - 1., length(d) / cut.y * 2. - 1., 1.);
}
`;

export const LAMP_PERSON_V = VIEW + BODY + PANORAMA + "void main() { vec3 p, n; body(p, n); gl_Position = place(p); }";

export const LAMP_SOLID_V = VIEW + PANORAMA + "in vec3 aPoint; void main() { gl_Position = place(aPoint); }";

export const NOTHING_F = `#version 300 es
precision mediump float; void main() {}`;

export const SCREEN_V = `#version 300 es
out vec2 uv; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); uv = p; gl_Position = vec4(p * 2. - 1., 1., 1.); }`;

export const SKY = `
uniform sampler2D cloudMap;       // clouds, marched through once with the light of their hour and kept as a picture of the whole dome
vec3 bareSky(vec3 ray) {
  float z = max(ray.z, 0.); vec3 sky = mix(horizon.rgb, zenith.rgb, pow(z, .58)); float s = max(dot(ray, sun.xyz), 0.);
  sky += (vec3(.25, .17, .08) * pow(s, 24.)) * step(.5, sunColor.r / max(sunColor.b, .01)) + sunColor.rgb * (.10 * pow(s, 60.) + .26 * pow(s, 700.));
  sky += sunColor.rgb * .75 * smoothstep(.99955, .99975, s) * (.75 + .35 * grain(ray * 90.));                              // the disc of the moon or sun
  if (frame.w > 0.) { vec3 q = ray * 170., c = floor(q); float h = hash1(c), d = length(fract(q) - .5); sky += frame.w * exp(-d * d * 70.) * smoothstep(.90, 1., h) * mix(vec3(.62, .8, 1.), vec3(1., .82, .54), hash1(c + 1.)); }
  return sky;
}
vec4 cloudAt(vec3 ray, float blur) { vec4 c = textureLod(cloudMap, vec2(fract(atan(ray.y, ray.x) / (2. * PI) + .5 + eye.w * .000045), sqrt(saturate(ray.z))), blur); return vec4(c.rgb, c.a * smoothstep(.0, .035, ray.z)); }
`;

export const PANO_F =
  VIEW +
  NOISE +
  LIGHT +
  SKY +
  `
in vec2 uv; out vec4 outColor;
void main() {
  float a = (uv.x - .5) * 2. * PI, z = uv.y * uv.y, r = sqrt(max(0., 1. - z * z)); vec3 ray = vec3(cos(a) * r, sin(a) * r, z); vec4 c = cloudAt(ray, 1.6);
  outColor = vec4(toneOut(mix(toneBack(bareSky(ray)), toneBack(c.rgb), c.a)), 1.);
}
`;

export const SKY_F =
  VIEW +
  NOISE +
  LIGHT +
  SKY +
  `
layout(location = 0) out vec4 oDirect; layout(location = 1) out vec4 oAmbient; layout(location = 2) out vec4 oNormal; layout(location = 3) out vec4 oMaterial; layout(location = 4) out vec4 oMove; in vec2 uv;
void main() {
  vec4 q = inverseCamera * vec4(uv * 2. - 1., 1., 1.); vec3 far = q.xyz / q.w, ray = normalize(far - eye.xyz); vec4 c = cloudAt(ray, 0.);
  vec3 sky = mix(toneBack(bareSky(ray)), toneBack(c.rgb), c.a), low = toneBack(horizon.rgb);
  sky = mix(mix(low, mist(ray), .85), sky + (mist(ray) - low) * .6 * exp(-max(ray.z, 0.) * 5.), smoothstep(-.02, .10, ray.z)); oDirect = vec4(sky + horizon.w * .24 * lampHaze(eye.xyz, eye.xyz + ray * 60.), 1.);
  oAmbient = oNormal = oMaterial = vec4(0.); vec4 a = steady * vec4(far, 1.), b = before * vec4(far, 1.); oMove = vec4((a.xy / a.w - b.xy / b.w) * .5, 0., 1.);
}
`;

export const FLAME_V =
  VIEW +
  `
uniform vec4 at; uniform vec4 size; out vec2 q; out float vSeed;   // at: foot of the fire, seed.  size: width, height
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); q = vec2(c.x * 2. - 1., c.y); vSeed = at.w;
  vec2 d = normalize(eye.xy - at.xy); vec3 side = vec3(-d.y, d.x, 0.);
  gl_Position = camera * vec4(at.xyz + side * q.x * size.x + vec3(0., 0., 1.) * (q.y * 1.12 - .06) * size.y + vec3(d, 0.) * .05, 1.);
}`;

export const FLAME_F =
  VIEW +
  NOISE +
  LIGHT +
  `
in vec2 q; in float vSeed; out vec4 outColor;
void main() {
  float t = eye.w, y = q.y, x = q.x; vec3 s = vec3(vSeed * 3.7, 0., 0.);
  float lick = grain(vec3(x * 2.4 + vSeed, y * 2.6 - t * 2.1, t * .45) + s) - .5, small = grain(vec3(x * 6.5, y * 6. - t * 4.6, t * .8) + s) - .5;
  x += lick * (.18 + 1.05 * y) + small * .30 * y;
  float width = .60 * pow(max(1. - y, 0.), .62) * (.55 + .45 * smoothstep(0., .22, y)), body = 1. - smoothstep(width * .25, width, abs(x));
  float eat = grain(vec3(q.x * 4.2, y * 3.6 - t * 3.4, t * .6 + 4.) + s); body *= smoothstep(.0, .30, body * 1.15 + eat * .95 - y * 1.15 - .18);
  float hot = saturate(body * (1.45 - y * 1.05)); if (hot < .01) discard;
  vec3 c = mix(vec3(.85, .10, .012), mix(vec3(1., .36, .05), vec3(1., .74, .34), smoothstep(.45, .95, hot)), smoothstep(.05, .5, hot));
  outColor = vec4(c * hot * 5.2 * smoothstep(0., .06, y), hot * .55);
}`;

export const EMBER_V =
  VIEW +
  `
uniform vec4 at; uniform vec4 size; out float glow; out vec3 tint;    // at: foot of the fire, seed.  size: spread, height, how many a second, big
float h(float n) { return fract(sin(n * 91.3458 + at.w * 7.77) * 47453.5453); }
void main() {
  float i = float(gl_VertexID), life = 2.2 + 2.6 * h(i + .3), k = fract(eye.w / life + h(i)), born = floor(eye.w / life + h(i)), a = 6.283 * h(i + born * 1.7), r = size.x * (.15 + .5 * h(i + 2.1));
  vec3 p = at.xyz + vec3(cos(a) * r, sin(a) * r, .25);
  p.z += size.y * pow(k, .8) * (.5 + .7 * h(i + 5.)); float w = eye.w * (1.2 + h(i + 6.)) + i;
  p.xy += (vec2(sin(w * 2.3) + .6 * sin(w * 5.1), cos(w * 1.9) + .6 * sin(w * 4.3)) * .10 + wind.xy * .30 * k * life * .3) * (k + .1);
  gl_Position = camera * vec4(p, 1.); glow = smoothstep(0., .06, k) * pow(1. - k, 1.4) * (.6 + .4 * sin(w * 9.)); tint = mix(vec3(1., .22, .03), vec3(1., .62, .22), h(i + 8.) * (1. - k));
  gl_PointSize = clamp(size.w * frame.y * (.0065 + .006 * h(i + 7.)) / gl_Position.w, 1., 9.); if (gl_PointSize <= 1.2) glow *= .6;
}`;

export const EMBER_F = `#version 300 es
precision highp float; in float glow; in vec3 tint; out vec4 outColor;
void main() { float d = length(gl_PointCoord - .5) * 2.; outColor = vec4(tint * glow * 5. * smoothstep(1., .1, d), 0.); }`;

export const DUST_V =
  VIEW +
  `
out float glow; float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {     // motes that drift round the camera and light up near the fires
  float i = float(gl_VertexID); vec3 box = vec3(9., 9., 3.4), p = vec3(h(i), h(i + .37), h(i + .71)) * box + eye.w * (vec3(.05, .03, .02) * (.4 + h(i + 2.)) + wind.xyz * .05);
  vec3 c = vec3(eye.xy, 1.7); p = c + mod(p - c, box) - box * .5; p.z = max(p.z, .05); p.xy += .12 * vec2(sin(eye.w * .6 + i), cos(eye.w * .5 + i * 1.3));
  float e = 0.; int count = int(zenith.w); for (int k = 0; k < count; ++k) { vec3 d = lampAt[k].xyz - p; e += lampLight[k].r / (dot(d, d) + .4); }
  gl_Position = camera * vec4(p, 1.); float far = gl_Position.w; glow = min(e * .016, .5) * smoothstep(.4, 1.2, far) * smoothstep(8., 4., far); gl_PointSize = clamp(frame.y * .0042 / far, 1., 5.);
}`;

export const DUST_F = `#version 300 es
precision highp float; in float glow; out vec4 outColor;
void main() { float d = length(gl_PointCoord - .5) * 2.; outColor = vec4(vec3(1., .72, .45) * glow * smoothstep(1., .2, d), 0.); }`;

export const DOWN_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 outColor; uniform sampler2D from; uniform vec2 px; uniform float first;
vec3 q(float x, float y) { vec3 c = texture(from, uv + vec2(x, y) * px).rgb; return first > 0. ? c * smoothstep(.55, 2.4, max(c.r, max(c.g, c.b))) / (1. + .06 * max(c.r, max(c.g, c.b))) : c; }
void main() { outColor = vec4((q(-1., -1.) + q(1., -1.) + q(-1., 1.) + q(1., 1.)) * .125 + (q(-2., 0.) + q(2., 0.) + q(0., -2.) + q(0., 2.)) * .0625 + q(0., 0.) * .25, 1.); }`;

export const UP_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 outColor; uniform sampler2D from; uniform vec2 px; uniform float part;
void main() { vec3 c = texture(from, uv).rgb * 4.; for (int i = 0; i < 4; ++i) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture(from, uv + o * px).rgb + 2. * texture(from, uv + vec2(o.x, 0.) * px * float((i & 1) == 0)).rgb * 1. + 2. * texture(from, uv + vec2(0., o.y) * px * float(i < 2)).rgb; } outColor = vec4(c / 24. * part, 1.); }`;

export const RAYS_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 outColor; uniform sampler2D picture; uniform vec4 at;
float h(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() { vec2 d = (at.xy - uv) / 30.; float j = h(gl_FragCoord.xy + fract(at.w) * 37.), k = 1.; vec3 sum = vec3(0.); vec2 p = uv + d * j; for (int i = 0; i < 30; ++i) { if (p.x >= 0. && p.x <= 1. && p.y >= 0. && p.y <= 1.) { vec4 c = texture(picture, p); sum += min(c.rgb, vec3(3.)) * c.a * k; } k *= .955; p += d; }
  float near = exp(-length((at.xy - uv) * vec2(1.6, 1.)) * 1.5); outColor = vec4(sum / 30. * at.z * (.25 + near), 0.); }`;

export const DEPTH = `
uniform sampler2D depthMap, normalMap, nearMap;    // nearMap: metres from the eye along the view, half size
vec3 octaBack(vec2 e) { e = e * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.xy += vec2(n.x >= 0. ? -t : t, n.y >= 0. ? -t : t); return normalize(n); }
float metres(float d) { float n = sight.z, f = sight.w; return 2. * n * f / (f + n - (2. * d - 1.) * (f - n)); }
vec3 placeAt(vec2 uv, float z) { vec2 q = (uv * 2. - 1. - vec2(right.w, up.w)) * sight.xy; return eye.xyz + z * (ahead.xyz + q.x * right.xyz + q.y * up.xyz); }
vec3 seenAt(vec3 p) { vec3 d = p - eye.xyz; float z = dot(d, ahead.xyz); return vec3((vec2(dot(d, right.xyz), dot(d, up.xyz)) / (max(z, 1e-4) * sight.xy) + vec2(right.w, up.w)) * .5 + .5, z); }
ivec2 pick() { int k = int(ahead.w) & 3; return ivec2(k == 1 || k == 2 ? 1 : 0, k == 1 || k == 3 ? 1 : 0); }     // which of four pixels stands for them this time
float shuffle(vec2 at, float salt) { return fract(52.9829189 * fract(dot(at + 5.588238 * mod(ahead.w, 64.) + salt * 17.3, vec2(.06711056, .00583715)))); }
void frame_(vec3 n, out vec3 t, out vec3 b) { vec3 h = abs(n.z) < .9 ? vec3(0., 0., 1.) : vec3(1., 0., 0.); t = normalize(cross(h, n)); b = cross(n, t); }
`;

export const NEAR_F =
  VIEW +
  DEPTH +
  `
out vec4 outColor; void main() { float d = texelFetch(depthMap, min(ivec2(gl_FragCoord.xy) * 2 + pick(), textureSize(depthMap, 0) - 1), 0).r; outColor = vec4(d >= 1. ? 1000. : metres(d), 0., 0., 1.); }`;

export const CORNER_F =
  VIEW +
  DEPTH +
  `
out vec4 outColor;
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy), at = min(g * 2 + pick(), textureSize(depthMap, 0) - 1); float z = texelFetch(nearMap, g, 0).r; if (z > 90.) { outColor = vec4(1.); return; }
  vec3 n = octaBack(texelFetch(normalMap, at, 0).xy), p = placeAt((vec2(at) + .5) / vec2(textureSize(depthMap, 0)), z), t, b; frame_(n, t, b);
  float radius = clamp(.050 * z, .16, 1.5), spin = 6.2831853 * shuffle(vec2(g), 0.), hidden = 0.; const int TAPS = 10; float r0 = shuffle(vec2(g), 3.);
  for (int i = 0; i < TAPS; ++i) {
    float u = (float(i) + fract(r0 + float(i) * .618034)) / float(TAPS), a = spin + float(i) * 2.3999632, r = sqrt(u); vec3 d = t * (r * cos(a)) + b * (r * sin(a)) + n * sqrt(max(0., 1. - u));
    float far = mix(.12, 1., fract(u * 7.31 + r0)); vec3 q = p + n * (.02 * radius + .002 * z) + d * radius * far, s = seenAt(q); if (s.z <= 0. || any(lessThan(s.xy, vec2(0.))) || any(greaterThan(s.xy, vec2(1.)))) continue;
    float gap = s.z - texture(nearMap, s.xy).r; hidden += smoothstep(.01 * radius, .05 * radius, gap) * (1. - smoothstep(radius * .5, radius * 1.6, gap));
  }
  outColor = vec4(pow(1. - hidden / float(TAPS), 1.7), 0., 0., 1.);
}`;

export const SOFTEN_F =
  VIEW +
  DEPTH +
  `
uniform sampler2D from; out vec4 outColor;
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy), most = textureSize(from, 0) - 1; float z = texelFetch(nearMap, g, 0).r, sum = 0., all = 0.;
  for (int j = -2; j <= 2; ++j) for (int i = -2; i <= 2; ++i) { ivec2 q = clamp(g + ivec2(i, j), ivec2(0), most); float w = exp(-abs(texelFetch(nearMap, q, 0).r - z) / (.012 * z + .01)) * (abs(i) == 2 || abs(j) == 2 ? .6 : 1.); sum += texelFetch(from, q, 0).r * w; all += w; }
  outColor = vec4(all > 0. ? sum / all : 1., 0., 0., 1.);
}`;

export const LIT_F =
  VIEW +
  `
uniform sampler2D directMap, ambientMap; out vec4 outColor;
void main() { ivec2 g = ivec2(gl_FragCoord.xy) * 2, m = textureSize(directMap, 0) - 1; vec3 c = vec3(0.); for (int i = 0; i < 4; ++i) { ivec2 q = min(g + ivec2(i & 1, i >> 1), m); c += texelFetch(directMap, q, 0).rgb + texelFetch(ambientMap, q, 0).rgb; } c *= .25; float peak = max(c.r, max(c.g, c.b)); outColor = vec4(c * min(1., 8. / max(peak, 1e-4)), 1.); }`;

export const MIRROR_F =
  VIEW +
  DEPTH +
  `
uniform sampler2D litMap; out vec4 outColor;
void main() {
  outColor = vec4(0.); ivec2 g = ivec2(gl_FragCoord.xy), at = min(g * 2 + pick(), textureSize(depthMap, 0) - 1); float z = texelFetch(nearMap, g, 0).r; vec4 nm = texelFetch(normalMap, at, 0); if (z > 60. || nm.z > .62 || nm.a < .5) return;
  vec2 size = vec2(textureSize(depthMap, 0)), uv = (vec2(at) + .5) / size; vec3 n = octaBack(nm.xy), p = placeAt(uv, z), v = normalize(eye.xyz - p), t, b; float rough = nm.z; frame_(n, t, b);
  float a = .30 * rough * rough, u1 = shuffle(vec2(g), 1.) * .9, u2 = shuffle(vec2(g), 2.), c = sqrt((1. - u1) / (1. + (a * a - 1.) * u1)), s = sqrt(max(0., 1. - c * c)); vec3 h = normalize(t * (s * cos(6.2831853 * u2)) + b * (s * sin(6.2831853 * u2)) + n * c), r = reflect(-v, h); if (dot(r, n) <= .01) r = reflect(-v, n);
  float reach = clamp(z * 2.2, 5., 40.), jitter = shuffle(vec2(g), 5.), last = 0.; const int STEPS = 26; p += n * (.004 * z + .004);
  for (int i = 0; i < STEPS; ++i) {
    float k = (float(i) + jitter) / float(STEPS), along = reach * (.35 * k + .65 * k * k) + .01; vec3 q = seenAt(p + r * along); if (q.z <= .05 || any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) break;
    float gap = q.z - texture(nearMap, q.xy).r;
    if (gap > 0.) {
      float lo = last, hi = along; for (int m = 0; m < 5; ++m) { float mid = (lo + hi) * .5; vec3 w = seenAt(p + r * mid); if (w.z - texture(nearMap, w.xy).r > 0.) hi = mid; else lo = mid; }
      vec3 w = seenAt(p + r * hi); float left = w.z - texture(nearMap, w.xy).r;
      if (left < .08 + hi * .04 + (along - last) * .35) { vec2 e = min(w.xy, 1. - w.xy); float fade = smoothstep(0., .07, min(e.x, e.y)) * (1. - smoothstep(.7 * reach, reach, hi)), lod = log2(max(1., rough * rough * length((w.xy - uv) * size) * .55)); outColor = vec4(textureLod(litMap, w.xy, lod).rgb * fade, fade); return; }
    }
    last = along;
  }
}`;

export const COMPOSE_F =
  VIEW +
  NOISE +
  LIGHT +
  DEPTH +
  `
uniform sampler2D directMap, ambientMap, materialMap, openMap, seenMap; uniform vec4 put; out vec4 outColor;    // put: corners, reflections, how much of the sky lands in water, which map to show
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy); vec4 direct = texelFetch(directMap, g, 0); float depth = texelFetch(depthMap, g, 0).r; if (depth >= 1.) { outColor = direct; return; }
  vec4 around = texelFetch(ambientMap, g, 0), nm = texelFetch(normalMap, g, 0), mt = texelFetch(materialMap, g, 0); vec2 size = vec2(textureSize(depthMap, 0)), uv = (vec2(g) + .5) / size; float z = metres(depth); vec3 p = placeAt(uv, z), n = octaBack(nm.xy), v = normalize(eye.xyz - p), base = mt.rgb * mt.rgb; float rough = nm.z, metal = mt.a;
  // the half-size passes, taking only neighbours at the same distance
  ivec2 half_ = textureSize(openMap, 0); vec2 q = uv * vec2(half_) - .5; ivec2 o = ivec2(floor(q)); vec2 f = q - vec2(o); float open = 0., all = 1e-5; vec4 seen = vec4(0.);
  for (int i = 0; i < 4; ++i) { ivec2 k = ivec2(i & 1, i >> 1), c = clamp(o + k, ivec2(0), half_ - 1); float w = (k.x == 1 ? f.x : 1. - f.x) * (k.y == 1 ? f.y : 1. - f.y) * exp(-abs(texelFetch(nearMap, c, 0).r - z) / (.02 * z + .01)) + 1e-5; open += w * texelFetch(openMap, c, 0).r; seen += w * texelFetch(seenMap, c, 0); all += w; }
  open /= all; seen /= all; float corner = mix(1., open, put.x);
  vec3 color = around.rgb * mix(1., corner, around.a) + direct.rgb * mix(1., corner, .35 * around.a);
  if (rough < .62) {
    float gloss = 1. - smoothstep(.25, .62, rough), nv = saturate(dot(n, v)); vec3 f0 = mix(vec3(.03), base, metal), fresnel = f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - rough) * (1. - rough), r = reflect(-v, n);
    vec3 sky = toneBack(skyAt(r)) * step(0., r.z) * put.z * (1. - metal), mirrored = seen.a > .001 ? seen.rgb / seen.a : vec3(0.);
    color += put.y * mix(fresnel * sky * open * (1. - rough) * (1. - rough), fresnel * mirrored * mix(1., gloss, .8), saturate(seen.a) * mix(gloss, 1., .2));
  }
  if (put.w > .5) color = put.w < 1.5 ? vec3(open) : put.w < 2.5 ? seen.rgb : put.w < 3.5 ? n * .5 + .5 : put.w < 4.5 ? vec3(rough) : around.rgb; else color = air(color, p);
  outColor = vec4(color, 0.);
}`;

export const SETTLE_F = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D nowMap, pastMap, moveMap, depthMap; uniform vec4 keep; in vec2 uv; out vec4 outColor;     // keep: how much of the past stays, 1 when nothing moves
vec3 dim(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); } vec3 back(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), 1e-4); }
vec3 yc(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); } vec3 rgb(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 sharp(sampler2D m, vec2 at, vec2 size) {      // a cubic look at the past, so that it does not blur a little more every time
  vec2 p = at * size, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2, a = (c - 1.) / size, b = (c + w2 / w) / size, d = (c + 2.) / size;
  vec4 s = vec4(texture(m, vec2(b.x, a.y)).rgb, 1.) * w.x * w0.y + vec4(texture(m, vec2(a.x, b.y)).rgb, 1.) * w0.x * w.y + vec4(texture(m, b).rgb, 1.) * w.x * w.y + vec4(texture(m, vec2(d.x, b.y)).rgb, 1.) * w3.x * w.y + vec4(texture(m, vec2(b.x, d.y)).rgb, 1.) * w.x * w3.y; return max(s.rgb / s.a, vec3(0.));
}
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy), most = textureSize(nowMap, 0) - 1; vec4 c = texelFetch(nowMap, g, 0);
  if (keep.y > .5) { outColor = vec4(mix(c.rgb, texelFetch(pastMap, g, 0).rgb, keep.x), c.a); return; }
  if (keep.x <= 0.) { outColor = c; return; }
  vec3 m1 = vec3(0.), m2 = vec3(0.), lo = vec3(1e9), hi = vec3(-1e9); float near = 2.; ivec2 best = g;
  for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) { ivec2 q = clamp(g + ivec2(i, j), ivec2(0), most); vec3 k = yc(dim(texelFetch(nowMap, q, 0).rgb)); m1 += k; m2 += k * k; lo = min(lo, k); hi = max(hi, k); float d = texelFetch(depthMap, q, 0).r; if (d < near) { near = d; best = q; } }
  vec2 move = texelFetch(moveMap, best, 0).xy, was = uv - move, size = vec2(most + 1); if (any(lessThan(was, vec2(0.))) || any(greaterThan(was, vec2(1.)))) { outColor = c; return; }
  m1 /= 9.; vec3 dev = sqrt(max(m2 / 9. - m1 * m1, 0.)), a = max(lo, m1 - 1.3 * dev), b = min(hi, m1 + 1.3 * dev), h = yc(dim(sharp(pastMap, was, size))), mid = (a + b) * .5, half_ = (b - a) * .5 + 1e-4, d = h - mid, u = abs(d / half_); float over = max(u.x, max(u.y, u.z)); if (over > 1.) h = mid + d / over;
  float speed = length(move * size), k = keep.x * (1. - .30 * smoothstep(2., 24., speed)); outColor = vec4(back(rgb(mix(yc(dim(c.rgb)), h, k))), c.a);
}`;

export const LENS_F = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D picture, nearMap, moveMap; uniform vec4 focus; uniform vec4 shape; in vec2 uv; out vec4 outColor;     // focus: metres, size of the disc at infinity as a share of the height, the largest, share of the time the shutter is open. shape: width by height, seed
float disc(float z) { return min(abs(z - focus.x) / max(z, .05) * focus.y, focus.z); }
float h(vec2 p) { return fract(52.9829189 * fract(dot(p + shape.y * 5.588, vec2(.06711056, .00583715)))); }
void main() {
  vec2 size = vec2(textureSize(picture, 0)); float z = texture(nearMap, uv).r, mine = disc(z), px = 1. / size.y, turn = 6.2831853 * h(gl_FragCoord.xy); vec3 c = texture(picture, uv).rgb, sum = c; float all = 1.; vec2 move = texture(moveMap, uv).xy * focus.w; float fast = length(move * size);
  if (focus.z > 0.) {
    int N = int(shape.z); for (int i = 0; i < 30; ++i) { if (i >= N) break; float r = sqrt((float(i) + .5) / float(N)) * focus.z, a = turn + float(i) * 2.3999632; vec2 at = uv + r * vec2(cos(a) / shape.x, sin(a)); float far = texture(nearMap, at).r, its = disc(far); if (far > z + .05) its = min(its, mine); float w = smoothstep(r - 1.5 * px, r + 1.5 * px, its) * (1. + .0); vec3 q = texture(picture, at).rgb; sum += min(q, vec3(5.)) * w; all += w; }
  }
  if (fast > 1.) { const int M = 8; float j = h(gl_FragCoord.xy + 31.); for (int i = 0; i < M; ++i) { vec2 at = uv + move * ((float(i) + j) / float(M) - .5); float w = all / float(M) * min(1., fast * .5 - .5) * step(abs(texture(nearMap, at).r - z), .4 + .1 * z); sum += texture(picture, at).rgb * w * 1.5; all += w * 1.5; } }
  outColor = vec4(sum / all, 1.);
}`;

export const FINISH_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 outColor; uniform sampler2D picture, glow; uniform vec4 grade; uniform vec4 fade; uniform float time; uniform float crisp;   // grade: exposure, bloom, contrast, colour
float h(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 px = 1. / vec2(textureSize(picture, 0)); vec3 c = texture(picture, uv).rgb;
  vec3 near = (texture(picture, uv + vec2(px.x, px.y)).rgb + texture(picture, uv - vec2(px.x, px.y)).rgb + texture(picture, uv + vec2(px.x, -px.y)).rgb + texture(picture, uv + vec2(-px.x, px.y)).rgb) * .25, edge = c * .28; c += crisp * clamp(c - near, -edge, edge);
  c = c * grade.x + texture(glow, uv).rgb * grade.y; vec2 q = uv - .5; c *= 1. - .95 * dot(q, q); c = max(c, vec3(0.));
  float peak = max(c.r, max(c.g, c.b)); vec3 over = max(c - .34, vec3(0.)), low = min(c, vec3(.34)) + .66 * over / (over + .66); float x = max(0., peak - .34); vec3 hue = c * ((.34 + .66 * x / (x + .66)) / max(peak, .34)); c = pow(mix(low, hue, .35 * (1. - smoothstep(1.5, 6., peak))), vec3(1. / 2.2));
  float l = dot(c, vec3(.30, .59, .11)); c = mix(vec3(l), c, grade.w); c = mix(c, c * c * (3. - 2. * c), grade.z);
  c = mix(c * vec3(.96, .99, 1.06), c * vec3(1.03, 1., .95), smoothstep(.05, .55, l));     // cool in the dark, warm in the light
  c += (h(gl_FragCoord.xy + fract(time) * 61.) - .5) * .018 * (1. - .6 * l);
  outColor = vec4(mix(c, fade.rgb, fade.a), 1.);
}`;

export const SCREEN_UNITS = {
  depthMap: 5,
  normalMap: 6,
  nearMap: 7,
  directMap: 9,
  ambientMap: 10,
  materialMap: 11,
  moveMap: 12,
  openMap: 13,
  seenMap: 14,
  litMap: 15,
  nowMap: 9,
  pastMap: 8,
  bonesWas: 13,
};

export const STONE = `
uniform sampler2DArray paints; uniform sampler2DArray bumps;
uniform vec4 bake;      // how bright the stored light is, sun on stone, how far live shadows reach, flicker
// Light from the sun: live close by, remembered further off
float sunHere(vec3 p, vec3 n, float kept) {
  vec4 c = sunMatrix * vec4(p + n * .035, 1.); vec3 u = c.xyz * .5 + .5; vec2 e = min(u.xy, 1. - u.xy);
  if (min(e.x, e.y) <= 0. || u.z >= 1.) return kept;
  vec2 px = 1.3 / vec2(textureSize(sunMap, 0)); float s = 0.;
  for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) s += texture(sunMap, vec3(u.xy + vec2(i, j) * px, u.z - .0007));
  return mix(kept, s / 9., smoothstep(0., .10, min(e.x, e.y)));
}
vec3 bend(vec3 p, vec3 geo, vec2 uv, vec3 m, float k) {
  vec3 dx = dFdx(p), dy = dFdy(p); vec2 ux = dFdx(uv), uy = dFdy(uv); vec3 a = cross(dy, geo), b = cross(geo, dx), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
  float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); vec3 n = normalize(T * s * m.x * k + B * s * m.y * k + geo * max(m.z, .25)); return any(isnan(n)) ? geo : n;
}
`;

export const STONE_V =
  VIEW +
  `
in vec3 aPoint; in vec4 aNormal; in vec2 aUv; in vec4 aColor; in vec4 aFinish; in vec4 aLight;
out vec3 vPoint, vNormal; out vec2 vUv; out vec4 vTint, vFinish, vLight, vNow, vWas; flat out float vLayer;
void main() {
  vec3 p = aPoint; vNormal = aNormal.xyz; vLayer = aNormal.w * 127. + 64.; vUv = aUv * 32.; vTint = aColor; vFinish = aFinish; vLight = aLight;
  if (aFinish.z > .01) { float t = eye.w, k = aFinish.z * (1. + .5 * sin(t * .7 + p.x)); float s = sin(t * 2.3 + p.x * 1.7 + p.z * 1.1 + p.y) * .6 + sin(t * 3.9 + p.x * 3.1 - p.z * 2.3) * .4; p += vNormal * s * .10 * k; vNormal = normalize(vNormal + .25 * k * vec3(cos(t * 2.3 + p.x * 1.7 + p.z * 1.1), 0., 0.)); }
  vPoint = p; vNow = steady * vec4(p, 1.); vWas = before * vec4(p, 1.); gl_Position = camera * vec4(p, 1.);
}`;

export const STONE_F =
  VIEW +
  NOISE +
  LIGHT +
  STONE +
  GIVE +
  `
in vec3 vPoint, vNormal; in vec2 vUv; in vec4 vTint, vFinish, vLight; flat in float vLayer; uniform vec4 drops[6];      // a touch on the water: where, how long ago, how strong
void main() {
  vec3 p = vPoint, geo = normalize(vNormal), toEye = eye.xyz - p, v = normalize(toEye); if (dot(geo, v) < 0. && vFinish.w > .5) geo = -geo;
  vec4 paint = texture(paints, vec3(vUv, vLayer)); if (paint.a < .42) discard;
  float far = length(toEye); vec3 m = texture(bumps, vec3(vUv, vLayer)).xyz * 2. - 1.; vec3 n = bend(p, geo, vUv, m, mix(1.25, .5, smoothstep(6., 40., far)));
  vec3 base = paint.rgb * vTint.rgb * vTint.rgb * 1.2; float rough = vTint.a, metal = vFinish.x;
  bool pond = vLayer > 10.5 && vLayer < 11.5 && rough < .12 && geo.z > .9; float swell = 0.;
  if (pond) { vec2 t = .010 * vec2(sin(p.x * 9. + eye.w * 1.3) + sin(p.y * 13. - eye.w * 1.7 + p.x * 4.), cos(p.y * 8. - eye.w * 1.1) + sin(p.x * 12. + eye.w * 1.5 - p.y * 5.));
    for (int i = 0; i < 6; ++i) { if (drops[i].w <= 0.) continue; vec2 d = p.xy - drops[i].xy; float l = max(length(d), 1e-3), a = drops[i].z, f = l - a * .46, k = 74. / (1. + a * .55), e = exp(-f * f * 190. / (1. + a * 2.2)) * exp(-a * .85) * smoothstep(0., .10, a) * drops[i].w; t += d / l * cos(f * k) * e * .34; swell += sin(f * k) * e; }
    n = normalize(vec3(-t, 1.)); base *= 1. + .5 * swell; }
  // old walls: darker low down where the rain splashes, streaked under ledges, never one flat colour
  float big = grain(p * .55), mid = grain(p * 2.3 + 5.); base *= (.78 + .30 * big + .16 * mid) * mix(1., mix(.62, 1., smoothstep(0., .9, p.z + .5 * mid)), step(abs(geo.z), .5) * step(vLayer, .5));
  vec3 kept = vLight.rgb * vLight.rgb * bake.x * (1. + bake.w * (grain(vec3(eye.w * 4., p.xy * .1)) - .5));
  float nl = saturate(dot(n, sun.xyz)), ng = saturate(dot(geo, sun.xyz)), seen = sunHere(p, geo, vLight.a);
  // the kept light came from one side: let the bumps turn towards and away from it
  float turn = .72 + .28 * saturate(dot(n, geo)) + .30 * (n.z - geo.z) + .22 * dot(n - geo, v);
  vec3 h = normalize(sun.xyz + v); float a2 = max(.03, rough * rough); a2 *= a2; float nh = saturate(dot(n, h)), k = nh * nh * (a2 - 1.) + 1.; vec3 f0 = mix(vec3(.035), base, metal);
  vec3 ambient = base * (1. - metal * .7) * kept * max(turn, .25), light = seen * bake.y * sunColor.rgb * (base * nl * (1. - .6 * metal) + f0 * min(a2 / (k * k), 12.) * .20 * nl);
  float rim = pow(1. - saturate(dot(n, v)), 4.); light += f0 * (metal * 1.4 + (1. - rough) * .8 * rim) * mix(kept, toneBack(skyAt(reflect(-v, n))), .5) * (.4 + .6 * metal);
  if (pond) light += (.03 + .97 * pow(1. - saturate(dot(n, v)), 5.)) * .75 * toneBack(skyAt(reflect(-v, n)));
  if (extra.z > .5) { lampsUsed = int(extra.z + .5); vec3 l_ = normalize(mix(n, geo, .62 * (1. - metal))); light += lamps(p, l_, v, base, max(rough, .2), metal, vec3(.05), 1., vec3(0.));      /* a flame is wide: it reaches round the edges of the stones */ }
  light += vFinish.y * vFinish.y * 14. * vTint.rgb * vTint.rgb * (.85 + .3 * grain(vec3(eye.w * 3. + p.x * 9., p.yz * 7.)));
  give(light, ambient, .75, n, mix(1., max(rough, .3), step(.5, metal)), base, metal);
}`;

export const FLOOR_V =
  VIEW +
  `
in vec3 aPoint; in vec4 aNormal; in vec4 aColor; out vec3 vPoint, vNormal; out vec4 vMix, vNow, vWas;
void main() { vNow = steady * vec4(aPoint, 1.); vWas = before * vec4(aPoint, 1.); vPoint = aPoint; vNormal = aNormal.xyz; vMix = aColor; gl_Position = camera * vec4(aPoint, 1.); }`;

export const FLOOR_F =
  VIEW +
  NOISE +
  LIGHT +
  STONE +
  GIVE +
  `
in vec3 vPoint, vNormal; in vec4 vMix; uniform sampler2D floorLight; uniform vec4 floorBox; uniform vec4 layers;   // cobble, earth, grass, damp
void main() {
  vec3 p = vPoint, geo = normalize(vNormal), toEye = eye.xyz - p, v = normalize(toEye); float far = length(toEye), n1 = grain(vec3(p.xy * .55, 1.)), n2 = grain(vec3(p.xy * 2.7, 4.)), n3 = grain(vec3(p.xy * .11, 9.));
  vec2 ug = p.xy * .42, ue = p.xy * .36, uc = p.xy * .40; float e = smoothstep(.30, .62, vMix.y + (n1 * .5 + n2 * .35 - .42) * .5), c = smoothstep(.32, .66, vMix.x + (n2 - .5) * .35);
  vec3 g = texture(paints, vec3(ug, layers.z)).rgb; g = mix(g, texture(paints, vec3(ug * .31, layers.z)).rgb, .4) * mix(vec3(.85, .95, .8), vec3(1.25, 1.1, .75), n3);
  vec3 d = texture(paints, vec3(ue, layers.y)).rgb * mix(.78, 1.14, n1), s = texture(paints, vec3(uc, layers.x)).rgb * mix(.82, 1.12, n3), base = mix(mix(g, d, e), s, c);
  vec3 m = mix(mix(texture(bumps, vec3(ug, layers.z)).xyz, texture(bumps, vec3(ue, layers.y)).xyz, e), texture(bumps, vec3(uc, layers.x)).xyz, c) * 2. - 1.; vec3 n = normalize(vec3(m.xy * mix(1.3, .5, smoothstep(5., 40., far)), max(m.z, .3)) + vec3(geo.xy, 0.));
  // trodden dirt lies in the joints where most feet pass
  base = mix(base, d * .85, c * smoothstep(.52, .8, n1 * .7 + n2 * .3) * .55);
  vec2 q = (p.xy - floorBox.xy) / (floorBox.zw - floorBox.xy); vec4 L = texture(floorLight, clamp(q, .001, .999)); vec2 o = min(q, 1. - q); float inside = smoothstep(0., .03, min(o.x, o.y)); vec3 kept = mix(vec3(sunColor.w), L.rgb * L.rgb * bake.x, inside);
  float nl = saturate(dot(n, sun.xyz)), seen = sunHere(p, geo, mix(bake.w, L.a, inside)), people = ground(p.xy);
  // damp lies on the stones, water stands in the hollows: there the ground is flat, dark and smooth
  float hollow = n1 * .52 + n2 * .30 + grain(vec3(p.xy * .23, 2.)) * .18, joint = saturate(1. - 2.2 * (n.z - .55)), pool = smoothstep(1.02 - .62 * layers.w, 1.09 - .62 * layers.w, hollow + .10 * joint + .16 * (.5 - .5 * c)) * smoothstep(.35, .8, max(c, e)), damp = layers.w * smoothstep(.30, .62, hollow + .25 * joint) * mix(.55, 1., c);
  if (pool > .01) { float t = eye.w; vec3 calm = normalize(geo + .012 * vec3(grain(vec3(p.xy * 7., t * .6)) - .5, grain(vec3(p.xy * 7. + 9., t * .6)) - .5, 0.)); n = normalize(mix(n, calm, pool)); }
  base *= (1. - .42 * damp) * mix(vec3(1.), vec3(.50, .47, .44), pool); float rough = mix(mix(.92, .46, damp), .07, pool);
  vec3 h = normalize(sun.xyz + v); float a2 = max(rough, .16); a2 *= a2; a2 *= a2; float nh = saturate(dot(n, h)), k = nh * nh * (a2 - 1.) + 1., wet = max(damp * .8, pool);
  vec3 ambient = base * kept * people * max(.70 + .30 * n.z + .20 * dot(n - geo, v), .3), light = seen * bake.y * sunColor.rgb * (base * nl + .04 * min(a2 / (k * k), 14.) * nl * .3) * mix(people, 1., .5);
  if (extra.z > .5) { lampsUsed = int(extra.z + .5); light += lamps(p, n, v, base, max(rough, .5), 0., vec3(.05), people, vec3(0.)); }
  if (wet > .02) light += wet * glints(p, n, v, max(rough, .10)) * people;
  give(light, ambient, .6, n, mix(1., rough, step(.03, wet)), base, 0.);
}`;

export const PLANT_V =
  VIEW +
  `
in vec3 aPoint; in vec4 aNormal; in vec2 aUv; in vec4 aSpot; in vec4 aTurn; in vec4 aShade;   // spot: place, size. turn: cos, sin, height factor, sway. shade: tint, sun
uniform vec4 plant; out vec3 vPoint, vNormal; out vec2 vUv; out vec4 vShade, vNow, vWas; out float vUp;   // plant: layer, height, stiffness, see-through
void main() {
  vec3 q = aPoint * aSpot.w; q.z *= aTurn.z; q = vec3(aTurn.x * q.x - aTurn.y * q.y, aTurn.y * q.x + aTurn.x * q.y, q.z); vec3 n = aNormal.xyz; n = vec3(aTurn.x * n.x - aTurn.y * n.y, aTurn.y * n.x + aTurn.x * n.y, n.z);
  float h = saturate(aPoint.z / plant.y), t = eye.w, s = sin(t * 1.7 + aSpot.x * .8 + aSpot.y * .6) + .5 * sin(t * 3.6 + aSpot.x * 2.1 + q.z * 2.); q.xy += (wind.xy * .16 + vec2(s, s * .6) * .035) * h * h * plant.z * (1. + wind.w) * aTurn.w;
  vPoint = aSpot.xyz + q; vNormal = n; vUv = aUv; vShade = aShade; vUp = h; vNow = steady * vec4(vPoint, 1.); vWas = before * vec4(vPoint, 1.); gl_Position = camera * vec4(vPoint, 1.);
}`;

export const PLANT_F =
  VIEW +
  NOISE +
  LIGHT +
  STONE +
  GIVE +
  `
in vec3 vPoint, vNormal; in vec2 vUv; in vec4 vShade; in float vUp; uniform vec4 plant; uniform vec4 hue;
void main() {
  vec4 paint = plant.x >= 0. ? texture(paints, vec3(vUv, plant.x)) : vec4(1.); vec2 du = dFdx(vUv) * 1024., dv = dFdy(vUv) * 1024.; float small = clamp(.5 * log2(max(dot(du, du), dot(dv, dv))), 0., 6.); if (paint.a * (1. + small * .24) < .40) discard;   // far leaves shrink to grey in the smaller pictures: keep as many as there were
 
  if (plant.x == -14.) { float u = fract(vUv.x) * 2. - 1.; if (vUp > 1.02 - .80 * u * u * u * u - .34 * grain(vec3(floor(fract(vUv.x) * 26.) * 3.7, vShade.r * 40., 1.))) discard; }    // a tuft has a round head, not a square one
  vec3 p = vPoint, v = normalize(eye.xyz - p), n = normalize(vNormal); if (dot(n, v) < 0.) n = -n; if (plant.w < .01 && plant.x >= 0.) n = bend(p, n, vUv, texture(bumps, vec3(vUv, plant.x)).xyz * 2. - 1., 1.5);   /* bark has depth */ vec3 base = paint.rgb * hue.rgb * vShade.rgb * vShade.rgb * 2.;
  if (plant.x == 14.) n = normalize(n * .30 + vec3(0., 0., .8));      // grass takes the light as a meadow does, not blade by blade
  float nl = dot(n, sun.xyz), seen = sunHere(p, vec3(0., 0., 1.), vShade.a), through = (plant.x == 14. ? .34 * smoothstep(.0, .8, vUp) : saturate(-nl)) * plant.w, facing = mix(saturate(nl), .55, .5 * plant.w); vec3 sky = mix(toneBack(horizon.rgb), toneBack(zenith.rgb) * 1.4, .5 + .5 * n.z);
  vec3 ambient = base * (sunColor.w + sky * hue.w) * mix(.42, 1., vUp), light = seen * bake.y * sunColor.rgb * (base * facing + base * vec3(1.15, 1.05, .45) * through * (.55 + .8 * pow(saturate(dot(-v, sun.xyz)), 4.)));
  if (extra.z > .5) { lampsUsed = int(extra.z + .5); light += lamps(p, n, v, base, .8, 0., vec3(.3), 1., base * .6); }
  if (plant.x == -2.) { float f = .03 + .55 * pow(1. - saturate(dot(n, v)), 4.); vec3 r = toneBack(skyAt(reflect(-v, n))); light += f * hue.w * mix(vec3(dot(r, vec3(.3, .5, .2))), r, .35) + min(glints(p, n, v, .26), vec3(1.2)) * 1.4; }     // wet mud
  give(light, ambient, .5, n, 1., base, 0.);
}`;

export const PLANT_SHADOW_V =
  VIEW +
  `
in vec3 aPoint; in vec2 aUv; in vec4 aSpot; in vec4 aTurn; uniform vec4 plant; out vec2 vUv;
void main() { vec3 q = aPoint * aSpot.w; q.z *= aTurn.z; q = vec3(aTurn.x * q.x - aTurn.y * q.y, aTurn.y * q.x + aTurn.x * q.y, q.z); vUv = aUv; gl_Position = sunMatrix * vec4(aSpot.xyz + q, 1.); }`;

export const PLANT_SHADOW_F = `#version 300 es
precision highp float; precision highp sampler2DArray; uniform sampler2DArray paints; uniform vec4 plant; in vec2 vUv; void main() { if (plant.x >= 0. && texture(paints, vec3(vUv, plant.x)).a < .30) discard; }`;

export const STONE_SHADOW_V = VIEW + "in vec3 aPoint; void main() { gl_Position = sunMatrix * vec4(aPoint, 1.); }";

export const PLACE_UNITS = {
  paints: 10,
  bumps: 11,
  floorLight: 12,
};
