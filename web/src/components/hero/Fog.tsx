"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

// Domain-warped fbm fog: green-black base, deep teal clouds, faint brass glow.
const FRAG = `precision highp float;
uniform vec2 r;uniform float t;uniform vec2 m;uniform vec3 tint;uniform vec3 glow;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 R=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){v+=a*n(p);p=R*p*2.02;a*=.5;}return v;}
void main(){
vec2 uv=gl_FragCoord.xy/r;vec2 p=uv*vec2(r.x/r.y,1.)*1.6;
float T=t*.045;
vec2 q=vec2(fbm(p+vec2(0.,T)),fbm(p+vec2(5.2,1.3)-T));
vec2 w=vec2(fbm(p+3.5*q+vec2(1.7,9.2)+T*1.3+m*.25),fbm(p+3.5*q+vec2(8.3,2.8)-T));
float f=fbm(p+3.*w);
vec3 base=vec3(.027,.039,.035);
vec3 teal=tint;
vec3 deep=vec3(.035,.10,.15);
vec3 brass=glow;
vec3 c=mix(base,teal,smoothstep(.35,.85,f));
c=mix(c,deep,clamp(length(q)*.55-.2,0.,1.)*.8);
c+=brass*pow(max(f-.62,0.),2.)*1.6*smoothstep(.3,.9,w.y);
c*=1.-smoothstep(.45,1.15,length(uv-.5));
c+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.035;
float s=.97+.03*sin(gl_FragCoord.y*1.6);
gl_FragColor=vec4(c*s,1.);
}`;

/** Per-section fog colors: cloud tint + glow. */
export const TONES = {
  hero: { t: [0.055, 0.19, 0.18], g: [0.86, 0.77, 0.54] },
  brass: { t: [0.17, 0.14, 0.07], g: [0.95, 0.8, 0.5] },
  night: { t: [0.04, 0.09, 0.2], g: [0.55, 0.7, 0.95] },
  proof: { t: [0.05, 0.19, 0.11], g: [0.45, 0.85, 0.6] },
  ember: { t: [0.2, 0.08, 0.05], g: [0.95, 0.6, 0.4] },
  ink: { t: [0.06, 0.08, 0.075], g: [0.6, 0.6, 0.55] },
} as const;

export function Fog({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, "r");
    const uT = gl.getUniformLocation(pr, "t");
    const uM = gl.getUniformLocation(pr, "m");
    const uTint = gl.getUniformLocation(pr, "tint");
    const uGlow = gl.getUniformLocation(pr, "glow");
    const tone: { t: number[]; g: number[]; tt: number[]; tg: number[] } = { t: [...TONES.hero.t], g: [...TONES.hero.g], tt: [...TONES.hero.t], tg: [...TONES.hero.g] };
    const onTone = (e: Event) => {
      const k = (e as CustomEvent<string>).detail as keyof typeof TONES;
      if (TONES[k]) {
        tone.tt = [...TONES[k].t];
        tone.tg = [...TONES[k].g];
      }
    };
    window.addEventListener("fogtone", onTone);

    const SCALE = 0.5; // fog is soft: render at half resolution
    const resize = () => {
      const w = Math.max(1, Math.floor(cv.clientWidth * SCALE));
      const hh = Math.max(1, Math.floor(cv.clientHeight * SCALE));
      cv.width = w;
      cv.height = hh;
      gl.viewport(0, 0, w, hh);
      gl.uniform2f(uR, w, hh);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      mouse.tx = e.clientX / window.innerWidth - 0.5;
      mouse.ty = 0.5 - e.clientY / window.innerHeight;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(cv);
    const t0 = performance.now();
    const frame = (now: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      for (let i = 0; i < 3; i++) {
        tone.t[i] += (tone.tt[i] - tone.t[i]) * 0.03;
        tone.g[i] += (tone.tg[i] - tone.g[i]) * 0.03;
      }
      if (visible) {
        gl.uniform3f(uTint, tone.t[0], tone.t[1], tone.t[2]);
        gl.uniform3f(uGlow, tone.g[0], tone.g[1], tone.g[2]);
        gl.uniform1f(uT, still ? 12 : (now - t0) / 1000 + 12);
        gl.uniform2f(uM, mouse.x, mouse.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("fogtone", onTone);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}
