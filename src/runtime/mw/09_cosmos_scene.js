  // ── 9. Dual Cosmos WebGL/2D Scene & Code Rain (cosmo-dual MIT) ───
  (function initCosmosScene() {
    if (typeof requestAnimationFrame !== 'function') return;
    const SCENE_ID = 'ag-cosmos-scene';
    const SPACE_GLSL = `
precision highp float;
uniform vec2 u_size;
uniform vec2 u_pointer;
uniform float u_sidebar;
uniform float u_time;
uniform float u_page;
uniform float u_dawn;
uniform vec2 u_splash;
uniform sampler2D u_relief;
uniform sampler2D u_sky;
uniform sampler2D u_code;
uniform vec2 u_texel;

float hash(vec2 p) {
  vec3 v = fract(vec3(p.xyx) * .1031);
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float square(float x) { return x*x; }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float cloud(vec2 p) {
  return .54*noise(p) + .29*noise(p*2.17+5.3) + .12*noise(p*4.5-7.2) + .05*noise(p*9.5);
}

#ifdef RELIEF
vec2 craters(vec2 p, float period, float density) {
  vec2 cell = floor(p);
  vec2 relief = vec2(0);
  for (int j = -1; j <= 1; ++j) {
    for (int i = -1; i <= 1; ++i) {
      vec2 neighbor = cell + vec2(float(i),float(j));
      vec2 key = vec2(mod(neighbor.x, period),neighbor.y);
      if (hash(key+7.19) > density) continue;
      float size = hash(key+2.19);
      float radius = mix(.13,.48,size*size);
      vec2 offset = vec2(hash(key+12.7),hash(key+23.47))*.68+.16;
      vec2 delta = (p-neighbor-offset)/radius;
      float d = length(delta*vec2(mix(.91,1.13,hash(key+9.2)),1));
      if (d > 1.73) continue;
      float age = hash(key+18.23);
      float bearing = length(delta) > 1e-5 ? atan(delta.y, delta.x) : 0.0;
      float seed = size*6.2831853;
      float shape = sin(bearing*3.0+seed)*.019 + sin(bearing*7.0-seed*2.0)*.010;
      d *= 1.0+shape;
      float width = mix(8.4,14.7,age);
      float pit = -(1.0-smoothstep(.30,.99,d))*mix(.36,.59,age);
      float slumped = .78+.22*sin(bearing*4.0+seed);
      float wall = exp(-square((d-.73)*8.0))*.052;
      float rim = exp(-square((d-1.0)*width))*mix(.15,.30,age)*slumped;
      float apron = exp(-square((d-1.19)*4.8))*.059;
      float rays = smoothstep(1.0,1.1,d)*(1.0-smoothstep(1.13,1.65,d));
      float broken = .5+.5*sin(bearing*9.0+seed);
      relief.x += (pit+wall+rim+apron)*radius;
      relief.y += (rim*.91+rays*broken*.085+pit*.16)*radius;
    }
  }
  return relief;
}
void main() {
  vec2 uv = gl_FragCoord.xy/u_size;
  vec2 p = uv*vec2(2,1);
  float fields = cloud(p*38.0);
  float crust = cloud(p*112.0);
  vec2 distortion = vec2(noise(p*89.0+4.3),noise(p*97.0-7.1))-.5;
  float grain = noise(p*340.0);
  vec2 basins = craters(p*7.0+distortion*.024,14.0,.48);
  vec2 impact = craters(p*19.0+distortion*.045,38.0,.86);
  vec2 pits = craters(p*54.0+distortion*.059+vec2(0,33),108.0,.76);
  vec2 terrain = basins*1.0 + impact*1.12 + pits*.43;
  float height = .47+fields*.16+crust*.077+terrain.x+grain*.013;
  float rock = .19+fields*.32+cloud(p*8.0)*.20+crust*.18+terrain.x*.30+grain*.048;
  float scaled = clamp(height,0.0,1.0)*255.0;
  gl_FragColor = vec4(floor(scaled)/255.0,fract(scaled),rock,clamp(.32+terrain.y*3.2,0.0,1.0));
}
#else
const float PI = 3.14159265359;
const float TAU = 6.28318530718;
vec2 rotate(vec2 p, float a) { float s = sin(a), c = cos(a); return mat2(c,s,-s,c)*p; }
#ifdef SKY
uniform float u_galaxy_light;
vec3 spiral(vec2 p, vec3 tint) {
  float tilt = mix(mix(.51,.63,u_page),.27,u_splash.x);
  vec2 q = rotate(p,tilt)/mix(vec2(.153,.062),vec2(.282,.047),u_splash.x);
  float r = length(q);
  if (r > 2.95) return vec3(0);
  float theta = (r > 1e-5 ? atan(q.y,q.x) : 0.0) + u_time*.010;
  float n = cloud(q*7.7);
  float ridge = theta-2.58*log(r+.085);
  float arm = .5+.5*cos(2.0*ridge+n*.63);
  float offArm = .5+.5*cos(2.0*ridge+1.45+n*.47);
  float filaments = .43 + .57*noise(vec2(r*64.0,theta*15.0));
  float body = (pow(max(0.0,arm),5.0)+pow(max(0.0,offArm),13.0)*.22)*exp(-r*2.02)*(.18+n*.94)*filaments;
  float dust = exp(-r*1.95)*n*n*.082;
  float bulge = exp(-r*r*44.0)*.73+exp(-r*r*9.7)*.20;
  float gutter = 1.0-smoothstep(2.3,2.92,r);
  vec3 core = mix(vec3(.89,.81,.80),vec3(.97,.83,.78),u_splash.x);
  vec3 glow = tint*(body*1.18 + dust) + core*bulge;
  return glow*gutter*u_galaxy_light;
}
vec3 dawnSpiral(vec3 sky, vec2 p) {
  float tilt = mix(mix(.51,.63,u_page),.27,u_splash.x);
  vec2 q = rotate(p,tilt)/mix(vec2(.153,.062),vec2(.282,.047),u_splash.x);
  float r = length(q);
  if (r > 2.95) return sky;
  float theta = (r > 1e-5 ? atan(q.y,q.x) : 0.0) + u_time*.010;
  float n = cloud(q*7.7);
  float ridge = theta-2.58*log(r+.085);
  float arm = .5+.5*cos(2.0*ridge+n*.63);
  float offArm = .5+.5*cos(2.0*ridge+1.45+n*.47);
  float filaments = .40 + .60*noise(vec2(r*64.0,theta*15.0));
  float body = (pow(max(0.0,arm),3.4)+pow(max(0.0,offArm),9.5)*.28)*exp(-r*1.78)*(.24+n*.92)*filaments;
  float dust = exp(-r*1.68)*n*n*.14;
  float haloRing = exp(-square((r-.42)*3.1))*.30;
  float bulge = exp(-r*r*40.0)*.86+exp(-r*r*10.5)*.28;
  float gutter = 1.0-smoothstep(2.3,2.92,r);
  vec3 armColor = mix(vec3(.36,.33,.76),vec3(.42,.60,.92),clamp(r*.52,0.0,1.0));
  float armMask = clamp((body*1.28 + dust*1.55 + haloRing)*gutter*u_galaxy_light,0.0,0.82);
  sky = mix(sky,armColor,armMask*.72);
  sky = mix(sky,vec3(.95,.94,1.0),clamp(exp(-r*r*6.2)*gutter*.44,0.0,0.48));
  vec3 core = mix(vec3(1.0,.992,.976),vec3(1.0,.972,.936),u_splash.x);
  sky = mix(sky,core,clamp(bulge*gutter*u_galaxy_light*1.18,0.0,0.96));
  return sky;
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, u_size.y-gl_FragCoord.y)/u_size;
  vec2 aspect = vec2(u_size.x/u_size.y,1);
  vec2 parallax = u_pointer/vec2(210,170);
  vec2 galaxy = mix(vec2(u_sidebar+mix(.117,.083,u_page),mix(.138,.115,u_page)),
    vec2(.29,.42)+u_splash.y*vec2(.05,.24),u_splash.x);
  vec2 g = (uv-galaxy)*aspect + parallax*.33;
  float arc = uv.x - (u_sidebar+.055+.078*cos(uv.y*4.8));
  float arc2 = uv.x - (.83+.15*sin(uv.y*2.3+.18));
  float left = exp(-arc*arc*131.0)*(.40+.60*sin(uv.y*4.3+.68)*sin(uv.y*4.3+.68));
  float right = exp(-arc2*arc2*70.0)*smoothstep(.12,.91,uv.y);
  float fog = cloud((uv+parallax*.35)*vec2(10.5,6.2)+4.7);
  float threads = pow(max(0.0,fog-.27)*1.36,2.75);
  float mottling = .87+.13*sin(u_time*.095+uv.y*7.5+uv.x*3.0);
  float field = (left*.66+right*.34)*threads*mottling;
  if (u_dawn > .5) {
    vec3 lavender = vec3(.806,.776,.968);
    vec3 auroraBlue = vec3(.756,.856,.982);
    vec3 blush = vec3(.946,.852,.936);
    vec3 mistWhite = vec3(.964,.964,.994);
    vec3 sky = mix(lavender,auroraBlue,smoothstep(.02,.96,uv.x*.82+uv.y*.18));
    float centerMist = exp(-square((uv.x-.51)*2.42)-square((uv.y-.44)*2.50));
    sky = mix(sky,mistWhite,centerMist*.48);
    float stardust = exp(-square((uv.x-.20)*2.25)-square((uv.y-.66)*2.40))*.78
      + exp(-square((uv.x-.70)*2.45)-square((uv.y-.24)*2.65))*.62;
    sky = mix(sky,blush,clamp(stardust,0.0,0.84));
    vec3 nebulaRibbon = mix(vec3(.715,.686,.954),vec3(.686,.826,.986),smoothstep(.16,.84,uv.x));
    sky = mix(sky,nebulaRibbon,clamp(field*mix(.66,.78,u_page),0.0,0.62));
    sky = mix(sky,vec3(.992,.990,1.0),smoothstep(.48,.88,fog)*mottling*.20);
    if (u_page > .001) {
      vec2 stream = (uv+parallax*.23)*vec2(15.4,8.2);
      float twist = noise(stream*.64);
      float wisps = cloud(stream*1.46+vec2(twist*3.4,fog*2.6));
      float drift = smoothstep(.33,.79,wisps)*(.24+.76*threads);
      float nearLeft = exp(-square((arc+.012)*12.3)) * smoothstep(.08,.27,uv.y);
      float nearRight = exp(-square((arc2+.09)*11.0)) * smoothstep(.16,.79,uv.y);
      vec3 chatMist = mix(vec3(.742,.714,.956),vec3(.698,.842,.984),smoothstep(.35,.80,uv.x));
      sky = mix(sky,chatMist,clamp(u_page*mottling*drift*(nearLeft*.50+nearRight*.46),0.0,0.52));
    }
    sky = dawnSpiral(sky,g);
    gl_FragColor = vec4(sky,1);
    return;
  }
  vec3 dusk = mix(vec3(.061,.062,.080),vec3(.041,.062,.09),u_page);
  vec3 tint = mix(vec3(.62,.59,.76),vec3(.59,.78,.91),u_page);
  vec3 silver = mix(vec3(.68,.65,.80),vec3(.57,.80,.93),u_page);
  float centerFade = 1.0 - .34*exp(-square((uv.x-.58)*5.6)-square((uv.y-.44)*2.7));
  vec3 sky = dusk*(.84+.25*noise(uv*3.1+4.2))*centerFade;
  sky += mix(silver,tint,.47)*field*mix(.43,.66,u_page);
  if (u_page > .001) {
    vec2 stream = (uv+parallax*.23)*vec2(15.4,8.2);
    float twist = noise(stream*.64);
    float wisps = cloud(stream*1.46+vec2(twist*3.4,fog*2.6));
    float drift = smoothstep(.33,.79,wisps)*(.24+.76*threads);
    float nearLeft = exp(-square((arc+.012)*12.3)) * smoothstep(.08,.27,uv.y);
    float nearRight = exp(-square((arc2+.09)*11.0)) * smoothstep(.16,.79,uv.y);
    sky += u_page*mottling*drift*(vec3(.34,.31,.60)*nearLeft*.47+vec3(.26,.51,.65)*nearRight*.42);
  }
  sky += spiral(g,mix(vec3(.51,.47,.69),vec3(.46,.47,.78),u_page));
  gl_FragColor = vec4(sky,1);
}
#else
vec2 earthUV(vec3 n, float turn) {
  float lon = length(n.xz) > 1e-5 ? atan(n.x,n.z) : 0.0;
  return vec2(lon/TAU+.5+turn, asin(clamp(n.y,-.99999,.99999))/PI+.5);
}
vec3 keyLight(float phase) {
  float shift = TAU*u_time/94.0+phase;
  return normalize(vec3(-.53+.37*cos(shift),.70+.14*sin(shift),-.13+.45*cos(shift-.81)));
}
float heightAt(vec2 uv) { return dot(texture2D(u_relief,uv).rg,vec2(1.0,1.0/255.0)); }
vec3 sphere(vec3 sky, vec2 q, float radius, float turn, float phase, float banded, float horizon, vec3 tint) {
  vec2 d = vec2(q.x,-q.y)/radius;
  float r = length(d);
  if (r > 1.062) return sky;
  vec3 light = keyLight(phase);
  if (phase > 2.0) light = normalize(vec3(-light.x*.88,light.y*.54,light.z));
  vec3 rimNormal = vec3(d/max(r,.001),0);
  float rimLight = pow(max(0.0,dot(rimNormal,light)*.72+.29),1.35);
  float breathing = 1.0+.11*sin(u_time*TAU/(16.2+phase)+phase*3.0);
  float dist = r-1.0;
  float edgePixels = dist*u_size.y*radius;
  float outside = max(0.0,dist);
  if (u_dawn > .5) {
    if (horizon > .5) {
      vec3 champagne = vec3(.988,.878,.665);
      vec3 warmGold = vec3(.996,.925,.760);
      float goldBand = exp(-outside*390.0)*(.72+.28*rimLight)*breathing;
      float warmHalo = exp(-outside*155.0)*(.52+.36*rimLight)*breathing;
      float auroraBand = exp(-outside*78.0)*(.42+.34*rimLight)*breathing;
      sky = mix(sky,tint,clamp(auroraBand*.46,0.0,0.44));
      sky = mix(sky,warmGold,clamp(warmHalo*.64,0.0,0.60));
      sky = mix(sky,champagne,clamp(goldBand*.86,0.0,0.82));
      sky = mix(sky,vec3(1.0,.996,.976),clamp(exp(-outside*880.0)*(.76+.24*rimLight)*breathing,0.0,0.94));
      if (u_splash.x > .0) sky = mix(sky,vec3(1.0,.96,.88),clamp(u_splash.x*exp(-outside*240.0)*.48,0.0,0.52));
    } else {
      float halo = banded > .5
        ? (exp(-outside*62.0)*.62+exp(-outside*18.0)*.26)*(.62+.38*rimLight)*breathing
        : (exp(-outside*96.0)*.40+exp(-outside*28.0)*.16)*rimLight*breathing;
      sky = mix(sky,vec3(1.0,.996,1.0),clamp(halo,0.0,banded>.5 ? 0.84 : 0.56));
    }
  } else {
    sky += tint*(exp(-outside*(horizon>.5?610.0:125.0))*.27+
                exp(-outside*(horizon>.5?185.0:37.0))*.108)*rimLight*breathing;
    if (horizon > .5) {
      sky += tint*exp(-outside*89.0)*rimLight*breathing*u_page*.045;
      if (u_splash.x > .0) sky += vec3(.55,.66,1.0)*u_splash.x*rimLight*breathing*(exp(-outside*780.0)*.46+exp(-outside*260.0)*.21+exp(-outside*96.0)*.075);
    }
  }
  float coverage = 1.0-smoothstep(-.72,.72,edgePixels);
  if (coverage < .001) return sky;
  vec3 n = vec3(d, sqrt(max(0.0,1.0-dot(d,d))));
  float spin = turn*TAU;
  vec2 polar = rotate(vec2(n.x,n.z),spin);
  vec2 uv = horizon>.5 ? vec2(.49,.51)+polar*vec2(.72,.91) : earthUV(n,turn);
  vec4 surface = texture2D(u_relief,uv);
  vec2 sampleStep = u_texel*1.05;
  float hx = (heightAt(uv+vec2(sampleStep.x,0))-heightAt(uv-vec2(sampleStep.x,0)))/(2.0*sampleStep.x);
  float hy = (heightAt(uv+vec2(0,sampleStep.y))-heightAt(uv-vec2(0,sampleStep.y)))/(2.0*sampleStep.y);
  vec2 gradient = vec2(hx,hy)/(1.0+abs(vec2(hx,hy))/72.0);
  vec3 slope;
  if (horizon > .5) {
    float c = cos(spin), s = sin(spin);
    slope = vec3(c,0,-s)*(gradient.x*.72)+vec3(s,0,c)*(gradient.y*.91);
    slope -= n*dot(slope,n);
  } else {
    vec3 east = normalize(vec3(n.z,0,-n.x)+vec3(.00001,0,0));
    vec3 north = normalize(cross(n,east));
    slope = east*(gradient.x/(TAU*max(.25,length(n.xz))))+north*(gradient.y/PI);
  }
  vec3 bump = normalize(n-slope*mix(.061,.027,horizon));
  float incidence = dot(bump,light);
  float direct = smoothstep(-.13,.87,incidence);
  float basin = clamp((surface.r+surface.g/255.0-.57)*3.5,-.50,.50);
  float lip = clamp((surface.a-.32)*2.5,-.27,.38);
  float falloff = horizon>.5 ? exp(-max(0.0,-dist)*17.5) : .96;
  float reliefLight = clamp(dot(bump-n,light),-.45,.52);
  if (u_dawn > .5) {
    if (horizon > .5) {
      vec3 champagne = vec3(.988,.878,.665);
      float depth = clamp(-dist*21.0,0.0,1.0);
      vec3 pearlCrest = vec3(.948,.942,.988);
      vec3 pearlMid = mix(vec3(.768,.772,.936),vec3(.708,.768,.936),smoothstep(-.45,.45,n.x));
      vec3 pearlDeep = mix(vec3(.682,.692,.892),vec3(.636,.712,.898),smoothstep(-.45,.45,n.x));
      vec3 land = mix(pearlCrest,pearlMid,smoothstep(0.0,.52,depth));
      land = mix(land,pearlDeep,smoothstep(.40,1.0,depth));
      float textureDelta = clamp(basin*.20+reliefLight*.26+lip*.12,-.24,.28);
      land += vec3(.034,.032,.048)*textureDelta*(.24+.54*falloff);
      land = mix(land,vec3(.640,.660,.868),(1.0-direct)*depth*.24);
      float innerAtmo = exp(-max(0.0,-dist)*175.0);
      land = mix(land,mix(champagne,tint,.34),innerAtmo*(.56+.32*rimLight));
      float width = mix(.00060,.00145,u_splash.x);
      float thinRim = exp(-abs(dist)/max(width,.75/(u_size.y*radius)));
      land = mix(land,mix(champagne,vec3(1.0,.996,.978),.66),clamp(thinRim*(.84+.16*rimLight)*breathing,0.0,0.99));
      return mix(sky,land,coverage);
    }
    vec3 shadowTone = mix(vec3(.62,.64,.84),tint*.82,.32);
    vec3 midTone = mix(vec3(.80,.79,.95),vec3(.76,.85,.97),clamp(surface.b*.68+basin*.22,0.0,1.0));
    if (banded > .5) {
      float bands = .5+.5*sin(n.y*46.0 + surface.b*3.0+.7*sin(n.y*9.0));
      midTone = mix(midTone,vec3(.93,.92,.99),bands*.32);
    }
    float lit = clamp(direct*.78+reliefLight*.20+lip*max(0.0,incidence+.22)*.18,0.0,1.0);
    vec3 land = mix(shadowTone,midTone,smoothstep(0.0,.56,lit));
    land = mix(land,vec3(.992,.988,1.0),smoothstep(.42,1.0,lit)*.86);
    float fresnel = pow(max(0.0,1.0-n.z),3.4)*rimLight;
    land = mix(land,vec3(1.0,.992,1.0),clamp(fresnel*.62,0.0,0.72));
    float thinRim = exp(-abs(dist)/max(banded>.5 ? .0085 : .0065,.7/(u_size.y*radius)));
    land = mix(land,vec3(1.0,.996,1.0),clamp(thinRim*(banded>.5 ? (.72+.28*rimLight) : (.46+.42*rimLight))*breathing,0.0,banded>.5 ? 0.96 : 0.88));
    return mix(sky,land,coverage);
  }
  vec3 rock = mix(vec3(.033,.037,.054),tint*.65,clamp(surface.b+basin*.19,0.0,1.0));
  if (banded > .5) {
    float bands = .5+.5*sin(n.y*46.0 + surface.b*3.0+.7*sin(n.y*9.0));
    rock = mix(rock, tint*surface.b*.86, bands*.20);
  }
  float illumination = max(.035, direct*.76+reliefLight*.30+lip*max(0.0,incidence+.26)*.53);
  vec3 land = rock*(.067 + illumination*falloff*breathing);
  land += tint * (max(0.0, lip)*.15 + pow(max(0.0,1.0-n.z),5.0)*rimLight*.19)*falloff*direct;
  float width = horizon>.5 ? mix(.00064,.00145,u_splash.x) : .0062;
  float thinRim = exp(-abs(dist)/max(width,.65/(u_size.y*radius)));
  land += mix(tint,vec3(.85,.91,1),.62)*thinRim*rimLight*breathing*1.04;
  return mix(sky,land,coverage);
}
float ringTilt() { return .31+sin(u_time*.016)*.019; }
vec4 ring(vec2 p, float radius, vec3 tint) {
  vec2 q = rotate(p,ringTilt())/radius;
  const float flatten = 5.43;
  q.y *= flatten;
  float r = length(q);
  if (r < 1.16 || r > 3.16) return vec4(0);
  float footprint = length(vec2(q.x,q.y*flatten))/(r*u_size.y*radius);
  vec3 damp = exp(-square(footprint)*vec3(240.0,1150.0,4300.0));
  float stripes = .51 + dot(damp,vec3(.17,.12,.054) * sin(r*vec3(44.0,94.0,181.0)+vec3(0,.8,2.1)));
  float gap = mix(.18,1.0,smoothstep(.018,.054+footprint,abs(r-1.93)));
  float outer = 1.0-smoothstep(2.98-footprint,3.13+footprint,r);
  float density = (1.0-smoothstep(1.87,2.77,r))*.65 + exp(-square((r-2.53)*11.0))*.21 + exp(-square((r-2.91)*20.0))*.21;
  float theta = atan(q.y,q.x);
  float light = .64+.25*cos(theta+TAU*u_time/94.0+.55);
  float material = .91+.09*sin(theta*5.0-u_time*.021);
  float alpha = smoothstep(1.17-footprint,1.32+footprint,r)*outer*stripes*gap*density*material;
  if (u_dawn > .5) {
    float ridge = smoothstep(.24,.82,stripes)*gap;
    float sheen = clamp((light-.34)*1.32,0.0,1.0);
    float ringBloom = smoothstep(1.12,1.38,r)*(1.0-smoothstep(2.72,3.16,r))*exp(-square((r-1.88)*.88))*.24;
    vec3 iceTint = mix(vec3(.82,.91,1.0),vec3(.96,.97,1.0),sheen);
    vec3 ringColor = mix(iceTint,vec3(1.0,.998,1.0),clamp(ridge*.78 + sheen*.34,0.0,1.0));
    float ringAlpha = clamp(alpha*1.52 + ringBloom*(.65+.35*sheen),0.0,0.94);
    return vec4(ringColor,ringAlpha);
  }
  return vec4(tint*light,alpha);
}
void main() {
  vec2 sampleUV = gl_FragCoord.xy/u_size;
  vec2 uv = vec2(sampleUV.x,1.0-sampleUV.y);
  vec2 aspect = vec2(u_size.x/u_size.y,1);
  vec2 parallax = u_pointer/vec2(210,170);
  vec3 sky = texture2D(u_sky,sampleUV).rgb;
  vec3 tint = u_dawn > .5 ? mix(vec3(.66,.63,.93),vec3(.60,.79,.96),u_page) : mix(vec3(.62,.59,.76),vec3(.59,.78,.91),u_page);
  vec3 silver = u_dawn > .5 ? mix(vec3(.74,.73,.95),vec3(.68,.84,.97),u_page) : mix(vec3(.68,.65,.80),vec3(.57,.80,.93),u_page);
  vec2 ringCenter = mix(vec2(.973,mix(.162,.152,u_page)), vec2(.965,.08)+u_splash.y*vec2(.028,.25),u_splash.x);
  vec2 saturn = (uv-ringCenter)*aspect+parallax*.52;
  float satR = mix(mix(.080,.091,u_page),min(.217,.24*aspect.x),u_splash.x);
  vec4 band = ring(saturn,satR,mix(tint,silver,.54));
  band.a *= 1.0 + .42*u_splash.x;
  vec4 code = texture2D(u_code,uv) * (1.0 - smoothstep(.02,.15,band.a));
  sky = sky * (1.0 - code.a) + code.rgb;
  vec2 orbitSize = vec2(satR*3.45,satR*3.45/5.43);
  vec2 orbital = rotate(saturn,ringTilt())/orbitSize;
  float orbitLength = max(length(orbital),.001);
  float orbitDistance = abs(orbitLength-1.0)/length(orbital/(orbitSize*orbitLength));
  float orbitAngle = length(orbital) > 1e-5 ? atan(orbital.y,orbital.x) : 0.0;
  float orbitLight = .15+.10*cos(orbitAngle+.7);
  float pixel = 1.0/u_size.y;
  if (u_dawn > .5) {
    float trackGlow = .64+.36*cos(orbitAngle+.7);
    float coreTrack = exp(-square(orbitDistance/(pixel*1.15)));
    float haloTrack = exp(-square(orbitDistance/(pixel*5.4)));
    sky = mix(sky,vec3(.84,.93,1.0),clamp(haloTrack*trackGlow*.52,0.0,0.58));
    sky = mix(sky,vec3(1.0,1.0,1.0),clamp(coreTrack*trackGlow*.96,0.0,0.96));
  } else {
    sky += silver*orbitLight*(exp(-square(orbitDistance/(pixel*.58)))+exp(-square(orbitDistance/(pixel*2.8)))*.13);
  }
  vec2 plane = rotate(saturn,ringTilt());
  if (plane.y < 0.0) sky = mix(sky,band.rgb,band.a);
  sky = sphere(sky,saturn,satR,u_time/278.0+.26,.34,1.0,0.0,tint);
  if (plane.y >= 0.0) sky = mix(sky,band.rgb,band.a);
  vec2 moonCenter = vec2(mix(u_sidebar-.029,u_sidebar*.375,u_page)-.19*u_splash.x,mix(.681,.714,u_page));
  vec2 moon = (uv-moonCenter)*aspect+parallax*.58;
  sky = sphere(sky,moon,.069,-u_time/301.0+.56,2.1,0.0,0.0,silver);
  float moonAngle = 2.55+.32*sin(u_time*TAU/225.0);
  vec2 satellite = rotate(orbitSize*vec2(cos(moonAngle),sin(moonAngle)),-ringTilt());
  vec2 minor = saturn-satellite;
  if (u_dawn > .5) {
    float satDist = length(minor);
    float satGlow = exp(-square(satDist/.032))*.52 + exp(-square(satDist/.016))*.78;
    sky = mix(sky,vec3(1.0,1.0,1.0),clamp(satGlow,0.0,0.92));
  }
  sky = sphere(sky,minor,.016,u_time/233.0+.11,.39,0.0,0.0,silver*.96);
  float horizonY = mix(mix(.784,.731,u_page),.752+.17*u_splash.y,u_splash.x);
  vec2 horizon = (uv-vec2(mix(.548,.552,u_page),1.885+horizonY))*aspect+parallax*.42;
  vec3 rim = u_dawn > .5
    ? mix(vec3(.65,.62,.97),vec3(.56,.80,.98),smoothstep(.26,.84,uv.x))
    : mix(vec3(.74,.70,.87), mix(vec3(.65,.91,.97),vec3(.77,.65,.97),smoothstep(.43,.88,uv.x)),u_page);
  sky = sphere(sky,horizon,1.885,u_time/322.0+.08,.18,0.0,1.0,rim);
  sky += (hash(gl_FragCoord.xy)-.5)*.0038;
  gl_FragColor = vec4(sky,1);
}
#endif
#endif
`;

    function createCodeRain() {
      const cfg = {
        baseOpacity: 0.18, dawnBaseOpacity: 0.15,
        breathing: { minPeriod: 11, periodRange: 16, duration: 2.2, probability: 0.72, peakOpacity: 0.58, dawnPeakOpacity: 0.68, minLength: 3, maxLength: 7, stepDelay: 0.24 },
        layers: [
          { columnGap: 30, rowGap: 22, font: 8, maxColumns: 76, maxGlyphs: 1280, speed: 19, ink: '#8176a1', glow: '#d5c8f4', dawnInk: '#58628a', dawnGlow: '#ffffff', dawnGlowShadow: '#ffffff', blur: 1.2, dawnBlur: 0.35, opacity: 0.87, dawnOpacity: 1, onRows: 11, cycle: 19 },
          { columnGap: 61, rowGap: 30, font: 11, maxColumns: 38, maxGlyphs: 480, speed: 27, ink: '#7393aa', glow: '#bce3f0', dawnInk: '#58628a', dawnGlow: '#ffffff', dawnGlowShadow: '#ffffff', blur: 0, dawnBlur: 0, opacity: 1.08, dawnOpacity: 1, onRows: 8, cycle: 16 }
        ],
        ripple: { durationMs: 660, intervalMs: 126, spacing: 23, maxWaves: 4, maxRadius: 148, fadeFrom: 82, aspect: 0.67, bandWidth: 34, peakOpacity: 0.74, dawnPeakOpacity: 0.92, stiffness: 196, damping: 17 }
      };
      const ripple = cfg.ripple, glyphs = '01A3456789BCDEFHJKLMNPQRSUVWXYZ.:;{}+*', tile = 18;
      const atlas = document.createElement('canvas'), ink = atlas.getContext('2d');
      let atlasScale = 0, dawnMode = false, layers = [], cursor = null, lastTick = 0;
      const waves = [];
      const unit = seed => {
        seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d);
        return ((Math.imul(seed ^ (seed >>> 12), 0x297a2d39) ^ (seed >>> 15)) >>> 0) / 4294967296;
      };
      function buildAtlas(scale) {
        if (!ink) return;
        atlasScale = scale;
        atlas.width = glyphs.length * tile * scale;
        atlas.height = cfg.layers.length * 2 * tile * scale;
        ink.setTransform(scale, 0, 0, scale, 0, 0);
        ink.textAlign = 'center';
        ink.textBaseline = 'middle';
        for (let i = 0; i < cfg.layers.length; i++) {
          const style = cfg.layers[i], y = (i * 2 + 0.5) * tile;
          const baseColor = dawnMode ? style.dawnInk : style.ink;
          const glowColor = dawnMode ? style.dawnGlow : style.glow;
          ink.font = style.font + 'px SFMono-Regular, Menlo, Consolas, monospace';
          ink.shadowColor = baseColor;
          ink.shadowBlur = (dawnMode ? style.dawnBlur : style.blur) * scale;
          ink.fillStyle = baseColor;
          for (let j = 0; j < glyphs.length; j++) ink.fillText(glyphs[j], (j + 0.5) * tile, y);
          ink.fillStyle = glowColor;
          ink.shadowColor = dawnMode ? style.dawnGlowShadow : style.glow;
          ink.shadowBlur = (dawnMode ? 4.2 : 2.5) * scale;
          for (let j = 0; j < glyphs.length; j++) ink.fillText(glyphs[j], (j + 0.5) * tile, y + tile);
        }
      }
      function resize(width, height, ratio) {
        const scale = Math.ceil(ratio || 1);
        if (scale !== atlasScale) buildAtlas(scale);
        layers = cfg.layers.map((style, layer) => {
          const count = Math.min(style.maxColumns, Math.max(1, Math.round(width / style.columnGap)));
          const columnGap = width / count, visible = style.onRows / style.cycle;
          const rowGap = Math.max(style.rowGap, height * count * visible / (style.maxGlyphs * 0.88));
          const columns = Array.from({ length: count }, (_, idx) => {
            const seed = (layer + 1) * 65537 + idx * 127;
            return { seed, x: (idx + 0.5 + (unit(seed) - 0.5) * 0.64) * columnGap, speed: style.speed * (0.70 + unit(seed + 5) * 0.52), phase: unit(seed + 17) * style.cycle, variance: 0.90 + unit(seed + 27) * 0.20 };
          });
          return { style, columns, rowGap, height };
        });
      }
      function emit(now) {
        const speed = Math.hypot(cursor.vx, cursor.vy), angle = speed > 12 ? Math.atan2(cursor.vy, cursor.vx) * 0.78 : 0;
        waves.push({ x: cursor.x, y: cursor.y, at: now, aspect: ripple.aspect / (1 + Math.min(0.26, speed / 2100)), sin: Math.sin(angle), cos: Math.cos(angle), front: 0, reach: 0, energy: 0 });
        if (waves.length > ripple.maxWaves) waves.shift();
        cursor.emittedX = cursor.x; cursor.emittedY = cursor.y; cursor.emittedAt = now;
      }
      function move(x, y, now) {
        if (!cursor?.inside) { cursor = { x, y, tx: x, ty: y, vx: 0, vy: 0, inside: true }; lastTick = now; emit(now); }
        else { cursor.tx = x; cursor.ty = y; }
      }
      function advance(now) {
        if (!cursor) return;
        const elapsed = Math.min(0.12, Math.max(0, (now - lastTick) / 1000)), steps = Math.max(1, Math.ceil(elapsed / 0.016)), dt = elapsed / steps, drag = Math.exp(-ripple.damping * dt);
        for (let i = 0; i < steps; i++) {
          cursor.vx = (cursor.vx + (cursor.tx - cursor.x) * ripple.stiffness * dt) * drag;
          cursor.vy = (cursor.vy + (cursor.ty - cursor.y) * ripple.stiffness * dt) * drag;
          cursor.x += cursor.vx * dt; cursor.y += cursor.vy * dt;
        }
        lastTick = now;
        if (cursor.inside && now - cursor.emittedAt >= ripple.intervalMs && Math.hypot(cursor.x - cursor.emittedX, cursor.y - cursor.emittedY) >= ripple.spacing) emit(now);
        while (waves.length && now - waves[0].at >= ripple.durationMs) waves.shift();
        for (const w of waves) {
          const p = Math.min(1, Math.max(0, (now - w.at) / ripple.durationMs));
          w.front = (ripple.maxRadius + ripple.bandWidth) * (1 - Math.pow(1 - p, 1.4));
          w.reach = Math.min(ripple.maxRadius, w.front + ripple.bandWidth);
          w.energy = Math.min(1, 0.3 + p * 12);
        }
        if (!cursor.inside && !waves.length) cursor = null;
      }
      function glowAt(x, y) {
        let glow = 0;
        for (const w of waves) {
          const dx = x - w.x, dy = y - w.y;
          if (Math.abs(dx) >= w.reach || Math.abs(dy) >= w.reach) continue;
          const dist = Math.hypot(dx * w.cos + dy * w.sin, (-dx * w.sin + dy * w.cos) / w.aspect);
          if (dist >= w.reach) continue;
          const band = 1 - Math.abs(dist - w.front) / ripple.bandWidth;
          if (band <= 0) continue;
          const t = Math.min(1, (ripple.maxRadius - dist) / (ripple.maxRadius - ripple.fadeFrom)), falloff = t * t * (3 - 2 * t);
          glow = Math.max(glow, w.energy * falloff * band * band * (3 - 2 * band));
        }
        return glow;
      }
      function draw(ctx, now, time, attenuation, reducedQuality) {
        advance(now);
        const sprite = tile * atlasScale, breathing = cfg.breathing;
        const baseOpacity = dawnMode ? cfg.dawnBaseOpacity : cfg.baseOpacity;
        const breathingPeak = dawnMode ? breathing.dawnPeakOpacity : breathing.peakOpacity;
        const ripplePeak = dawnMode ? ripple.dawnPeakOpacity : ripple.peakOpacity;
        for (let i = 0; i < layers.length; i++) {
          const { style, columns, rowGap, height } = layers[i], layerOpacity = dawnMode ? style.dawnOpacity : style.opacity, atlasY = i * 2 * sprite;
          let drawn = 0;
          for (let index = 0; index < columns.length; index += reducedQuality ? 2 : 1) {
            const column = columns[index], colAlpha = baseOpacity * layerOpacity * column.variance;
            const offset = -time * column.speed / rowGap + column.phase, first = Math.floor(offset), yStart = (offset - first) * rowGap;
            const x = column.x + Math.sin(time * 0.19 + column.phase) * (i + 2);
            let lastGroup, flowStart = 0, flowLength = 0, flowAge = 0, flowDelay = 0;
            for (let y = yStart, row = -first; y < height; y += rowGap, row++) {
              const trail = ((row % style.cycle) + style.cycle) % style.cycle;
              if (trail >= style.onRows) continue;
              const group = Math.floor(row / style.cycle);
              if (group !== lastGroup) {
                lastGroup = group;
                const gs = column.seed + Math.imul(group, 3571), period = breathing.minPeriod + unit(gs + 227) * breathing.periodRange;
                const clk = time + unit(gs + 431) * period, cyc = Math.floor(clk / period), es = gs + Math.imul(cyc, 719);
                const maxL = Math.min(style.onRows, breathing.maxLength);
                flowLength = breathing.minLength + Math.floor(unit(es + 97) * (maxL - breathing.minLength + 1));
                flowStart = Math.floor(unit(es + 193) * (style.onRows - flowLength + 1));
                flowAge = unit(es + 631) < breathing.probability ? clk % period : -1;
                flowDelay = breathing.stepDelay * (0.8 + unit(es + 317) * 0.6);
              }
              const seed = column.seed + Math.imul(row, 3571), life = 2.4 + 7 * unit(seed + 83), clk = time / life + unit(seed + 79), cyc = Math.floor(clk);
              const fade = Math.pow(Math.sin((clk - cyc) * Math.PI), 1.4);
              const atlasX = Math.floor(unit(seed + Math.imul(cyc, 109)) * glyphs.length) * sprite;
              const opacity = attenuation(x, y) * fade * Math.min(1, y / 24, (height - y) / 24);
              ctx.globalAlpha = colAlpha * Math.max(0, opacity);
              ctx.drawImage(atlas, atlasX, atlasY, sprite, sprite, x - tile / 2, y - tile / 2, tile, tile);
              const glow = waves.length && glowAt(x, y), position = trail - flowStart, phase = (flowAge - position * flowDelay) / breathing.duration;
              const pulse = position >= 0 && position < flowLength && phase > 0 && phase < 1 ? Math.pow(Math.sin(phase * Math.PI), 2) : 0;
              const highlight = Math.max((breathingPeak - colAlpha) * pulse, (ripplePeak - colAlpha) * glow);
              if (highlight > 0.002) {
                ctx.globalAlpha = highlight / (1 - colAlpha) * opacity;
                ctx.drawImage(atlas, atlasX, atlasY + sprite, sprite, sprite, x - tile / 2, y - tile / 2, tile, tile);
              }
              if (++drawn >= style.maxGlyphs) break;
            }
            if (drawn >= style.maxGlyphs) break;
          }
        }
        ctx.globalAlpha = 1;
      }
      return {
        resize, draw, move,
        setTheme(dawn) { dawn = Boolean(dawn); if (dawn !== dawnMode) { dawnMode = dawn; if (atlasScale > 0) buildAtlas(atlasScale); } },
        leave() { if (cursor) cursor.inside = false; },
        clear() { cursor = null; waves.length = 0; }
      };
    }

    function isCosmosThemeActive() {
      const html = document.documentElement;
      if (!html) return false;
      const lp = html.getAttribute('data-ag-preset') || '';
      if (lp === 'native') return false;
      const isDark = getTheme() === 'dark';
      const dp = html.getAttribute('data-ag-dark-preset') || '';
      return isDark ? dp === 'cosmos' : lp === 'cosmos';
    }

    let destroyScene = null;

    function mountScene() {
      if (destroyScene || !document.body) return;
      const html = document.documentElement;
      html.setAttribute('data-ag-cosmos-active', '1');

      const layer = document.createElement('div');
      layer.id = SCENE_ID;
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('data-ag-no-i18n', '1');
      let space = document.createElement('canvas');
      const details = document.createElement('canvas');
      layer.appendChild(space);
      layer.appendChild(details);
      document.body.prepend(layer);

      const ctx = details.getContext('2d');
      const codeSurface = document.createElement('canvas');
      const code = codeSurface.getContext('2d');
      const rain = createCodeRain();

      let prefs = getPrefs();
      let mode = prefs.cosmosMotion === 'static' || prefs.cosmosMotion === 'immersive' ? prefs.cosmosMotion : 'balanced';
      let codeRainOn = prefs.cosmosCodeRain !== false;
      let isDawn = getTheme() === 'light';
      rain.setTheme(isDawn);

      let width = 1, height = 1, sidebarWidth = 0, sidebarTarget = 0, mask = [0.28, 0.89], ratio = 1;
      let passage = 0, time = 8.35, codeTime = 3.2, last = 0, codeAt = -Infinity, skyAt = -Infinity, webglAt = -Infinity;
      let awakeUntil = 0, pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;
      let needsSize = true, dirty = true, reducedQuality = false, slowFrames = 0;
      let rafId = 0, waitTimer = 0, drawing = null, stopped = false, activeGlowCard = null;
      let cachedIsChat = Boolean(document.querySelector('[data-testid="conversation-view"]'));
      let cachedIsChatTs = 0;
      let cachedComposerCard = null;
      let cachedComposerRect = null;
      let cachedComposerTs = 0;
      let glowMoveRaf = 0;
      let lastPtrX = 0, lastPtrY = 0;
      const ac = new AbortController();
      const getIsChatCached = () => {
        const now = performance.now();
        if (now - cachedIsChatTs >= 300) {
          cachedIsChatTs = now;
          cachedIsChat = Boolean(document.querySelector('[data-testid="conversation-view"]'));
        }
        return cachedIsChat;
      };

      const rand = (a, b) => a + Math.random() * (b - a);
      const wrap = (n, max) => ((n % max) + max) % max;
      const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
      const mix = (a, b, t) => a + (b - a) * t;
      const smooth = (min, max, n) => { const p = clamp((n - min) / (max - min), 0, 1); return p * p * (3 - 2 * p); };
      const tau = Math.PI * 2;
      const galaxyBrightness = () => 0.89 + 0.11 * Math.sin(time * tau / 36);
      const lowMotion = () => mode === 'static';
      const color = (from, to, alpha) => 'rgba(' + from.map((v, i) => Math.round(mix(v, to[i], passage))).join(',') + ',' + clamp(alpha, 0, 1) + ')';

      const glowSprites = new Map();
      function drawGlow(x, y, radius, rgb, alpha) {
        if (!ctx) return;
        const a = clamp(alpha, 0, 1);
        if (a <= 0.005) return;
        let sprite = glowSprites.get(rgb);
        if (!sprite) {
          sprite = document.createElement('canvas'); sprite.width = 32; sprite.height = 32;
          const gctx = sprite.getContext('2d');
          if (!gctx) return;
          const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
          grad.addColorStop(0, `rgba(${rgb},1)`); grad.addColorStop(0.24, `rgba(${rgb},0.68)`);
          grad.addColorStop(0.55, `rgba(${rgb},0.22)`); grad.addColorStop(1, `rgba(${rgb},0)`);
          gctx.fillStyle = grad; gctx.fillRect(0, 0, 32, 32); glowSprites.set(rgb, sprite);
        }
        const prev = ctx.globalAlpha; ctx.globalAlpha = prev * a;
        ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2); ctx.globalAlpha = prev;
      }

      const dots = Array.from({ length: 410 }, () => ({ x: Math.random(), y: Math.random(), radius: rand(0.35, 1.22), light: rand(0.12, 0.57), phase: rand(0, tau), beat: rand(0.1, 0.96) }));
      const dust = Array.from({ length: 108 }, (_, i) => ({ arm: (i % 2) * Math.PI + rand(-0.42, 0.30), outer: rand(1.25, 2.22), period: rand(18, 32), delay: Math.random(), alpha: rand(0.24, 0.80), phase: rand(0, tau), radius: rand(0.42, 1.24), beat: rand(0.6, 1.45) }));
      const glints = Array.from({ length: 17 }, (_, i) => ({ x: [0.25, 0.18, 0.90, 0.74, 0.96, 0.05, 0.34, 0.80, 0.15, 0.66, 0.93, 0.43, 0.29, 0.86, 0.09, 0.55, 0.76][i], y: [0.15, 0.34, 0.56, 0.72, 0.40, 0.86, 0.64, 0.09, 0.58, 0.20, 0.83, 0.07, 0.46, 0.66, 0.29, 0.78, 0.48][i], period: rand(7, 17), phase: rand(0, tau) }));
      const dawnDust = Array.from({ length: 36 }, (_, i) => ({ x: 0.06 + (i + rand(0.15, 0.85)) / 36 * 0.88, lift: i % 4 === 0 ? rand(-0.022, 0.006) : rand(0.004, 0.078), radius: rand(0.8, 2.0), phase: rand(0, tau), speed: rand(0.10, 0.30), drift: rand(10, 26), sparkle: i % 6 === 0 }));
      const chatOrbits = [[-0.03, 0.27, 0.08, 0.10, 0.26, 0.065, 0.58, 0.038], [-0.075, 0.66, 0.065, 0.39, 0.27, 0.34, 0.65, 0.31], [0.51, 0.81, 0.69, 0.59, 0.86, 0.70, 1.03, 0.85]];
      const scope = [
        [['// Cosmo Dual Runtime', 0], ['const light = orbit.tick();', 1], ['', 0], ['function illuminate(scene) {', 2], ['  scene.apply(light.normal);', 1], ['  return scene.render();', 2], ['}', 0]],
        [['# Deep-field observer', 0], ['def sample(field, phase):', 2], ['    return field.trace(phase)', 1], ['', 0], ['> orbit initialized', 1]]
      ];

      function initGpu(canvas) {
        const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
        if (!gl) return null;
        const shaders = [], programs = [];
        let vertices = null, relief = null, skyTexture = null, codeTexture = null, buffer = null;
        function dispose() {
          shaders.forEach(s => gl.deleteShader(s));
          programs.forEach(p => gl.deleteProgram(p));
          if (vertices) gl.deleteBuffer(vertices);
          if (relief) gl.deleteTexture(relief);
          if (skyTexture) gl.deleteTexture(skyTexture);
          if (codeTexture) gl.deleteTexture(codeTexture);
          if (buffer) gl.deleteFramebuffer(buffer);
        }
        function compile(kind, source) {
          const s = gl.createShader(kind); shaders.push(s);
          gl.shaderSource(s, source); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
          return s;
        }
        try {
          const vertex = compile(gl.VERTEX_SHADER, 'attribute vec2 a_point; void main() { gl_Position = vec4(a_point, 0.0, 1.0); }');
          function program(source) {
            const compiled = compile(gl.FRAGMENT_SHADER, source), p = gl.createProgram(); programs.push(p);
            gl.attachShader(p, vertex); gl.attachShader(p, compiled); gl.bindAttribLocation(p, 0, 'a_point'); gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
            return p;
          }
          const terrain = program('#define RELIEF\n' + SPACE_GLSL);
          const sky = program('#define SKY\n' + SPACE_GLSL);
          const planets = program(SPACE_GLSL);
          vertices = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
          gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          const maxDim = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
          const rw = Math.min(512, maxDim), rh = rw / 2;
          relief = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, relief);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          buffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, relief, 0);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Relief FBO');
          gl.viewport(0, 0, rw, rh); gl.useProgram(terrain);
          gl.uniform2f(gl.getUniformLocation(terrain, 'u_size'), rw, rh);
          gl.disable(gl.DITHER); gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_2D);

          skyTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, skyTexture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          codeTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, codeTexture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.useProgram(planets);
          gl.uniform1i(gl.getUniformLocation(planets, 'u_relief'), 0);
          gl.uniform1i(gl.getUniformLocation(planets, 'u_sky'), 1);
          gl.uniform1i(gl.getUniformLocation(planets, 'u_code'), 2);
          gl.uniform2f(gl.getUniformLocation(planets, 'u_texel'), 1 / rw, 1 / rh);

          function makePass(prog) {
            const uSize = gl.getUniformLocation(prog, 'u_size'), uSide = gl.getUniformLocation(prog, 'u_sidebar'), uPage = gl.getUniformLocation(prog, 'u_page');
            const uDawn = gl.getUniformLocation(prog, 'u_dawn'), uTime = gl.getUniformLocation(prog, 'u_time'), uPtr = gl.getUniformLocation(prog, 'u_pointer');
            const uLight = gl.getUniformLocation(prog, 'u_galaxy_light'), uSplash = gl.getUniformLocation(prog, 'u_splash');
            return (w, h) => {
              gl.useProgram(prog); gl.viewport(0, 0, w, h); gl.uniform2f(uSize, w, h);
              gl.uniform1f(uSide, sidebarWidth / Math.max(1, width)); gl.uniform1f(uPage, passage);
              if (uDawn) gl.uniform1f(uDawn, isDawn ? 1 : 0);
              gl.uniform1f(uTime, time); gl.uniform2f(uPtr, driftX, driftY); gl.uniform2f(uSplash, 0, 0);
              if (uLight) gl.uniform1f(uLight, galaxyBrightness());
              gl.drawArrays(gl.TRIANGLES, 0, 3);
            };
          }
          const drawSky = makePass(sky), drawPlanets = makePass(planets);
          let sw = 0, sh = 0, cw = 0, ch = 0;
          return {
            maxDimension: maxDim,
            resizeSky(w, h) {
              if (w === sw && h === sh) return true;
              sw = w; sh = h; gl.activeTexture(gl.TEXTURE1);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
              gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
              gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyTexture, 0);
              const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              return ok;
            },
            draw(refreshCode, refreshSky) {
              if (refreshCode) {
                gl.activeTexture(gl.TEXTURE2);
                if (cw !== codeSurface.width || ch !== codeSurface.height) {
                  cw = codeSurface.width; ch = codeSurface.height;
                  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, codeSurface);
                } else {
                  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, codeSurface);
                }
              }
              if (refreshSky) { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); drawSky(sw, sh); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
              drawPlanets(canvas.width, canvas.height);
            },
            dispose
          };
        } catch { dispose(); return null; }
      }

      drawing = initGpu(space);
      if (!drawing) {
        const fb = document.createElement('canvas');
        space.replaceWith(fb);
        space = fb;
      }

      function useFallback() {
        drawing?.dispose(); drawing = null;
        const fb = document.createElement('canvas');
        space.replaceWith(fb);
        space = fb;
      }

      function drawFallback() {
        const c = space.getContext('2d');
        if (!c) return;
        const sw = space.width, sh = space.height;
        if (isDawn) {
          const bg = c.createLinearGradient(0, 0, sw, sh);
          bg.addColorStop(0, '#cec6f7'); bg.addColorStop(0.5, '#eeeefe'); bg.addColorStop(1, '#c1dbfa');
          c.fillStyle = bg; c.fillRect(0, 0, sw, sh);
        } else {
          c.fillStyle = color([13, 14, 21], [11, 16, 23], 1); c.fillRect(0, 0, sw, sh);
        }
        const sx = sidebarWidth / Math.max(1, width);
        c.save();
        c.translate((sx + mix(0.117, 0.083, passage)) * sw - driftX * sw * 0.025, (mix(0.138, 0.115, passage) - driftY * 0.025) * sh);
        c.rotate(-0.51); c.scale(1, 0.42); c.globalAlpha = galaxyBrightness();
        const core = c.createRadialGradient(0, 0, 0, 0, 0, sh * 0.25);
        core.addColorStop(0, isDawn ? '#ffffff' : '#dfd6e6');
        core.addColorStop(0.14, isDawn ? 'rgba(146,134,234,0.44)' : color([164, 137, 218], [151, 161, 213], 0.68));
        core.addColorStop(1, 'transparent');
        c.fillStyle = core; c.fillRect(-sh * 0.25, -sh * 0.25, sh * 0.5, sh * 0.5);
        c.restore();
        c.drawImage(codeSurface, 0, 0, sw, sh);
      }

      function readLayoutAnchors() {
        const sb = document.querySelector('[data-testid="sidebar-split"] > :first-child');
        sidebarTarget = sb ? sb.getBoundingClientRect().width : 0;
        const ib = document.querySelector('.surface-composer-card');
        cachedComposerCard = ib;
        cachedComposerRect = null;
        cachedComposerTs = 0;
        cachedIsChatTs = 0;
        if (ib) {
          const b = ib.getBoundingClientRect();
          cachedComposerRect = b;
          cachedComposerTs = performance.now();
          if (b.width > 0) mask = [b.left / Math.max(1, width), b.right / Math.max(1, width)];
        }
      }

      function resize() {
        const rect = layer.getBoundingClientRect();
        width = Math.max(1, rect.width || window.innerWidth);
        height = Math.max(1, rect.height || window.innerHeight);
        readLayoutAnchors();
        if (!last || lowMotion()) sidebarWidth = sidebarTarget;
        const rich = mode === 'immersive' && !reducedQuality;
        const budget = reducedQuality ? 720 : rich ? 1200 : 960;
        const skyScale = Math.min(1, budget / Math.max(width, height), Math.sqrt(760000 / (width * height)));
        if (drawing && !drawing.resizeSky(Math.max(1, Math.round(width * skyScale)), Math.max(1, Math.round(height * skyScale)))) {
          useFallback();
        }
        const scale = drawing ? Math.min(window.devicePixelRatio || 1, reducedQuality ? 1 : rich ? 1.75 : 1.5, drawing.maxDimension / Math.max(width, height), Math.sqrt((reducedQuality ? 1500000 : rich ? 5400000 : 3800000) / (width * height))) : skyScale;
        ratio = Math.min(window.devicePixelRatio || 1, reducedQuality ? 1 : 1.5, Math.sqrt(2600000 / (width * height)));
        space.width = Math.max(1, Math.round(width * scale));
        space.height = Math.max(1, Math.round(height * scale));
        details.width = Math.max(1, Math.round(width * ratio));
        details.height = Math.max(1, Math.round(height * ratio));
        const codeRatio = Math.min(1, Math.sqrt((reducedQuality ? 380000 : 720000) / (width * height)));
        codeSurface.width = Math.max(1, Math.round(width * codeRatio));
        codeSurface.height = Math.max(1, Math.round(height * codeRatio));
        rain.resize(width, height, ratio);
        needsSize = false;
      }

      function decorOpacity(x, y) {
        const fade = smooth(mask[0] - 0.04, mask[0] + 0.05, x) * (1 - smooth(mask[1] - 0.05, mask[1] + 0.035, x));
        return (1 - fade * mix(0.62, 0.92, passage)) * (y > 0.78 ? 0.48 : 1);
      }

      function drawCodeRain(now) {
        if (!code) return;
        code.setTransform(codeSurface.width / width, 0, 0, codeSurface.height / height, 0, 0);
        code.clearRect(0, 0, width, height);
        if (!codeRainOn) return;
        rain.draw(code, now, codeTime, (x, y) => decorOpacity(x / width, y / height), reducedQuality);
        if (width > 850) {
          const step = codeTime + 3, cycle = Math.floor(step / 24), fragment = scope[cycle % scope.length];
          const len = fragment.reduce((s, e) => s + e[0].length + 4, 0), t = wrap(step, 24);
          let left = Math.floor(len * Math.min(1, t / 8, (24 - t) / 4));
          code.save();
          code.font = (width > 1100 ? 10 : 8) + 'px SFMono-Regular, Menlo, Consolas, monospace';
          code.translate(Math.max(width * 0.81, mask[1] * width + 15), height * 0.36);
          code.rotate(-0.035 * (1 - passage));
          for (const [text, type] of fragment) {
            if (left < 0) break;
            const alpha = mix(isDawn ? 0.28 : 0.18, isDawn ? 0.50 : 0.68, passage);
            code.fillStyle = isDawn ? color([88, 98, 138], [[83, 93, 122], [74, 91, 184], [102, 82, 214]][type], alpha) : color([168, 152, 213], [[180, 191, 221], [149, 210, 223], [209, 182, 231]][type], alpha);
            code.fillText(text.slice(0, left), 0, 0);
            left -= text.length + 4;
            code.translate(0, 14);
          }
          code.restore();
        }
      }

      function drawDetails() {
        if (!ctx) return;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        const rich = !reducedQuality && mode === 'immersive';
        const sx = sidebarWidth / Math.max(1, width);
        const count = Math.floor((reducedQuality ? 158 : rich ? dots.length : 277) * (width < 680 ? 0.65 : 1));
        for (let i = 0; i < count; i++) {
          const s = dots[i], x = s.x * width + Math.sin(time * 0.08 + s.phase) * 4 + driftX * 4, y = s.y * height + Math.sin(time * 0.049 + s.phase) * 6;
          const terrain = mix(0.784, 0.731, passage) + Math.pow(s.x - 0.55, 2) * width / height * 0.53;
          if (s.y > terrain - 0.006 && i % 4 !== 0) continue;
          const vis = s.light * (0.60 + 0.32 * Math.sin(time * s.beat + s.phase)) * (s.x < sx ? 0.63 : 1) * (0.36 + 0.64 * decorOpacity(s.x, s.y));
          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(vis * 1.45, 0, 1)})` : color([196, 181, 237], [183, 214, 240], vis);
          ctx.beginPath(); ctx.arc(x, y, s.radius, 0, tau); ctx.fill();
        }
        const glintRgb = isDawn ? '255,255,255' : (passage > 0.5 ? '146,214,255' : '175,142,246');
        for (const star of glints) {
          const x = star.x * width, y = star.y * height, pulse = Math.pow(0.5 + 0.5 * Math.sin(time * tau / star.period + star.phase), 3);
          const alpha = (0.13 + pulse * 0.73) * decorOpacity(star.x, star.y);
          drawGlow(x, y, 7 + pulse * 8.5, glintRgb, isDawn ? alpha * 0.95 : alpha * 0.82);
          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(alpha * 1.25, 0, 1)})` : color([211, 191, 255], [194, 230, 255], alpha);
          ctx.beginPath(); ctx.arc(x, y, 0.65 + pulse * 0.8, 0, tau); ctx.fill();
        }
        ctx.save();
        ctx.translate((sx + mix(0.117, 0.083, passage)) * width - (drawing ? 0.33 : 0) * driftX * height / 210, mix(0.138, 0.115, passage) * height - (drawing ? 0.33 : 0) * driftY * height / 170);
        ctx.rotate(drawing ? mix(-0.51, -0.63, passage) : -0.51);
        const galaxyLight = galaxyBrightness();
        for (let i = 0; i < (rich ? dust.length : 76); i++) {
          const star = dust[i], progress = wrap(time / star.period + star.delay, 1), radius = mix(star.outer, 0.14, progress);
          const angle = star.arm + 2.58 * Math.log(radius + 0.085) - time * 0.010;
          const x = Math.cos(angle) * radius * 0.153 * height, y = Math.sin(angle) * radius * 0.062 * height;
          const shine = galaxyLight * star.alpha * smooth(0, 0.17, progress) * (1 - smooth(0.80, 1, progress)) * (0.82 + 0.18 * Math.sin(time * star.beat + star.phase));
          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(shine * 1.05, 0, 1)})` : color([225, 201, 255], [194, 224, 255], shine);
          ctx.beginPath(); ctx.arc(x, y, star.radius, 0, tau); ctx.fill();
        }
        ctx.restore();
        for (let i = 0; i < (rich ? 5 : isDawn ? 4 : 3); i++) {
          const vis = 1 - passage; if (vis <= 0.01) continue;
          const cy = mix([0.72, 0.42, 1.12, 0.23, 0.61][i], [0.69, 0.50, 1.10, 0.26, 0.66][i], passage) * height;
          const rx = [0.51, 0.43, 0.54, 0.45, 0.39][i] * width, ry = [0.30, 0.21, 0.37, 0.14, 0.18][i] * height, cx = [0.53, 0.44, 0.74, 0.61, 0.41][i] * width;
          const tilt = mix([-0.045, -0.20, -0.04, -0.18, -0.09][i], [-0.38, -0.28, 0.13, -0.24, -0.07][i], passage);
          const start = [3.36, 3.5, 3.43, 3.30, 3.55][i], end = [5.93, 5.27, 5.88, 5.89, 5.46][i];
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
          ctx.strokeStyle = isDawn ? (i % 2 === 0 ? `rgba(205,165,100,${vis * 0.32})` : `rgba(124,114,224,${vis * 0.24})`) : color([147, 123, 210], [140, 182, 216], vis * (i === 0 ? 0.44 : 0.28));
          ctx.lineWidth = i === 0 ? 0.95 : 0.65; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, start, end); ctx.stroke();
          for (let j = 0; j < (i === 0 ? 3 : 2); j++) {
            const t = wrap(0.13 + i * 0.17 + j * 0.27 + time / (107 + 19 * i + 13 * j), 1), angle = mix(start, end, t);
            const x = Math.cos(angle) * rx, y = Math.sin(angle) * ry, glow = smooth(0, 0.10, t) * (1 - smooth(0.90, 1, t));
            drawGlow(x, y, i === 0 ? 10 : 7, glintRgb, vis * glow * 0.85);
            ctx.fillStyle = isDawn ? `rgba(255,255,255,${vis * glow})` : color([224, 210, 255], [211, 239, 255], vis * 0.96 * glow);
            ctx.beginPath(); ctx.ellipse(x, y, i === 0 ? 2.3 : 1.35, 1.1, 0, 0, tau); ctx.fill();
          }
          ctx.restore();
        }
        if (passage > 0) {
          const origin = sx * width, span = width - origin;
          for (const [index, path] of chatOrbits.entries()) {
            const pts = path.map((v, i) => i % 2 ? v * height : origin + v * span);
            const grad = ctx.createLinearGradient(pts[0], pts[1], pts[6], pts[7]);
            grad.addColorStop(0, 'transparent');
            grad.addColorStop(0.2, isDawn ? (index === 1 ? `rgba(205,165,100,${0.34 * passage})` : `rgba(124,114,224,${0.26 * passage})`) : color([173, 155, 222], [159, 206, 233], 0.37 * passage));
            grad.addColorStop(1, 'transparent');
            ctx.strokeStyle = grad; ctx.lineWidth = 0.75; ctx.setLineDash([0.8, 2]);
            ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.bezierCurveTo(...pts.slice(2)); ctx.stroke(); ctx.setLineDash([]);
          }
        }
        if (isDawn) {
          const baseHorizon = mix(0.784, 0.731, passage);
          for (let i = 0; i < (reducedQuality ? 18 : dawnDust.length); i++) {
            const mote = dawnDust[i], rise = wrap(time * mote.speed * 0.16 + mote.phase / tau, 1), fade = smooth(0, 0.20, rise) * (1 - smooth(0.74, 1, rise));
            const px = mote.x * width + Math.sin(time * mote.speed + mote.phase) * mote.drift;
            const py = (baseHorizon + Math.pow(px / width - 0.55, 2) * width / height * 0.53 - mote.lift * (0.35 + rise * 0.95)) * height;
            const alpha = fade * (0.48 + 0.38 * Math.sin(time * 1.15 + mote.phase));
            drawGlow(px, py, mote.sparkle ? 7.5 : 5.5, '255,255,255', alpha * 0.92);
            ctx.fillStyle = `rgba(255,255,255,${clamp(alpha * 1.35, 0, 1)})`; ctx.beginPath(); ctx.arc(px, py, mote.radius, 0, tau); ctx.fill();
          }
        }
        const meteorPhase = wrap(time + 17, rich ? 28 : 55);
        if (meteorPhase < 1.4) {
          const x = width * 0.80 - meteorPhase * 92, y = height * 0.30 + meteorPhase * 49;
          const g = ctx.createLinearGradient(x, y, x + 66, y - 35), peak = Math.sin(meteorPhase / 1.4 * Math.PI) * 0.42;
          g.addColorStop(0, isDawn ? `rgba(255,255,255,${clamp(peak * 1.7, 0, 1)})` : color([218, 203, 248], [189, 232, 250], peak));
          g.addColorStop(1, 'transparent'); ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 66, y - 35); ctx.stroke();
        }
      }

      function clearComposerGlow() {
        if (!activeGlowCard) return;
        activeGlowCard.removeAttribute('data-ag-cosmos-glow');
        activeGlowCard.style.removeProperty('--ag-cosmos-glow-x');
        activeGlowCard.style.removeProperty('--ag-cosmos-glow-y');
        activeGlowCard.style.removeProperty('--ag-cosmos-glow-strength');
        activeGlowCard = null;
      }

      function shouldDraw() {
        return !stopped && !document.hidden && html.getAttribute('data-ag-cosmos-active') === '1';
      }

      function queue() {
        if (rafId || waitTimer || !shouldDraw()) return;
        const now = performance.now();
        const focused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        const isChat = getIsChatCached();
        const goal = Number(isChat);
        const motion = !lowMotion() && (mode === 'immersive' || now < awakeUntil || passage !== goal || sidebarWidth !== sidebarTarget);
        if (!dirty && !motion) { last = 0; slowFrames = 0; return; }
        if (!reducedQuality && focused) {
          rafId = requestAnimationFrame(drawFrame);
        } else {
          const gap = last ? Math.max(0, 1000 / 30 - (now - last) - 4) : 0;
          const req = () => { waitTimer = 0; if (shouldDraw()) rafId = requestAnimationFrame(drawFrame); };
          if (gap > 6) waitTimer = setTimeout(req, gap);
          else req();
        }
      }

      function drawFrame(now) {
        rafId = 0;
        if (!shouldDraw()) return;
        const interval = last ? Math.max(0, (now - last) / 1000) : 0;
        const elapsed = Math.min(interval, 0.12);
        const focused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        if (!lowMotion() && !reducedQuality && focused && !needsSize && interval < 0.18) {
          slowFrames = interval > 0.028 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
          if (slowFrames >= 16) { reducedQuality = true; needsSize = true; }
        }
        const refreshAll = needsSize || dirty;
        if (needsSize) resize();
        last = now;
        const isChat = getIsChatCached();
        const goal = Number(isChat);
        if (lowMotion() || !focused) {
          passage = goal; sidebarWidth = sidebarTarget; driftX = driftY = 0;
        } else {
          time += elapsed;
          codeTime += elapsed * mix(1, 0.67, passage);
          passage += clamp(goal - passage, -elapsed / 1.2, elapsed / 1.2);
          const delta = Math.min(elapsed * 3.4, 1);
          sidebarWidth += (sidebarTarget - sidebarWidth) * delta;
          if (Math.abs(sidebarTarget - sidebarWidth) < 0.5) sidebarWidth = sidebarTarget;
          driftX += (0.12 * Math.sin(time * 0.11) + (mode === 'immersive' ? pointerX : 0) - driftX) * delta;
          driftY += (0.07 * Math.sin(time * 0.081 + 0.6) + (mode === 'immersive' ? pointerY : 0) - driftY) * delta;
        }
        const refreshCode = refreshAll || now - codeAt >= 45;
        const refreshSky = refreshAll || passage !== goal || now - skyAt >= 50;
        const refreshWebgl = refreshAll || refreshSky;
        if (refreshCode) { drawCodeRain(now); codeAt = now; }
        if (refreshSky) skyAt = now;
        if (refreshWebgl) {
          webglAt = now;
          if (drawing) drawing.draw(refreshCode, refreshSky);
          else drawFallback();
        }
        drawDetails();
        dirty = false;
        queue();
      }

      const wake = () => { awakeUntil = performance.now() + 1200; dirty = true; queue(); };

      window.addEventListener('resize', () => { needsSize = true; wake(); }, { signal: ac.signal });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; wake(); } }, { signal: ac.signal });
      window.addEventListener('focus', () => { last = 0; wake(); }, { signal: ac.signal });
      window.addEventListener('pointermove', (ev) => {
        lastPtrX = ev.clientX;
        lastPtrY = ev.clientY;
        pointerX = (ev.clientX / Math.max(1, width) - 0.5) * 18;
        pointerY = (ev.clientY / Math.max(1, height) - 0.5) * 14;
        if (codeRainOn && !lowMotion()) rain.move(ev.clientX, ev.clientY, performance.now());
        if (mode === 'immersive') wake();
        if (glowMoveRaf) return;
        glowMoveRaf = requestAnimationFrame(() => {
          glowMoveRaf = 0;
          if (stopped) return;
          const now = performance.now();
          if (!cachedComposerCard || !cachedComposerCard.isConnected || now - cachedComposerTs > 400) {
            cachedComposerCard = document.querySelector('.surface-composer-card');
            cachedComposerRect = cachedComposerCard ? cachedComposerCard.getBoundingClientRect() : null;
            cachedComposerTs = now;
          }
          const card = cachedComposerCard;
          const b = cachedComposerRect;
          if (card && b && b.width > 0 && b.height > 0) {
            if (activeGlowCard && activeGlowCard !== card) clearComposerGlow();
            const x = lastPtrX - b.left, y = lastPtrY - b.top;
            const gx = clamp(x, 0, b.width), gy = clamp(y, 0, b.height);
            const dist = (x === gx && y === gy) ? Math.min(x, b.width - x, y, b.height - y) : Math.hypot(x - gx, y - gy);
            const str = 1 - smooth(0, 75, dist);
            if (str > 0) {
              activeGlowCard = card;
              card.setAttribute('data-ag-cosmos-glow', '1');
              card.style.setProperty('--ag-cosmos-glow-x', (100 * gx / b.width) + '%');
              card.style.setProperty('--ag-cosmos-glow-y', (100 * gy / b.height) + '%');
              card.style.setProperty('--ag-cosmos-glow-strength', String(str));
            } else {
              clearComposerGlow();
            }
          }
          if (mode === 'balanced' && codeRainOn && !lowMotion()) {
            awakeUntil = Math.max(awakeUntil, now + 450);
            queue();
          }
        });
      }, { passive: true, signal: ac.signal });
      window.addEventListener('pointerleave', () => { rain.leave(); clearComposerGlow(); }, { signal: ac.signal });

      const onPrefs = () => {
        prefs = getPrefs();
        mode = prefs.cosmosMotion === 'static' || prefs.cosmosMotion === 'immersive' ? prefs.cosmosMotion : 'balanced';
        codeRainOn = prefs.cosmosCodeRain !== false;
        isDawn = getTheme() === 'light';
        rain.setTheme(isDawn);
        codeAt = -Infinity; skyAt = -Infinity; dirty = true; needsSize = true;
        wake();
      };
      document.addEventListener('__ag_v10_addon_prefs_sync', onPrefs, { signal: ac.signal });

      const domMo = new MutationObserver(() => {
        const nextDawn = getTheme() === 'light';
        if (nextDawn !== isDawn) {
          isDawn = nextDawn;
          rain.setTheme(isDawn);
          skyAt = -Infinity; codeAt = -Infinity;
        }
        readLayoutAnchors();
        wake();
      });
      domMo.observe(html, { attributes: true, attributeFilter: ['data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset', 'data-ag-page-type'] });
      if (document.body) domMo.observe(document.body, { childList: true, subtree: false });

      wake();

      destroyScene = () => {
        stopped = true;
        ac.abort();
        domMo.disconnect();
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (glowMoveRaf) { cancelAnimationFrame(glowMoveRaf); glowMoveRaf = 0; }
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = 0; }
        clearComposerGlow();
        drawing?.dispose();
        drawing = null;
        layer.remove();
        html.removeAttribute('data-ag-cosmos-active');
        destroyScene = null;
      };
    }

    function syncCosmosSceneMount() {
      if (isCosmosThemeActive()) {
        if (!destroyScene && document.body) mountScene();
      } else if (destroyScene) {
        destroyScene();
      }
    }

    const rootMo = new MutationObserver(syncCosmosSceneMount);
    rootMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });
    if (document.body) syncCosmosSceneMount();
    else document.addEventListener('DOMContentLoaded', syncCosmosSceneMount, { once: true });

    cleanups.push(() => {
      rootMo.disconnect();
      if (destroyScene) destroyScene();
    });
  })();
