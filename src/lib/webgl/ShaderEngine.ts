import { POST, STYLE_COUNT, VERT, fragFor } from './shader';

export const LOOP_SECONDS = 6;
export const LOOP_FPS = 60;
const TAU = Math.PI * 2;
const FRAMES_PER_LOOP = LOOP_SECONDS * LOOP_FPS;

export type EngineParams = {
  style: number;
  scale: number;
  speed: number;
  distortion: number;
  grain: number;
  contrast: number;
  twist: number;
  pixel: number;
  levels: number;
  hue: number;
  hybridMix: number;
  fold: number;
  spin: number;
  mapping: number;
  cycle: number;
  hybrid: number;
  colors: number[]; // 4 × rgb, 0..1
  seed: [number, number];
};

export type FrameStats = {
  /** GPU time per frame in ms, or null when the browser exposes no GPU timer. */
  gpuMs: number | null;
  fps: number;
  width: number;
  height: number;
};

// Packed spring channels: continuous knobs, then 12 colour channels, then 2 seed offsets.
const KNOBS = ['scale', 'speed', 'distortion', 'grain', 'contrast', 'twist', 'pixel', 'levels', 'hue', 'hybridMix'] as const;
const K = KNOBS.length;
const N = K + 12 + 2;
const SPEED = 1;

const UNIFORMS = [
  'u_resolution', 'u_loopPhase', 'u_frame', 'u_scale', 'u_speed', 'u_distortion', 'u_grain', 'u_contrast', 'u_colors', 'u_seed',
  'u_twist', 'u_pixel', 'u_levels', 'u_hue', 'u_fold', 'u_spin', 'u_mapping', 'u_cycle', 'u_weight', 'u_mix',
] as const;
type Uniform = (typeof UNIFORMS)[number];
type Prog = { prog: WebGLProgram; loc: Record<Uniform, WebGLUniformLocation | null> };

// Styles compiled up front (one at a time); the rest compile the first time they're picked.
const PRELOAD = 3;
/** Compile-cache key of the post pass. */
const POST_KEY = -1;

/** Starts compiling; status is read later, so with KHR_parallel_shader_compile this never blocks. */
function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
}

export class ShaderEngine {
  private gl: WebGL2RenderingContext;
  /** Ready programs: one per style, plus the post pass under POST_KEY. A style compiles once. */
  private progs = new Map<number, Prog>();
  private compiling = new Map<number, { prog: WebGLProgram; frames: number }>();
  /** Styles to warm up in the background, one per compile so no single stall is long. */
  private queue: number[] = [];
  /** Targets that need a style still compiling; applied once it is ready. */
  private deferred: EngineParams | null = null;
  private parallel: { COMPLETION_STATUS_KHR: GLenum } | null = null;
  // Styles are summed into this buffer (float when the GPU allows), then the post pass reads it.
  private fbo: WebGLFramebuffer | null = null;
  private tex: WebGLTexture | null = null;
  private texSize = '';
  private floatTex = false;
  private timer: { TIME_ELAPSED_EXT: GLenum; GPU_DISJOINT_EXT: GLenum } | null = null;
  private query: WebGLQuery | null = null;
  private lost = false;
  private destroyed = false;
  private exporting = false;

  // Critically damped springs (k, c = 2√k), semi-implicit Euler.
  private x = new Float64Array(N);
  private v = new Float64Array(N);
  private t = new Float64Array(N);
  private discrete = { fold: 0, spin: 0, mapping: 0, cycle: 0, hybrid: 0 };
  private styleA = 0;
  private styleB = 0;
  private mix = 0;
  private mixV = 0;
  private initialized = false;

  private time = 0;
  private last = 0;
  private raf = 0;
  private dirty = true;
  private colorsBuf = new Float32Array(12);

  private statT = 0;
  private frames = 0; // drawn frames, for fps
  private statFrames = 0; // GPU samples, for the average
  private statMs = 0;
  private gpuMs: number | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private onStats?: (s: FrameStats) => void,
    /** Called with true when the GPU drops the context and false once it is rebuilt. */
    private onContextLost?: (lost: boolean) => void,
    /** Called with the style being compiled (null when done), plus a message if it failed. */
    private onLoading?: (style: number | null, error?: string) => void,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.init();
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** Extensions + programs. Runs again after a context restore (all GL objects are gone by then). */
  private init() {
    const gl = this.gl;
    // Exposed on few setups; without it the HUD says "GPU timer n/a" instead of passing off CPU time.
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.floatTex = !!gl.getExtension('EXT_color_buffer_float');
    this.query = null;
    this.fbo = this.tex = null;
    this.texSize = '';
    const had = [...this.progs.keys()].filter((k) => k !== POST_KEY);
    this.progs.clear();
    this.compiling.clear();
    this.dirty = true;
    this.build(POST_KEY);
    // After a restore: what's on screen first, the rest of what was loaded in the background.
    const shown = [this.styleA, this.styleB, this.discrete.hybrid].filter((s) => had.includes(s));
    shown.forEach((s) => this.build(s));
    this.queue = had.filter((s) => !shown.includes(s));
  }

  /** Start compiling one program in the background; poll() collects it. */
  private build(key: number) {
    if (this.progs.has(key) || this.compiling.has(key)) return;
    const gl = this.gl;
    const prog = gl.createProgram()!;
    for (const sh of [compile(gl, gl.VERTEX_SHADER, VERT), compile(gl, gl.FRAGMENT_SHADER, key === POST_KEY ? POST : fragFor(key))]) {
      gl.attachShader(prog, sh);
      gl.deleteShader(sh); // freed with the program; info logs stay readable while attached
    }
    gl.linkProgram(prog);
    this.compiling.set(key, { prog, frames: 0 });
  }

  private poll() {
    const gl = this.gl;
    for (const [key, c] of this.compiling) {
      // Without the parallel extension the status read blocks, so give the loading overlay two frames to paint first.
      if (this.parallel ? !gl.getProgramParameter(c.prog, this.parallel.COMPLETION_STATUS_KHR) : c.frames++ < 2) continue;
      this.compiling.delete(key);
      if (!gl.getProgramParameter(c.prog, gl.LINK_STATUS)) {
        const log = gl.getAttachedShaders(c.prog)?.map((sh) => gl.getShaderInfoLog(sh)).join('\n') || gl.getProgramInfoLog(c.prog);
        gl.deleteProgram(c.prog);
        this.deferred = null;
        this.onLoading?.(null, log || 'Shader failed to compile.');
        continue;
      }
      const loc = {} as Prog['loc'];
      for (const u of UNIFORMS) loc[u] = gl.getUniformLocation(c.prog, u);
      this.progs.set(key, { prog: c.prog, loc });
      this.dirty = true;
    }
    const d = this.deferred;
    if (d && this.missing(d) === undefined) {
      this.deferred = null;
      this.setTargets(d);
      this.onLoading?.(null);
    }
    // Warm-up runs only while nothing the user asked for is compiling.
    if (!this.compiling.size && !this.deferred && this.queue.length) this.build(this.queue.shift()!);
  }

  /** First style (or the post pass) these targets need that isn't ready yet. */
  private needs(p: EngineParams) {
    return [POST_KEY, p.style, ...(p.hybridMix > 0 || this.x[K - 1] > 1e-3 ? [p.hybrid] : [])];
  }

  private missing(p: EngineParams) {
    return this.needs(p).find((s) => !this.progs.has(s));
  }

  /** Largest square drawing buffer this GPU accepts (for 4K export). */
  get maxSize(): number {
    const gl = this.gl;
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
    return Math.min(vp[0], vp[1], gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number);
  }

  setTargets(p: EngineParams) {
    const miss = this.missing(p);
    if (miss !== undefined) {
      // Keep showing the current look until the new style has compiled.
      const first = !this.deferred && !this.initialized;
      this.deferred = p;
      for (const s of this.needs(p)) this.build(s); // no-op for ready or compiling ones
      if (first) for (let i = 0; this.queue.length + 1 < PRELOAD && i < STYLE_COUNT; i++) if (i !== p.style) this.queue.push(i);
      this.onLoading?.(miss === POST_KEY ? p.style : miss);
      this.start();
      return;
    }
    const t = this.t;
    KNOBS.forEach((k, i) => (t[i] = p[k]));
    for (let i = 0; i < 12; i++) t[K + i] = p.colors[i];
    t[K + 12] = p.seed[0];
    t[K + 13] = p.seed[1];
    this.discrete = { fold: p.fold, spin: p.spin, mapping: p.mapping, cycle: p.cycle, hybrid: p.hybrid };

    if (!this.initialized) {
      this.initialized = true;
      this.styleA = this.styleB = p.style;
      this.snap();
    } else if (p.style !== this.styleB) {
      if (this.styleA === this.styleB) {
        this.styleB = p.style; // start a fresh morph A -> B
      } else if (p.style === this.styleA) {
        [this.styleA, this.styleB] = [this.styleB, this.styleA]; // reverse mid-morph, no pop
        this.mix = 1 - this.mix;
        this.mixV = -this.mixV;
      } else if (this.mix < 0.5) {
        this.styleB = p.style; // retarget the less-visible side
      } else {
        this.styleA = this.styleB;
        this.styleB = p.style;
        this.mix = 1 - this.mix;
        this.mixV = 0;
      }
    }
    this.dirty = true;
  }

  setSize(w: number, h: number) {
    if (this.exporting || (this.canvas.width === w && this.canvas.height === h)) return;
    this.canvas.width = Math.max(1, w);
    this.canvas.height = Math.max(1, h);
    this.dirty = true;
  }

  start() {
    if (this.raf || document.hidden || this.lost || this.exporting || this.destroyed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    document.removeEventListener('visibilitychange', this.onVisibility);
    // No loseContext(): the canvas hands the same context back on remount (StrictMode), dead.
  }

  /**
   * Render one frame at w×h (e.g. 4K) and hand the canvas to `copy` in the same task, then restore.
   * `copy` gets the size the browser actually allocated, which can be smaller than asked for.
   */
  renderAt(w: number, h: number, copy: (canvas: HTMLCanvasElement, w: number, h: number) => void) {
    this.assertUsable();
    this.snap();
    const { width, height } = this.canvas;
    this.canvas.width = w;
    this.canvas.height = h;
    try {
      this.draw(this.phase(), this.frame());
      copy(this.canvas, this.gl.drawingBufferWidth, this.gl.drawingBufferHeight);
    } finally {
      this.canvas.width = width;
      this.canvas.height = height;
      this.draw(this.phase(), this.frame()); // avoid a blank preview frame after the resize
    }
  }

  /**
   * Offline loop render: frame i is drawn at phase 2π·i/360, so the file is frame-exact and
   * deterministic however slow the GPU or encoder is, and the tab may be hidden meanwhile.
   * Frame 360 would equal frame 0, so it is never drawn: the loop wraps without a duplicate.
   */
  async renderLoop(w: number, h: number, onFrame: (canvas: HTMLCanvasElement, i: number, total: number) => Promise<void>) {
    this.assertUsable();
    this.snap();
    this.stop();
    this.exporting = true;
    const restore: [number, number] = [this.canvas.width, this.canvas.height];
    this.canvas.width = w;
    this.canvas.height = h;
    try {
      for (let i = 0; i < FRAMES_PER_LOOP; i++) {
        this.assertUsable();
        this.draw((TAU * i) / FRAMES_PER_LOOP, i);
        await onFrame(this.canvas, i, FRAMES_PER_LOOP);
      }
    } finally {
      [this.canvas.width, this.canvas.height] = restore;
      this.exporting = false;
      this.dirty = true;
      this.start();
    }
  }

  private assertUsable() {
    if (this.destroyed) throw new Error('Export cancelled.');
    if (this.deferred) throw new Error('A style is still loading. Try again in a moment.');
    if (this.lost) throw new Error('The GPU reset during export. Try again.');
  }

  private onLost = (e: Event) => {
    e.preventDefault(); // required, or the browser never fires webglcontextrestored
    this.lost = true;
    this.stop();
    this.onContextLost?.(true);
  };

  private onRestored = () => {
    this.lost = false;
    this.init();
    this.snap();
    this.onContextLost?.(false);
    this.start();
  };

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  private phase() {
    return TAU * ((this.time % LOOP_SECONDS) / LOOP_SECONDS);
  }

  private frame() {
    return Math.floor(this.time * LOOP_FPS) % FRAMES_PER_LOOP;
  }

  private snap() {
    this.x.set(this.t);
    this.v.fill(0);
    if (this.styleA !== this.styleB) this.styleA = this.styleB;
    this.mix = 0;
    this.mixV = 0;
  }

  /** Returns true while anything is still moving. */
  private stepSprings(dt: number) {
    const k = 120, c = 2 * Math.sqrt(k);
    let moving = false;
    for (let i = 0; i < N; i++) {
      const d = this.x[i] - this.t[i];
      if (Math.abs(d) < 1e-5 && Math.abs(this.v[i]) < 1e-5) {
        this.x[i] = this.t[i];
        this.v[i] = 0;
        continue;
      }
      this.v[i] += (-k * d - c * this.v[i]) * dt;
      this.x[i] += this.v[i] * dt;
      moving = true;
    }
    if (this.styleA !== this.styleB) {
      const km = 60, cm = 2 * Math.sqrt(km);
      this.mixV += (-km * (this.mix - 1) - cm * this.mixV) * dt;
      this.mix += this.mixV * dt;
      if (this.mix > 0.999 && Math.abs(this.mixV) < 1e-3) {
        this.styleA = this.styleB;
        this.mix = 0;
        this.mixV = 0;
      }
      moving = true;
    }
    return moving;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 1 / 30);
    this.last = now;
    this.poll();
    if (!this.initialized) return;

    const moving = this.stepSprings(dt);
    // Spin and hue cycles animate even at zero flow speed.
    const animating = this.x[SPEED] > 1e-4 || this.discrete.spin !== 0 || this.discrete.cycle !== 0;
    if (animating) this.time += dt;
    if (!moving && !animating && !this.dirty) {
      // Static poster: skip GPU work entirely and tell the HUD we're idle.
      if (this.statT) this.onStats?.({ gpuMs: this.gpuMs, fps: 0, width: this.canvas.width, height: this.canvas.height });
      this.statT = this.frames = this.statFrames = this.statMs = 0;
      return;
    }
    this.dirty = false;

    this.draw(this.phase(), this.frame());
    this.report(now);
  };

  /** (Re)allocate the blend buffer to match the drawing buffer. */
  private target(w: number, h: number) {
    const gl = this.gl, size = `${w}x${h}`;
    if (this.texSize === size) return;
    this.tex ??= gl.createTexture();
    this.fbo ??= gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.floatTex ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.floatTex ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    this.texSize = size;
  }

  private draw(phase: number, frame: number) {
    const gl = this.gl, x = this.x, d = this.discrete, post = this.progs.get(POST_KEY);
    if (!post) return;
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    this.target(W, H);
    for (let i = 0; i < 12; i++) this.colorsBuf[i] = x[K + i];

    // mix(mix(A, B, m), H, hm) as one weight per style.
    const m = this.styleA === this.styleB ? 0 : Math.min(Math.max(this.mix, 0), 1);
    const hm = Math.min(Math.max(x[9], 0), 1);
    const weights = new Map<number, number>();
    const add = (s: number, w: number) => w > 0.001 && weights.set(s, (weights.get(s) ?? 0) + w);
    add(this.styleA, (1 - m) * (1 - hm));
    add(this.styleB, m * (1 - hm));
    add(d.hybrid, hm);

    const ext = this.timer;
    const timing = ext && !this.query && !this.exporting;
    if (timing) {
      this.query = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query!);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const [s, w] of weights) {
      const p = this.progs.get(s);
      if (!p) continue;
      const l = p.loc;
      gl.useProgram(p.prog);
      gl.uniform2f(l.u_resolution, W, H);
      gl.uniform1f(l.u_loopPhase, phase);
      gl.uniform1f(l.u_scale, x[0]);
      gl.uniform1f(l.u_speed, Math.max(x[1], 0));
      gl.uniform1f(l.u_distortion, x[2]);
      gl.uniform1f(l.u_contrast, x[4]);
      gl.uniform1f(l.u_twist, x[5]);
      gl.uniform1f(l.u_pixel, Math.max(x[6], 0));
      gl.uniform1f(l.u_fold, d.fold);
      gl.uniform1f(l.u_spin, d.spin);
      gl.uniform1i(l.u_mapping, d.mapping);
      gl.uniform3fv(l.u_colors, this.colorsBuf);
      gl.uniform2f(l.u_seed, x[K + 12], x[K + 13]);
      gl.uniform1f(l.u_weight, w);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const l = post.loc;
    gl.useProgram(post.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(l.u_mix, 0);
    gl.uniform2f(l.u_resolution, W, H);
    gl.uniform1f(l.u_loopPhase, phase);
    gl.uniform1i(l.u_frame, frame);
    gl.uniform1f(l.u_grain, Math.max(x[3], 0));
    gl.uniform1f(l.u_levels, Math.max(x[7], 0));
    gl.uniform1f(l.u_hue, x[8]);
    gl.uniform1f(l.u_cycle, d.cycle);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (timing) gl.endQuery(ext.TIME_ELAPSED_EXT);
  }

  private report(now: number) {
    const gl = this.gl, ext = this.timer, q = this.query;
    if (ext && q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
      // Results arrive a few frames late; discard them if the GPU timer was disjoint.
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        const ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
        this.statMs += ms;
        this.statFrames++;
        this.gpuMs = ms;
      }
      gl.deleteQuery(q);
      this.query = null;
    }
    if (!this.statT) this.statT = now;
    this.frames++;
    const elapsed = now - this.statT;
    if (elapsed >= 250) {
      this.onStats?.({
        gpuMs: this.statFrames ? this.statMs / this.statFrames : this.gpuMs,
        fps: Math.round((this.frames * 1000) / elapsed),
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
      });
      this.statT = now;
      this.frames = 0;
      this.statFrames = 0;
      this.statMs = 0;
    }
  }

}
