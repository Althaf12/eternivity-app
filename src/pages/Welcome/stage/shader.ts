/**
 * Draws one logo as separate moulded pieces, optionally behind reeded glass. The pieces are cut from the real logo
 * artwork (public/scene/pieces.webp), so at rest the picture is the logo itself; the shapes below only say where each
 * piece ends, which lets them move, react and turn into one another.
 * Every logo is described with five pieces in a box one unit wide (y points down), so any logo can turn into
 * any other: piece 0 is always the gold one. A logo with fewer pieces lays the spare ones exactly on top of
 * each other.
 */
export const vertex = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`

export const fragment = `
precision highp float;
uniform vec2 res;        // canvas size, device pixels
uniform float px;        // device pixels per css pixel
uniform vec2 at;         // middle of the logo, css pixels from the top left
uniform float size;      // width of the logo's box, css pixels
uniform float turn;      // rotation, radians
uniform vec2 tilt;       // lean towards the pointer
uniform vec2 lamp;       // where the light has moved to
uniform float reed;      // 0 clear, 1 behind reeded glass
uniform float flute;     // width of one flute, css pixels
uniform vec4 veil;       // fades the picture out behind words: along x (xy) or y (zw)
uniform float show;      // overall strength
uniform int from, to;
uniform float t;         // 0 = from, 1 = to
uniform vec4 kick[5];    // each piece's own move: x, y, turn, scale
uniform float seat;      // how far the padlock's shackle is pushed in
uniform sampler2D pieces;

const vec3 BG = vec3(.0314, .0471, .102);

float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h*h*k*.25; }
float smin(float a, float b, float k){ return -smax(-a, -b, k); }
/* box with its own radius per corner: top left, top right, bottom right, bottom left */
float box(vec2 p, vec2 b, vec4 r){
  float c = p.x > 0. ? (p.y > 0. ? r.z : r.y) : (p.y > 0. ? r.w : r.x);
  vec2 q = abs(p) - b + c;
  return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - c;
}
float bar(vec2 p){ return smax(box(p - vec2(.2, 0.), vec2(.3416, .4687), vec4(.27)), p.x - .1416, .07); }
float dee(vec2 p, float w){ return box(p, vec2(w, .141), vec4(.06, .14, .14, .06)); }
float flap(vec2 p){ return smax(box(p - vec2(0., .2), vec2(.4687, .3113), vec4(.2)), p.y - .1113, .08); }
float wallet(vec2 p){
  float d = box(p, vec2(.4775, .298), vec4(.045, .045, .2, .2));
  float hole = box(p - vec2(.36, -.037), vec2(.302, .195), vec4(.194, .02, .02, .194));
  return smax(d, -hole, .05);
}
float shackle(vec2 p){
  p.y -= .107;
  float d = abs(length(vec2(p.x, min(p.y, 0.))) - .21) - .085;
  return smax(d, p.y - .0815, .07);
}
float lockBody(vec2 p){ return box(p, vec2(.4336, .2666), vec4(.075, .075, .25, .25)); }
float stump(vec2 p){ return box(p, vec2(.1, .288), vec4(.07, .07, .098, .098)); }
float bell(vec2 p){
  float dome = box(p - vec2(0., .1), vec2(.343, .4555), vec4(.342, .342, .04, .04));
  dome = smax(dome, p.y - .3, .05);
  float foot = box(p - vec2(0., .288), vec2(.4258, .067), vec4(.06, .06, .064, .064));
  return smin(dome, foot, .16);
}
float clapper(vec2 p){
  return smax(box(p, vec2(.1875, .1015), vec4(.06, .06, .09, .09)), length(p + vec2(0., .11)) - .2115, .03);
}

/* Logos: 0 Eternivity, 1 wallet, 2 padlock, 3 stumps, 4 bell */
float piece(int logo, int i, vec2 p){
  if (logo == 0) return i == 0 ? bar(p) : dee(p, i == 2 || i == 4 ? .198 : .258);
  if (logo == 1) return i == 0 ? box(p, vec2(.1806, .1396), vec4(.138, .06, .06, .138)) : i == 1 ? flap(p) : wallet(p);
  if (logo == 2) return i == 0 ? shackle(p) : lockBody(p);
  if (logo == 3) return i == 0 ? box(p, vec2(.2793, .1015), vec4(.1, .06, .06, .1)) : i == 1 ? length(p) - .1685 : stump(p);
  return i == 0 ? clapper(p) : bell(p);
}
vec2 middle(int logo, int i){
  if (logo == 0) return i == 0 ? vec2(-.288, 0.) : i == 1 ? vec2(.17, -.337) : i == 3 ? vec2(.17, .337) : vec2(.11, 0.);
  if (logo == 1) return i == 0 ? vec2(.298, .1) : i == 1 ? vec2(0., -.326) : vec2(0., .14);
  if (logo == 2) return i == 0 ? vec2(0., -.29) : vec2(0., .212);
  if (logo == 3) return i == 0 ? vec2(-.197, -.258) : i == 1 ? vec2(.309, -.308) : vec2(i == 2 ? -.373 : i == 3 ? -.107 : .16, .1885);
  return i == 0 ? vec2(0., .377) : vec2(0., -.123);
}
vec3 paint(int logo, int i){
  if (i == 0) return vec3(.86, .58, .19);
  if (logo == 0) return i == 1 ? vec3(.10, .32, .93) : i == 3 ? vec3(.47, .76, .14) : vec3(.05, .67, .59);
  if (logo == 1) return vec3(.47, .76, .14);
  if (logo == 2) return vec3(.08, .30, .92);
  if (logo == 3) return vec3(.93, .17, .12);
  return vec3(.05, .67, .59);
}
/* A logo with fewer than five pieces tucks the spare ones away behind its body */
float shown(int logo, int i){
  if (i == 0 || i == 2 || logo == 3) return 1.;
  if (logo == 0) return i == 4 ? 0. : 1.;
  return logo == 1 && i == 1 ? 1. : 0.;
}
/* The logos themselves, three to a row; rgb comes multiplied by alpha */
vec4 art(int logo, vec2 p){
  float n = float(logo);
  float row = n > 2.5 ? 1. : 0.;
  vec2 cell = clamp(p + .5, .002, .998);
  return texture2D(pieces, (cell + vec2(n - row * 3., row)) / vec2(3., 2.));
}

float softbox(vec2 p, vec2 b, float s){ vec2 d = abs(p) - b; return smoothstep(s, -s, max(d.x, d.y)); }

mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }

void main(){
  vec2 c = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / px;   // css pixels
  vec2 page = c;
  float f = fract(c.x / flute) - .5;
  float lens = c.x - f * flute + sin(f * 3.14159) * flute * 1.9;
  c.x = mix(c.x, lens, reed);

  vec3 col = BG;
  vec2 q = (c - at) / size;
  float far = length(q);

  /* Coloured light the pieces throw on the wall behind */
  vec3 wash = mix(paint(from, 2), paint(to, 2), t);
  vec3 gold = vec3(.86, .58, .19);
  float g1 = exp(-3.2 * dot(q - vec2(.12, .05), q - vec2(.12, .05)));
  float g2 = exp(-6. * dot(q + vec2(.3, .05), q + vec2(.3, .05)));
  col += (wash * g1 * .17 + gold * g2 * .07);

  if (far < 1.3) {
    q = rot(-turn) * q;
    q /= 1. + dot(q, tilt);                                      // leans in perspective
    float soft = mix(.9, 2.4, reed) / size;

    for (int n = 0; n < 5; n++) {
      int i = n == 0 ? 1 : n == 1 ? 3 : n == 2 ? 4 : n == 3 ? 0 : 2;
      vec4 k = i == 0 ? kick[0] : i == 1 ? kick[1] : i == 2 ? kick[2] : i == 3 ? kick[3] : kick[4];
      float fi = float(i);
      float m = smoothstep(0., 1., clamp(t * 1.3 - fi * .075, 0., 1.));
      float mid = sin(m * 3.14159);
      float sa = shown(from, i), sb = shown(to, i);
      if (sa + sb < .5) continue;

      /* Swings out and round, then settles as part of the next logo */
      float spoke = fi * 1.2566 + 2.4;
      vec2 o = rot(mid * .5) * mix(middle(from, i), middle(to, i), m) * (1. + mid * .2) + vec2(cos(spoke), sin(spoke)) * mid * .14;
      if (i == 0) o.y += seat * ((from == 2 ? 1. - m : 0.) + (to == 2 ? m : 0.));
      float scale = mix(sa, sb, smoothstep(.2, .8, m)) * (1. - .24 * mid) * (1. + k.w);
      if (scale < .03) continue;
      vec2 p = rot(-(k.z + mid * (fi - 2.) * .5)) * (q - o - k.xy) / scale;
      if (dot(p, p) > .5) continue;

      /* A tucked-away piece keeps the shape it has in the other logo */
      float w = sa < .5 ? 1. : sb < .5 ? 0. : smoothstep(.2, .8, m);
      float d = w <= 0. ? piece(from, i, p) : w >= 1. ? piece(to, i, p) : mix(piece(from, i, p), piece(to, i, p), w);
      vec2 ps = p - vec2(.008, .035);
      float sh = w <= 0. ? piece(from, i, ps) : w >= 1. ? piece(to, i, ps) : mix(piece(from, i, ps), piece(to, i, ps), w);
      col *= 1. - .26 * smoothstep(.05, -.05, sh);                // soft shade on what lies behind
      if (d > .03) continue;

      vec4 ta = w < 1. ? art(from, p + middle(from, i)) * (1. - w) : vec4(0.);
      vec4 tb = w > 0. ? art(to, p + middle(to, i)) * w : vec4(0.);
      vec4 skin = ta + tb;
      vec3 base = mix(paint(from, i), paint(to, i), w);
      float cut = smoothstep(soft / scale, -soft / scale, d);
      float whole = smoothstep(.0, .12, mid);
      vec3 body = mix(base * (1.05 - p.y), skin.rgb / max(skin.a, .001), smoothstep(.1, .6, skin.a));
      float a = mix(skin.a, cut, whole);

      /* The picture already holds the light at rest; only what moves is added */
      vec2 e = vec2(.004, 0.);
      float dx = w < .5 ? piece(from, i, p + e.xy) - piece(from, i, p - e.xy) : piece(to, i, p + e.xy) - piece(to, i, p - e.xy);
      float dy = w < .5 ? piece(from, i, p + e.yx) - piece(from, i, p - e.yx) : piece(to, i, p + e.yx) - piece(to, i, p - e.yx);
      vec2 g = vec2(dx, dy) / .008;
      vec2 nx = g * pow(1. - clamp(-d / .07, 0., 1.), 1.4) * .85 + p * .35;
      vec2 r = 2. * sqrt(max(0., 1. - min(1., dot(nx, nx)))) * nx - lamp * 1.5;
      float moved = smoothstep(.02, .3, length(lamp));
      body *= 1. - dot(nx, lamp) * .55;
      body += vec3(1., .98, .94) * moved * .26 * softbox(r - vec2(.0, -.22), vec2(.34, .1), .12);

      col = mix(col, body, a);
    }
  }

  /* The glass itself: a bright leading edge and a dark trailing one on each flute */
  if (reed > .001) {
    float lum = dot(col, vec3(.33));
    float hi = exp(-pow((f + .5) / .045, 2.)), lo = exp(-pow((f - .5) / .1, 2.));
    vec3 g = col * (1. - .42 * lo) * (1. + .1 * cos(f * 6.28318)) + hi * (.02 + .3 * lum);
    col = mix(col, g, reed);
  }
  vec2 s01 = page / (res / px);
  float v = mix(1., smoothstep(veil.x, veil.y, s01.x), step(.0001, veil.y)) * mix(1., smoothstep(veil.z, veil.w, s01.y), step(.0001, veil.w));
  col = mix(BG, col, v * show);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;   // no banding
  gl_FragColor = vec4(col, 1.);
}`
