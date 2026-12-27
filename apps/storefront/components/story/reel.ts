/** Picture memory on the graphics chip, shared by all strips of the same size, so nothing has to be made anew while scrolling. */
export class Pool {
  private free = new Map<string, WebGLTexture[]>(); private made = new Map<string, number>();
  constructor(private gl: WebGL2RenderingContext) {}
  take(w: number, h: number, most: number): WebGLTexture | null {
    const k = `${w}x${h}`, t = this.free.get(k)?.pop(); if (t) return t; const n = this.made.get(k) ?? 0; if (n >= most) return null; this.made.set(k, n + 1);
    const gl = this.gl, x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); return x;
  }
  give(w: number, h: number, t: WebGLTexture) { const k = `${w}x${h}`; this.free.set(k, [...(this.free.get(k) ?? []), t]); }
}

/**
 * A strip of film that can be stopped at any picture and played both ways. The file is H.264 with a complete
 * picture every few frames (see 3d/src/7_web.py). The graphics chip unpacks it; the pictures around the current
 * one are kept ready as textures, so moving to the next one costs nothing.
 */
export class Reel {
  count = 0; width = 0; height = 0;
  /** At speed only every second or fourth picture is copied to the graphics chip: the copy is the slow part, unpacking is not. */
  stride = 1;
  private at: number[] = []; private size: number[] = []; private key: number[] = []; // start, length, and the complete picture before it
  private data: Uint8Array<ArrayBuffer> = new Uint8Array(0); private got = 0; private body = 0;
  private decoder: VideoDecoder | null = null; private config: VideoDecoderConfig | null = null; private cursor = -1; private flying = new Set<number>(); private sent = 0; // sent to the decoder, not back yet
  private ready = new Map<number, WebGLTexture>();
  private lo = 0; private hi = 0; private now = 0; private dead = false;

  constructor(private gl: WebGL2RenderingContext, private pool: Pool, readonly url: string, private room = 14, private loop = false) {}

  /** Downloads the strip; it can be used as soon as the first pictures are here. */
  async load(progress?: (share: number) => void): Promise<void> {
    const res = await fetch(this.url); if (!res.ok || !res.body) throw new Error(`film ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0, reader = res.body.getReader();
    let buf = new Uint8Array(Math.max(total, 1 << 20));
    for (;;) {
      const { done, value } = await reader.read(); if (this.dead) { void reader.cancel(); return; } if (done) break;
      if (this.got + value.length > buf.length) { const more = new Uint8Array(Math.max(buf.length * 2, this.got + value.length)); more.set(buf); buf = more; }
      buf.set(value, this.got); this.got += value.length; this.data = buf;
      if (!this.count) await this.open();
      if (total) progress?.(this.got / total);
    }
    progress?.(1);
  }
  private async open() {
    const v = new DataView(this.data.buffer), n = this.got >= 4 ? v.getUint32(0, true) : 0; if (!n || this.got < 4 + n) return;
    const head = JSON.parse(new TextDecoder().decode(this.data.subarray(4, 4 + n))) as { codec: string; w: number; h: number; sizes: number[]; keys: number[] };
    this.body = 4 + n; let p = this.body, k = 0; const keys = new Set(head.keys);
    head.sizes.forEach((s, i) => { if (keys.has(i)) k = i; this.at.push(p); this.size.push(s); this.key.push(k); p += s; });
    this.width = head.w; this.height = head.h;
    const base: VideoDecoderConfig = { codec: head.codec, codedWidth: head.w, codedHeight: head.h, optimizeForLatency: true };
    const quick = { ...base, hardwareAcceleration: 'prefer-hardware' as const };
    this.config = (await VideoDecoder.isConfigSupported(quick).catch(() => null))?.supported ? quick : base; if (this.dead) return;
    this.start(); this.count = head.sizes.length;
  }
  private start() {
    this.decoder = new VideoDecoder({ output: (f) => this.take(f), error: () => { this.decoder = null; this.cursor = -1; if (!this.dead) setTimeout(() => !this.dead && !this.decoder && this.start(), 50); } });
    this.decoder.configure(this.config!); this.cursor = -1; this.flying.clear();
  }
  private wrap(i: number) { return this.loop ? ((i % this.count) + this.count) % this.count : i; }
  private far(i: number) { const d = Math.abs(i - this.now); return this.loop ? Math.min(d, this.count - d) : d; }
  private wanted(i: number) { return this.loop ? this.far(i) <= Math.max(this.hi - this.now, this.now - this.lo) : i >= this.lo && i <= this.hi; }

  private take(f: VideoFrame) {
    const i = f.timestamp, gl = this.gl; this.flying.delete(i);
    if (this.dead || i % this.stride || this.ready.has(i) || !this.wanted(i)) { f.close(); return; }
    let t = this.ready.size < this.room ? this.pool.take(this.width, this.height, this.room + 4) : null;
    if (!t) { let worst = -1; for (const j of this.ready.keys()) if (worst < 0 || this.far(j) > this.far(worst)) worst = j; if (worst < 0 || this.far(worst) <= this.far(i)) { f.close(); return; } t = this.ready.get(worst)!; this.ready.delete(worst); }
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, f); f.close(); this.ready.set(i, t); this.onPicture?.();
  }
  /** Called when a new picture is ready. */
  onPicture?: () => void;

  /** Prepares the pictures around `i`; `way` is the direction of movement, `speed` how many pictures pass per drawn frame. */
  aim(i: number, way: number, speed = 0) {
    if (!this.count || !this.decoder) return; i = Math.max(0, Math.min(this.count - 1, i)); this.now = i; this.stride = speed < 1.3 ? 1 : speed < 2.7 ? 2 : 4;
    // some video chips keep the last picture back until more arrive: ask for it when it is needed
    if (this.flying.size && !this.ready.has(i) && this.decoder.decodeQueueSize === 0 && performance.now() - this.sent > 70) { this.sent = performance.now(); this.cursor = -1; this.decoder.flush().then(() => this.flying.clear(), () => {}); return; }
    const st = this.stride, reach = this.room - 4;
    const ahead = reach * st; this.lo = way < 0 ? i - ahead : i - 2 * st; this.hi = way < 0 ? i + 2 * st : i + ahead; if (!this.loop) { this.lo = Math.max(0, this.lo); this.hi = Math.min(this.count - 1, this.hi); }
    if (speed > 7 && !this.loop) { // too fast to see every picture: only complete ones, a little ahead, so the film keeps up
      const j = this.key[Math.max(0, Math.min(this.count - 1, Math.round(i + (way < 0 ? -1 : 1) * speed * 3)))]; this.lo = Math.min(this.lo, j - 8); this.hi = Math.max(this.hi, j + 8);
      if (!this.ready.has(j) && !this.flying.has(j) && this.here(j) && this.decoder.decodeQueueSize < 3) this.send(j); this.cursor = -1; return;
    }
    let miss = -1; for (let k = 0; k <= ahead && miss < 0; k++) { const j = this.wrap(i + (way < 0 ? -k : k)); if (j < 0 || j >= this.count) break; if (j % st === 0 && !this.ready.has(j) && !this.flying.has(j) && this.here(j)) miss = j; }
    if (miss < 0) { const j = this.wrap(i + (way < 0 ? 1 : -1)); if (st === 1 && j >= 0 && j < this.count && !this.ready.has(j) && !this.flying.has(j) && this.here(j)) miss = j; else return; }
    // go on from where the decoder stands if that leads there, else jump to the complete picture before it
    if (this.cursor < 0 || this.cursor > miss || this.key[miss] > this.cursor) this.cursor = this.key[miss];
    const end = way < 0 ? miss : Math.min(this.count - 1, this.loop ? miss + ahead : this.hi);
    while (this.cursor <= end && this.decoder.decodeQueueSize < 16 && this.here(this.cursor)) this.send(this.cursor++);
  }
  private send(c: number) { const p = this.at[c]; this.flying.add(c); this.sent = performance.now(); this.decoder!.decode(new EncodedVideoChunk({ type: this.key[c] === c ? 'key' : 'delta', timestamp: c, data: this.data.subarray(p, p + this.size[c]) })); }
  /** Is this picture downloaded? */
  here(i: number) { return i < this.count && this.at[i] + this.size[i] <= this.got; }
  /** The texture of picture `i`, or of the nearest one that is ready. */
  near(i: number): { tex: WebGLTexture; i: number } | null {
    const t = this.ready.get(i); if (t) return { tex: t, i }; let best = -1; for (const j of this.ready.keys()) if (best < 0 || Math.abs(j - i) < Math.abs(best - i)) best = j; return best < 0 ? null : { tex: this.ready.get(best)!, i: best };
  }
  has(i: number) { return this.ready.has(i); }
  /** Hands the picture memory on to other strips; the download is kept. */
  rest() { if (!this.ready.size) return; for (const t of this.ready.values()) this.pool.give(this.width, this.height, t); this.ready.clear(); this.cursor = -1; }
  dispose() { this.dead = true; if (this.decoder && this.decoder.state !== 'closed') this.decoder.close(); this.decoder = null; this.rest(); this.data = new Uint8Array(0); }
}
