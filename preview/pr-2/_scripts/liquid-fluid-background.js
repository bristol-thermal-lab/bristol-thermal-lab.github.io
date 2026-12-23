/*!
 * LiquidFluidBackground — real-time liquid background with a coupled thermal field
 *
 * A GPU fluid solver (WebGL2, GLSL ES 3.00) runs behind the page:
 *   • velocity field: semi-Lagrangian advection, vorticity confinement,
 *     divergence + Jacobi pressure solve + projection, viscous dissipation
 *   • continuous organic motion: the velocity relaxes towards a time-varying,
 *     domain-warped, multi-scale curl-noise flow (never loops)
 *   • dye field: colours from a configurable palette are injected slowly from a
 *     drifting noise field and then advected and mixed by the flow
 *   • thermal field: the cursor is a heat source; temperature is advected by
 *     the same velocity field, diffuses and cools back to ambient
 *   • lighting: normals from the dye luminance give soft highlights, shading,
 *     light scattering and optional iridescence
 *
 * No dependencies. Usage:
 *   <script>window.LIQUID_FLUID_CONFIG = { brightness: 0.8 };</script>   // optional
 *   <script src="liquid-fluid-background.js"></script>                   // auto-starts
 *
 *   window.LIQUID_FLUID_AUTO = false;            // to start manually instead
 *   const bg = new LiquidFluidBackground({ ... });
 *   bg.update({ flowSpeed: 1.4 });  bg.setPalette([...]);  bg.destroy();
 *
 * Snoise: "webgl-noise" by Ian McEwan & Stefan Gustavson (Ashima Arts), MIT licence.
 */
(function (global) {
  "use strict";

  var DEFAULTS = {
    // motion
    flowSpeed: 1.0, //           overall speed of the ambient flow and its evolution
    viscosity: 0.35, //          0–1: higher = smoother, more damped motion
    distortion: 1.0, //          strength of the ambient swirling flow
    vorticity: 6, //             vorticity confinement (curl) strength
    intensity: 1.0, //           overall animation / lighting intensity
    // colour
    palette: ["#060f2e", "#1340e8", "#20b6f5", "#6a3cf0", "#b02a9a"], // navy, electric blue, cyan, violet, magenta
    colorBlend: 0.35, //         how quickly new colour diffuses into the liquid (per second)
    dissipation: 0.05, //        dye fading per second
    brightness: 0.78, //          overall brightness of the background
    iridescence: 0.5, //         0–1 subtle iridescent sheen
    grid: 0.05, //               0–1 opacity of fine lab grid lines (0 = none)
    depth: 1.0, //               0–1 light/dark variation inside the liquid (lower = flatter, good for pale palettes)
    // mouse / touch
    mouseRadius: 0.1, //         radius of the disturbance (fraction of the shorter side)
    mouseForce: 1.0, //          how strongly movement pushes the liquid
    // thermal field
    thermal: true,
    heatRate: 1.0, //            heating strength of the cursor
    heatRadius: 0.07, //         radius of the heat source (fraction of the shorter side)
    thermalDiffusion: 0.6, //    0–1 how fast heat spreads
    coolingTime: 3.0, //         seconds for heat to fade back to ambient
    thermalOpacity: 0.8, //      0–1 visibility of the thermal colours
    // quality / performance
    simResolution: 128, //       velocity grid (shorter side)
    dyeResolution: 640, //       colour grid (shorter side)
    pressureIterations: 20,
    maxDPR: 1.25, //             device-pixel-ratio cap for the output canvas
    adaptive: true, //           lower the cost automatically when frames are slow
    // integration
    zIndex: -1,
    container: null, //          element to fill; null = whole viewport (position: fixed)
    respectReducedMotion: true,
    fallbackCSS: true,
    thermalStops: null, //       optional custom colour map: [[0,"#hex"], …, [1,"#hex"]] (null = built-in)
  };

  var THERMAL_STOPS = [
    // low → navy, moderate → cyan / light blue, elevated → green / yellow, high → orange, peak → soft red / white-hot
    [0.0, "#0b1a4a"],
    [0.22, "#1e7bff"],
    [0.36, "#3fd8ff"],
    [0.5, "#5ef2a0"],
    [0.62, "#e9f35b"],
    [0.75, "#ff9b2f"],
    [0.88, "#ff5d4f"],
    [1.0, "#fff4e8"],
  ];

  function hex(c) {
    var n = parseInt(c.replace("#", ""), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k];
    }
    return t;
  }
  function isMobile() {
    return (
      (global.matchMedia && global.matchMedia("(pointer: coarse)").matches) ||
      Math.min(global.innerWidth, global.innerHeight) < 600
    );
  }

  // ---------------------------------------------------------------- shaders
  var NOISE =
    "vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}\n" +
    "vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}\n" +
    "vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}\n" +
    "vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}\n" +
    "float snoise(vec3 v){\n" +
    " const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);\n" +
    " vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);\n" +
    " vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);\n" +
    " vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;\n" +
    " i=mod289(i);\n" +
    " vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));\n" +
    " float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;\n" +
    " vec4 j=p-49.0*floor(p*ns.z*ns.z);\n" +
    " vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);\n" +
    " vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);\n" +
    " vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);\n" +
    " vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));\n" +
    " vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;\n" +
    " vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);\n" +
    " vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));\n" +
    " p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;\n" +
    " vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;\n" +
    " return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));\n" +
    "}\n";

  var VS =
    "#version 300 es\n" +
    "in vec2 aPos; uniform vec2 texelSize;\n" +
    "out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;\n" +
    "void main(){ vUv=aPos*0.5+0.5;\n" +
    " vL=vUv-vec2(texelSize.x,0.0); vR=vUv+vec2(texelSize.x,0.0);\n" +
    " vT=vUv+vec2(0.0,texelSize.y); vB=vUv-vec2(0.0,texelSize.y);\n" +
    " gl_Position=vec4(aPos,0.0,1.0); }";

  var HEAD =
    "#version 300 es\nprecision highp float; precision highp sampler2D;\n" +
    "in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB; out vec4 o;\n";

  var FS = {
    // semi-Lagrangian advection of any field by the velocity field
    advect:
      HEAD +
      "uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 velTexel; uniform float dt; uniform float dissipation;\n" +
      "void main(){ vec2 c=vUv-dt*texture(uVelocity,vUv).xy*velTexel;\n" +
      " o=texture(uSource,c)/(1.0+dissipation*dt); }",

    // ambient flow: relax velocity towards a domain-warped multi-scale curl-noise field
    ambient:
      HEAD + NOISE +
      "uniform sampler2D uVelocity; uniform float uTime; uniform float dt; uniform float aspect; uniform float amp; uniform float relax;\n" +
      "float pot(vec2 p, float t){\n" +
      " vec2 q=vec2(snoise(vec3(p*0.55,t*0.05)), snoise(vec3(p*0.55+vec2(5.2,1.3),t*0.05+1.7)));\n" +
      " vec2 r=vec2(snoise(vec3(p*1.1+q*1.4,t*0.08+3.1)), snoise(vec3(p*1.1-q*1.1+vec2(8.3,2.8),t*0.08+9.2)));\n" +
      " return snoise(vec3(p*0.75+r*0.9,t*0.06))*1.0 + snoise(vec3(p*1.7+r*0.6,t*0.11+4.4))*0.35 + snoise(vec3(p*3.4-q,t*0.17+7.7))*0.08; }\n" +
      "void main(){ vec2 p=vec2(vUv.x*aspect,vUv.y)*1.5; float e=0.015;\n" +
      " float a=pot(p+vec2(0.0,e),uTime), b=pot(p-vec2(0.0,e),uTime), c=pot(p+vec2(e,0.0),uTime), d=pot(p-vec2(e,0.0),uTime);\n" +
      " vec2 target=vec2(a-b, -(c-d))/(2.0*e)*amp;\n" +
      " vec2 v=texture(uVelocity,vUv).xy; v+= (target-v)*(1.0-exp(-relax*dt));\n" +
      " o=vec4(v,0.0,1.0); }",

    // colour source: palette colours from a slowly drifting warped noise field
    dyeSource:
      HEAD + NOISE +
      "uniform sampler2D uDye; uniform vec3 pal[5]; uniform float uTime; uniform float dt; uniform float rate; uniform float aspect; uniform float depth;\n" +
      "vec3 palette(float t){ t=clamp(t,0.0,1.0)*4.0; vec3 c=pal[0];\n" +
      " c=mix(c,pal[1],smoothstep(0.0,1.0,t)); c=mix(c,pal[2],smoothstep(1.0,2.0,t));\n" +
      " c=mix(c,pal[3],smoothstep(2.0,3.0,t)); c=mix(c,pal[4],smoothstep(3.0,4.0,t)); return c; }\n" +
      "void main(){ vec2 p=vec2(vUv.x*aspect,vUv.y)*1.25;\n" +
      " vec2 w=vec2(snoise(vec3(p*0.6,uTime*0.035)), snoise(vec3(p*0.6+vec2(9.1,3.3),uTime*0.035+2.0)));\n" +
      " float f=snoise(vec3(p*0.85+w*1.3,uTime*0.045))*0.5+0.5;\n" +
      " float g=snoise(vec3(p*1.2-w*0.8,uTime*0.07+4.0))*0.5+0.5;\n" +
      " float idx=pow(clamp(f*0.9+g*0.15,0.0,1.0),1.35);\n" + // navy/blue most of the time, magenta rarely
      " vec3 target=palette(idx)*mix(1.0,0.55+0.65*smoothstep(0.25,0.95,g),depth);\n" +
      " vec3 d=texture(uDye,vUv).rgb;\n" +
      " vec3 nb=(texture(uDye,vL).rgb+texture(uDye,vR).rgb+texture(uDye,vT).rgb+texture(uDye,vB).rgb)*0.25; d=mix(d,nb,0.22);\n" +
      " d=mix(d,target,1.0-exp(-rate*dt));\n" +
      " o=vec4(d,1.0); }",

    curl:
      HEAD +
      "uniform sampler2D uVelocity;\n" +
      "void main(){ float L=texture(uVelocity,vL).y, R=texture(uVelocity,vR).y, T=texture(uVelocity,vT).x, B=texture(uVelocity,vB).x;\n" +
      " o=vec4(0.5*(R-L-T+B),0.0,0.0,1.0); }",

    vorticity:
      HEAD +
      "uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;\n" +
      "void main(){ float L=texture(uCurl,vL).x, R=texture(uCurl,vR).x, T=texture(uCurl,vT).x, B=texture(uCurl,vB).x, C=texture(uCurl,vUv).x;\n" +
      " vec2 f=0.5*vec2(abs(T)-abs(B), abs(R)-abs(L)); f/=length(f)+1e-4; f*=curl*C; f.y*=-1.0;\n" +
      " vec2 v=texture(uVelocity,vUv).xy+f*dt; o=vec4(clamp(v,-1000.0,1000.0),0.0,1.0); }",

    divergence:
      HEAD +
      "uniform sampler2D uVelocity;\n" +
      "void main(){ float L=texture(uVelocity,vL).x, R=texture(uVelocity,vR).x, T=texture(uVelocity,vT).y, B=texture(uVelocity,vB).y;\n" +
      " vec2 C=texture(uVelocity,vUv).xy;\n" +
      " if(vL.x<0.0) L=-C.x; if(vR.x>1.0) R=-C.x; if(vT.y>1.0) T=-C.y; if(vB.y<0.0) B=-C.y;\n" + // solid walls
      " o=vec4(0.5*(R-L+T-B),0.0,0.0,1.0); }",

    scale:
      HEAD + "uniform sampler2D uTexture; uniform float value; void main(){ o=value*texture(uTexture,vUv); }",

    pressure:
      HEAD +
      "uniform sampler2D uPressure; uniform sampler2D uDivergence;\n" +
      "void main(){ float L=texture(uPressure,vL).x, R=texture(uPressure,vR).x, T=texture(uPressure,vT).x, B=texture(uPressure,vB).x;\n" +
      " float d=texture(uDivergence,vUv).x; o=vec4((L+R+B+T-d)*0.25,0.0,0.0,1.0); }",

    gradient:
      HEAD +
      "uniform sampler2D uPressure; uniform sampler2D uVelocity;\n" +
      "void main(){ float L=texture(uPressure,vL).x, R=texture(uPressure,vR).x, T=texture(uPressure,vT).x, B=texture(uPressure,vB).x;\n" +
      " vec2 v=texture(uVelocity,vUv).xy-vec2(R-L,T-B)*0.5; o=vec4(v,0.0,1.0); }",

    // add a value along the segment p0→p1 with a Gaussian profile (mouse force / heat)
    splat:
      HEAD +
      "uniform sampler2D uTarget; uniform vec2 p0; uniform vec2 p1; uniform vec3 value; uniform float radius; uniform float aspect;\n" +
      "void main(){ vec2 a=vec2(p0.x*aspect,p0.y), b=vec2(p1.x*aspect,p1.y), p=vec2(vUv.x*aspect,vUv.y);\n" +
      " vec2 s=b-a; float L=dot(s,s); float k=L>1e-9?clamp(dot(p-a,s)/L,0.0,1.0):0.0; vec2 d=p-(a+s*k);\n" +
      " float g=exp(-dot(d,d)/radius);\n" +
      " o=texture(uTarget,vUv)+vec4(value*g,0.0); }",

    // heat: diffusion step + Newtonian cooling to ambient
    heat:
      HEAD +
      "uniform sampler2D uTemp; uniform float k; uniform float decay;\n" +
      "void main(){ float C=texture(uTemp,vUv).x, L=texture(uTemp,vL).x, R=texture(uTemp,vR).x, T=texture(uTemp,vT).x, B=texture(uTemp,vB).x;\n" +
      " float t=(C+k*(L+R+T+B-4.0*C))*decay; o=vec4(max(t,0.0),0.0,0.0,1.0); }",
  };

  function displayFS(STOPS) {
    STOPS = STOPS || THERMAL_STOPS;
    var s = "",
      m = "vec3 thermal(float t){ vec3 c=TC0;\n";
    for (var i = 0; i < STOPS.length; i++) {
      var c = hex(STOPS[i][1]);
      s += "const vec3 TC" + i + "=vec3(" + c.map(function (x) { return x.toFixed(4); }).join(",") + ");\n";
      s += "const float TS" + i + "=" + STOPS[i][0].toFixed(3) + ";\n";
      if (i) m += " c=mix(c,TC" + i + ",smoothstep(TS" + (i - 1) + ",TS" + i + ",t));\n";
    }
    m += " return c; }\n";
    return (
      HEAD + s + m +
      "uniform sampler2D uDye; uniform sampler2D uTemp; uniform vec2 dyeTexel; uniform float brightness; uniform float intensity;\n" +
      "uniform float iridescence; uniform float thermalOpacity; uniform float grid; uniform float dpr; uniform vec3 pal[5]; uniform float uTime;\n" +
      "float luma(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }\n" +
      "float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }\n" +
      "void main(){\n" +
      " vec3 c=texture(uDye,vUv).rgb;\n" +
      " float l=luma(c);\n" +
      " float lx=luma(texture(uDye,vUv+vec2(dyeTexel.x,0.0)).rgb)-luma(texture(uDye,vUv-vec2(dyeTexel.x,0.0)).rgb);\n" +
      " float ly=luma(texture(uDye,vUv+vec2(0.0,dyeTexel.y)).rgb)-luma(texture(uDye,vUv-vec2(0.0,dyeTexel.y)).rgb);\n" +
      " vec3 n=normalize(vec3(-lx*6.0*intensity,-ly*6.0*intensity,1.0));\n" + // liquid surface from luminance
      " vec3 Ld=normalize(vec3(-0.35,0.55,0.75));\n" +
      " float diff=clamp(dot(n,Ld),0.0,1.0);\n" +
      " float spec=pow(max(dot(reflect(-Ld,n),vec3(0.0,0.0,1.0)),0.0),28.0);\n" +
      " vec3 col=c*(0.62+0.5*diff);\n" + // soft shading
      " col+=spec*0.10*intensity*mix(vec3(0.7,0.85,1.0),c+0.4,0.5);\n" + // soft internal highlights
      " col+=c*smoothstep(0.15,0.6,l)*0.35*intensity;\n" + // light scattering in luminous regions
      " col*=mix(0.72,1.0,smoothstep(0.02,0.25,l));\n" + // gentle shadow-like regions
      " float ir=(n.x*1.7+n.y*1.3)*3.0+uTime*0.05;\n" +
      " col+=iridescence*0.05*(0.5+0.5*vec3(sin(ir),sin(ir+2.1),sin(ir+4.2)))*smoothstep(0.02,0.2,length(n.xy));\n" +
      " col*=brightness;\n" +
      " float T=texture(uTemp,vUv).x;\n" + // thermal field on top of the liquid
      " float tv=1.0-exp(-1.5*T);\n" +
      " float ta=thermalOpacity*smoothstep(0.015,0.32,tv);\n" +
      " vec3 tc=thermal(tv)*(0.85+0.3*diff);\n" + // heat picks up the liquid's shading
      " col=mix(col,tc,ta)+tc*ta*0.18*smoothstep(0.55,1.0,tv);\n" +
      " vec2 px=gl_FragCoord.xy/dpr;\n" + // fine lab grid
      " vec2 gl=abs(fract(px/40.0-0.5)-0.5)*40.0;\n" +
      " col+=grid*pal[2]*(1.0-smoothstep(0.0,1.0,min(gl.x,gl.y)))*0.35;\n" +
      " vec2 q=vUv-0.5; col*=1.0-0.35*dot(q,q)*1.6;\n" + // vignette
      " col+=(hash(gl_FragCoord.xy+uTime)-0.5)/255.0;\n" + // dithering: no banding
      " o=vec4(col,1.0); }"
    );
  }

  // ---------------------------------------------------------------- GL helpers
  function createGL(canvas) {
    var gl = canvas.getContext("webgl2", { alpha: false, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    if (!gl) return null;
    if (!gl.getExtension("EXT_color_buffer_float")) return null;
    gl.getExtension("OES_texture_float_linear");
    return gl;
  }

  function Program(gl, fsSrc) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error("LiquidFluidBackground shader error: " + log);
      }
      return s;
    }
    var p = gl.createProgram();
    var vs = sh(gl.VERTEX_SHADER, VS),
      fs = sh(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.p = p;
    this.u = {};
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, "");
      this.u[name] = gl.getUniformLocation(p, name.indexOf("pal") === 0 ? "pal" : name);
    }
  }

  function makeTarget(gl, w, h, internal, format, filter) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.HALF_FLOAT, null);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex: tex, fbo: fbo, w: w, h: h, tx: 1 / w, ty: 1 / h };
  }
  function makeDouble(gl, w, h, internal, format, filter) {
    var a = makeTarget(gl, w, h, internal, format, filter),
      b = makeTarget(gl, w, h, internal, format, filter);
    return {
      read: a,
      write: b,
      w: w,
      h: h,
      tx: 1 / w,
      ty: 1 / h,
      swap: function () {
        var t = this.read;
        this.read = this.write;
        this.write = t;
      },
    };
  }
  function freeTarget(gl, t) {
    if (!t) return;
    if (t.read) {
      freeTarget(gl, t.read);
      freeTarget(gl, t.write);
      return;
    }
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fbo);
  }
  function gridSize(res, w, h) {
    var aspect = w / h;
    return aspect >= 1 ? [Math.round(res * aspect), res] : [res, Math.round(res / aspect)];
  }

  // ---------------------------------------------------------------- component
  function LiquidFluidBackground(options) {
    if (!(this instanceof LiquidFluidBackground)) return new LiquidFluidBackground(options);
    this.cfg = assign({}, DEFAULTS, options);
    this.mobile = isMobile();
    if (this.mobile) {
      // lower GPU workload on phones / tablets
      this.cfg.simResolution = Math.min(this.cfg.simResolution, 96);
      this.cfg.dyeResolution = Math.min(this.cfg.dyeResolution, 384);
      this.cfg.pressureIterations = Math.min(this.cfg.pressureIterations, 12);
      this.cfg.maxDPR = Math.min(this.cfg.maxDPR, 1);
    }
    this.quality = 1; // adaptive scale on the output resolution
    this.reduced = this.cfg.respectReducedMotion && global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, down: false, active: false, moved: false, last: 0 };
    this.time = Math.random() * 100; // different flow every visit
    this._frameTimes = [];
    this._mount();
    if (!this.gl) return;
    this._initGL();
    this._listen();
    if (this.reduced) this._renderStill();
    else this.start();
  }

  var P = LiquidFluidBackground.prototype;

  P._mount = function () {
    var cfg = this.cfg,
      host = cfg.container;
    var canvas = document.createElement("canvas");
    canvas.className = "liquid-fluid-background";
    canvas.setAttribute("aria-hidden", "true");
    var st = canvas.style;
    st.position = host ? "absolute" : "fixed";
    st.left = st.top = "0";
    st.width = st.height = "100%";
    st.display = "block";
    st.pointerEvents = "none";
    st.zIndex = String(cfg.zIndex);
    if (host) {
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      host.insertBefore(canvas, host.firstChild);
    } else document.body.insertBefore(canvas, document.body.firstChild);
    this.canvas = canvas;
    this.gl = createGL(canvas);
    if (!this.gl) this._fallback();
  };

  // graceful fallback: a static soft gradient built from the palette
  P._fallback = function () {
    var pal = this.cfg.palette,
      el = this.canvas;
    this.fallback = true;
    if (!this.cfg.fallbackCSS) {
      el.style.display = "none";
      return;
    }
    var g = document.createElement("div");
    g.className = "liquid-fluid-background liquid-fluid-fallback";
    g.setAttribute("aria-hidden", "true");
    g.style.cssText = el.style.cssText;
    g.style.background =
      "radial-gradient(60% 50% at 20% 30%, " + pal[1] + "88, transparent 70%)," +
      "radial-gradient(50% 45% at 80% 25%, " + pal[3] + "66, transparent 70%)," +
      "radial-gradient(55% 50% at 70% 80%, " + pal[2] + "55, transparent 70%)," +
      "radial-gradient(40% 40% at 30% 85%, " + pal[4] + "44, transparent 70%)," +
      pal[0];
    el.parentNode.replaceChild(g, el);
    this.canvas = g;
  };

  P._initGL = function () {
    var gl = this.gl;
    this.prog = {};
    for (var k in FS) this.prog[k] = new Program(gl, FS[k]);
    this.prog.display = new Program(gl, displayFS(this.cfg.thermalStops));
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vao = vao;
    this.vb = vb;
    this._setPaletteUniform(this.cfg.palette);
    this._resize(true);
    this._warm(90); // start with an already-developed flow, not a blank screen
  };

  P._setPaletteUniform = function (pal) {
    var a = new Float32Array(15);
    for (var i = 0; i < 5; i++) {
      var c = hex(pal[Math.min(i, pal.length - 1)]);
      a[i * 3] = c[0];
      a[i * 3 + 1] = c[1];
      a[i * 3 + 2] = c[2];
    }
    this._pal = a;
  };

  P._size = function () {
    var host = this.cfg.container;
    if (host) {
      var r = host.getBoundingClientRect();
      return { w: Math.max(1, r.width), h: Math.max(1, r.height), left: r.left, top: r.top };
    }
    return { w: Math.max(1, global.innerWidth), h: Math.max(1, global.innerHeight), left: 0, top: 0 };
  };

  P._resize = function (force) {
    var gl = this.gl,
      cfg = this.cfg,
      s = this._size();
    this.dpr = Math.min(global.devicePixelRatio || 1, cfg.maxDPR) * this.quality;
    var cw = Math.max(1, Math.round(s.w * this.dpr)),
      ch = Math.max(1, Math.round(s.h * this.dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    var sim = gridSize(cfg.simResolution, s.w, s.h),
      dye = gridSize(cfg.dyeResolution, s.w, s.h),
      tmp = gridSize(Math.round(cfg.dyeResolution / 2), s.w, s.h);
    var key = sim.join("x") + "|" + dye.join("x");
    if (!force && key === this._gridKey) return;
    this._gridKey = key;
    var H = gl.HALF_FLOAT,
      L = gl.LINEAR,
      N = gl.NEAREST;
    var old = { dye: this.dye, velocity: this.velocity, temp: this.temp };
    ["divergence", "curl", "pressure"].forEach(function (k) {
      freeTarget(gl, this[k]);
    }, this);
    this.velocity = makeDouble(gl, sim[0], sim[1], gl.RG16F, gl.RG, L);
    this.divergence = makeTarget(gl, sim[0], sim[1], gl.R16F, gl.RED, N);
    this.curl = makeTarget(gl, sim[0], sim[1], gl.R16F, gl.RED, N);
    this.pressure = makeDouble(gl, sim[0], sim[1], gl.R16F, gl.RED, N);
    this.dye = makeDouble(gl, dye[0], dye[1], gl.RGBA16F, gl.RGBA, L);
    this.temp = makeDouble(gl, tmp[0], tmp[1], gl.R16F, gl.RED, L);
    void H;
    // keep the existing picture when the window is resized
    if (old.dye) {
      this._copy(old.dye.read, this.dye.write);
      this.dye.swap();
      this._copy(old.velocity.read, this.velocity.write);
      this.velocity.swap();
      this._copy(old.temp.read, this.temp.write);
      this.temp.swap();
      freeTarget(gl, old.dye);
      freeTarget(gl, old.velocity);
      freeTarget(gl, old.temp);
    }
  };

  P._copy = function (src, dst) {
    var gl = this.gl,
      p = this.prog.scale;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, dst.tx, dst.ty);
    gl.uniform1i(p.u.uTexture, this._bind(src, 0));
    gl.uniform1f(p.u.value, 1);
    this._blit(dst);
  };

  P._bind = function (target, unit) {
    var gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, target.tex);
    return unit;
  };

  P._blit = function (target) {
    var gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  P._listen = function () {
    var self = this,
      ptr = this.pointer;
    function setPos(cx, cy) {
      var s = self._size();
      var x = (cx - s.left) / s.w,
        y = 1 - (cy - s.top) / s.h;
      if (!ptr.active) {
        ptr.px = x;
        ptr.py = y;
      }
      ptr.x = x;
      ptr.y = y;
      ptr.active = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      ptr.moved = true;
      ptr.last = performance.now();
    }
    this._onPointer = function (e) {
      if (e.pointerType === "touch") return; // touch handled below so scrolling stays native
      setPos(e.clientX, e.clientY);
    };
    this._onTouch = function (e) {
      var t = e.touches && e.touches[0];
      if (t) setPos(t.clientX, t.clientY);
    };
    this._onTouchEnd = function () {
      ptr.active = false;
    };
    this._onLeave = function (e) {
      if (!e.relatedTarget) ptr.active = false;
    };
    this._onResize = function () {
      self._resize(false);
      if (self.reduced) self._renderStill();
    };
    this._onVisibility = function () {
      if (document.hidden) self.stop();
      else if (!self.reduced) self.start();
    };
    this._onLost = function (e) {
      e.preventDefault();
      self.stop();
    };
    this._onRestored = function () {
      self._initGL();
      if (!self.reduced) self.start();
    };
    global.addEventListener("pointermove", this._onPointer, { passive: true });
    global.addEventListener("pointerdown", this._onPointer, { passive: true });
    global.addEventListener("touchstart", this._onTouch, { passive: true });
    global.addEventListener("touchmove", this._onTouch, { passive: true });
    global.addEventListener("touchend", this._onTouchEnd, { passive: true });
    document.addEventListener("mouseout", this._onLeave);
    global.addEventListener("blur", this._onTouchEnd);
    global.addEventListener("resize", this._onResize);
    document.addEventListener("visibilitychange", this._onVisibility);
    this.canvas.addEventListener("webglcontextlost", this._onLost);
    this.canvas.addEventListener("webglcontextrestored", this._onRestored);
  };

  P.start = function () {
    if (this.running || !this.gl || this.fallback) return this;
    this.running = true;
    this._last = performance.now();
    var self = this;
    var loop = function (now) {
      if (!self.running) return;
      self._raf = requestAnimationFrame(loop);
      var dt = Math.min((now - self._last) / 1000, 1 / 30);
      self._last = now;
      self._adapt(dt);
      self.step(dt);
      self.render();
    };
    this._raf = requestAnimationFrame(loop);
    return this;
  };

  P.stop = function () {
    this.running = false;
    cancelAnimationFrame(this._raf);
    return this;
  };

  // adaptive resolution: if frames are consistently slow, render fewer pixels
  P._adapt = function (dt) {
    if (!this.cfg.adaptive) return;
    var f = this._frameTimes;
    f.push(dt);
    if (f.length < 90) return;
    var avg =
      f.reduce(function (a, b) {
        return a + b;
      }, 0) / f.length;
    f.length = 0;
    if (avg > 1 / 40 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality - 0.15);
      if (this.cfg.pressureIterations > 10) this.cfg.pressureIterations -= 4;
      this._resize(false);
    } else if (avg < 1 / 58 && this.quality < 1) {
      this.quality = Math.min(1, this.quality + 0.1);
      this._resize(false);
    }
  };

  P._warm = function (n) {
    for (var i = 0; i < n; i++) this.step(1 / 60, true);
  };

  P._renderStill = function () {
    this._warm(30);
    this.render();
  };

  P.step = function (dt, warm) {
    var gl = this.gl,
      cfg = this.cfg,
      pr = this.prog,
      v = this.velocity;
    var s = this._size(),
      aspect = s.w / s.h;
    this.time += dt * cfg.flowSpeed;
    gl.disable(gl.BLEND);

    // 1. ambient organic flow
    var p = pr.ambient;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    gl.uniform1f(p.u.uTime, this.time);
    gl.uniform1f(p.u.dt, dt);
    gl.uniform1f(p.u.aspect, aspect);
    gl.uniform1f(p.u.amp, 7.5 * cfg.distortion * cfg.flowSpeed * cfg.intensity * (v.h / 128));
    gl.uniform1f(p.u.relax, 0.25 + 1.6 * (1 - cfg.viscosity) * 0.5); // how fast it returns to natural motion
    this._blit(v.write);
    v.swap();

    // 2. pointer: push the liquid along the movement and inject heat along the path
    var ptr = this.pointer;
    if (!warm) {
      var dx = ptr.x - ptr.px,
        dy = ptr.y - ptr.py;
      if (ptr.active && (dx !== 0 || dy !== 0)) {
        var r = cfg.mouseRadius * Math.min(1, aspect) * 0.5;
        var fx = (dx / dt) * v.w * 0.55 * cfg.mouseForce,
          fy = (dy / dt) * v.h * 0.55 * cfg.mouseForce;
        var lim = 60 * v.h / 128 * 8,
          mag = Math.hypot(fx, fy);
        if (mag > lim) {
          fx *= lim / mag;
          fy *= lim / mag;
        }
        this._splat(v, ptr.px, ptr.py, ptr.x, ptr.y, [fx * dt * 6, fy * dt * 6, 0], r * r * 0.6, aspect);
      }
      if (cfg.thermal && ptr.active) {
        var hr = cfg.heatRadius * Math.min(1, aspect);
        var len = Math.hypot((ptr.x - ptr.px) * aspect, ptr.y - ptr.py);
        var spread = 1 + 2 * Math.min(1, len / hr); // a moving source leaves a visible warm trail
        // stationary cursor: heats up gradually; resting too long switches the source off
        var restFade = Math.max(0, 1 - Math.max(0, (performance.now() - ptr.last) / 1000 - 6) / 2);
        this._splat(this.temp, ptr.px, ptr.py, ptr.x, ptr.y, [cfg.heatRate * 2.4 * dt * spread * restFade, 0, 0], hr * hr * 0.6, aspect);
      }
      ptr.px = ptr.x;
      ptr.py = ptr.y;
    }

    // 3. vorticity confinement: keeps small swirls alive
    p = pr.curl;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    this._blit(this.curl);
    p = pr.vorticity;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    gl.uniform1i(p.u.uCurl, this._bind(this.curl, 1));
    gl.uniform1f(p.u.curl, cfg.vorticity * cfg.intensity);
    gl.uniform1f(p.u.dt, dt);
    this._blit(v.write);
    v.swap();

    // 4. pressure projection: incompressible flow
    p = pr.divergence;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    this._blit(this.divergence);
    p = pr.scale;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uTexture, this._bind(this.pressure.read, 0));
    gl.uniform1f(p.u.value, 0.8); // warm start from the previous pressure
    this._blit(this.pressure.write);
    this.pressure.swap();
    p = pr.pressure;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uDivergence, this._bind(this.divergence, 1));
    for (var i = 0; i < cfg.pressureIterations; i++) {
      gl.uniform1i(p.u.uPressure, this._bind(this.pressure.read, 0));
      this._blit(this.pressure.write);
      this.pressure.swap();
    }
    p = pr.gradient;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform1i(p.u.uPressure, this._bind(this.pressure.read, 0));
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 1));
    this._blit(v.write);
    v.swap();

    // 5. advect velocity (viscosity → velocity dissipation)
    p = pr.advect;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, v.tx, v.ty);
    gl.uniform2f(p.u.velTexel, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    gl.uniform1i(p.u.uSource, this._bind(v.read, 0));
    gl.uniform1f(p.u.dt, dt);
    gl.uniform1f(p.u.dissipation, 0.1 + cfg.viscosity * 0.8);
    this._blit(v.write);
    v.swap();

    // 6. colour: inject palette colours, then advect them with the flow
    var d = this.dye;
    p = pr.dyeSource;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, d.tx, d.ty);
    gl.uniform1i(p.u.uDye, this._bind(d.read, 0));
    gl.uniform3fv(p.u.pal, this._pal);
    gl.uniform1f(p.u.uTime, this.time);
    gl.uniform1f(p.u.dt, dt);
    gl.uniform1f(p.u.rate, cfg.colorBlend);
    gl.uniform1f(p.u.aspect, aspect);
    gl.uniform1f(p.u.depth, cfg.depth);
    this._blit(d.write);
    d.swap();
    p = pr.advect;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, d.tx, d.ty);
    gl.uniform2f(p.u.velTexel, v.tx, v.ty);
    gl.uniform1i(p.u.uVelocity, this._bind(v.read, 0));
    gl.uniform1i(p.u.uSource, this._bind(d.read, 1));
    gl.uniform1f(p.u.dt, dt);
    gl.uniform1f(p.u.dissipation, cfg.dissipation);
    this._blit(d.write);
    d.swap();

    // 7. temperature: carried by the same flow, diffuses and cools to ambient
    if (cfg.thermal) {
      var T = this.temp;
      gl.uniform1i(p.u.uSource, this._bind(T.read, 1));
      gl.uniform2f(p.u.texelSize, T.tx, T.ty);
      gl.uniform1f(p.u.dissipation, 0);
      this._blit(T.write);
      T.swap();
      p = pr.heat;
      gl.useProgram(p.p);
      gl.uniform2f(p.u.texelSize, T.tx, T.ty);
      var k = 0.05 + 0.2 * Math.max(0, Math.min(1, cfg.thermalDiffusion)); // explicit, stable (≤ 0.25)
      var decay = Math.exp(-dt / Math.max(0.2, cfg.coolingTime / 2.5));
      for (var j = 0; j < 2; j++) {
        gl.uniform1i(p.u.uTemp, this._bind(T.read, 0));
        gl.uniform1f(p.u.k, k);
        gl.uniform1f(p.u.decay, j === 0 ? decay : 1);
        this._blit(T.write);
        T.swap();
      }
    }
  };

  P._splat = function (target, x0, y0, x1, y1, value, radius, aspect) {
    var gl = this.gl,
      p = this.prog.splat;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, target.tx, target.ty);
    gl.uniform1i(p.u.uTarget, this._bind(target.read, 0));
    gl.uniform2f(p.u.p0, x0, y0);
    gl.uniform2f(p.u.p1, x1, y1);
    gl.uniform3f(p.u.value, value[0], value[1], value[2]);
    gl.uniform1f(p.u.radius, Math.max(1e-6, radius));
    gl.uniform1f(p.u.aspect, aspect);
    this._blit(target.write);
    target.swap();
  };

  P.render = function () {
    var gl = this.gl,
      cfg = this.cfg,
      p = this.prog.display;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.texelSize, 1 / this.canvas.width, 1 / this.canvas.height);
    gl.uniform1i(p.u.uDye, this._bind(this.dye.read, 0));
    gl.uniform1i(p.u.uTemp, this._bind(this.temp.read, 1));
    gl.uniform2f(p.u.dyeTexel, this.dye.tx, this.dye.ty);
    gl.uniform1f(p.u.brightness, cfg.brightness);
    gl.uniform1f(p.u.intensity, cfg.intensity);
    gl.uniform1f(p.u.iridescence, cfg.iridescence);
    gl.uniform1f(p.u.thermalOpacity, cfg.thermal ? cfg.thermalOpacity : 0);
    gl.uniform1f(p.u.grid, cfg.grid);
    gl.uniform1f(p.u.dpr, this.dpr);
    gl.uniform1f(p.u.uTime, this.time);
    if (p.u.pal) gl.uniform3fv(p.u.pal, this._pal);
    this._blit(null);
  };

  // ---------------------------------------------------------------- public API
  P.update = function (partial) {
    var oldRes = this.cfg.simResolution + "|" + this.cfg.dyeResolution;
    assign(this.cfg, partial);
    if (partial && partial.palette) this._setPaletteUniform(partial.palette);
    if (this.canvas) this.canvas.style.zIndex = String(this.cfg.zIndex);
    if (this.gl && oldRes !== this.cfg.simResolution + "|" + this.cfg.dyeResolution) this._resize(true);
    if (this.reduced && this.gl) this.render();
    return this;
  };

  P.setPalette = function (palette) {
    return this.update({ palette: palette });
  };

  // read the hottest temperature (testing / debugging only; slow)
  P.maxTemperature = function () {
    var gl = this.gl,
      T = this.temp.read;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
    var px = new Float32Array(T.w * T.h * 4);
    gl.readPixels(0, 0, T.w, T.h, gl.RGBA, gl.FLOAT, px);
    var m = 0;
    for (var i = 0; i < px.length; i += 4) if (px[i] > m) m = px[i];
    return m;
  };

  P.destroy = function () {
    this.stop();
    global.removeEventListener("pointermove", this._onPointer);
    global.removeEventListener("pointerdown", this._onPointer);
    global.removeEventListener("touchstart", this._onTouch);
    global.removeEventListener("touchmove", this._onTouch);
    global.removeEventListener("touchend", this._onTouchEnd);
    document.removeEventListener("mouseout", this._onLeave);
    global.removeEventListener("blur", this._onTouchEnd);
    global.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    var gl = this.gl;
    if (gl) {
      ["velocity", "dye", "temp", "pressure", "divergence", "curl"].forEach(function (k) {
        freeTarget(gl, this[k]);
      }, this);
      for (var k in this.prog) gl.deleteProgram(this.prog[k].p);
      gl.deleteBuffer(this.vb);
      gl.deleteVertexArray(this.vao);
      var ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    }
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    if (LiquidFluidBackground.instance === this) LiquidFluidBackground.instance = null;
  };

  LiquidFluidBackground.defaults = DEFAULTS;
  LiquidFluidBackground.instance = null;
  global.LiquidFluidBackground = LiquidFluidBackground;

  if (global.LIQUID_FLUID_AUTO !== false) {
    var boot = function () {
      if (global.LIQUID_FLUID_AUTO === false || LiquidFluidBackground.instance) return;
      try {
        LiquidFluidBackground.instance = new LiquidFluidBackground(global.LIQUID_FLUID_CONFIG || {});
      } catch (e) {
        if (global.console) console.warn(e);
      }
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(window);
