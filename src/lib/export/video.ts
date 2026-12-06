import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat, getFirstEncodableVideoCodec } from 'mediabunny';
import { LOOP_FPS, type ShaderEngine } from '../webgl/ShaderEngine';
import { STYLES, VIDEO_SIZE, effectiveBlend, type PosterState } from '../poster/state';
import { drawTypography, type Fonts } from './typography';
import { download } from './download';

/**
 * 6s seamless loop, rendered offline through WebCodecs: every frame gets the exact timestamp i/60 s,
 * so there are no dropped frames, no jitter and a correct duration however slow the machine is.
 * A 2D composite canvas (shader + typography) is what gets encoded, so the text is in the video.
 */
export async function exportVideo(engine: ShaderEngine, state: PosterState, fonts: Fonts, onProgress: (p: number) => void) {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video. Try a recent Chrome, Edge, Safari or Firefox.');
  const [w, h] = VIDEO_SIZE[state.aspect];
  // MP4/H.264 plays everywhere (Slack, Keynote, iOS); VP9 WebM is the fallback.
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9'], { width: w, height: h });
  if (!codec) throw new Error(`This browser cannot encode ${w}×${h} video.`);
  const mp4 = codec === 'avc';

  await document.fonts.ready;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;

  // Typography is static, so render it once and stamp it each frame.
  const text = document.createElement('canvas');
  text.width = w;
  text.height = h;
  const blend = effectiveBlend(state);
  drawTypography(text.getContext('2d')!, { ...state, blend: 'normal' }, w, h, fonts, false);
  const op: GlobalCompositeOperation = blend === 'normal' ? 'source-over' : blend;

  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() });
  // 12 Mbps ≈ 9 MB per loop. Quality presets scale with noise and grain, which ballooned chrome loops past 100 MB.
  const source = new CanvasSource(out, { codec, bitrate: 12_000_000 });
  output.addVideoTrack(source, { frameRate: LOOP_FPS });
  await output.start();

  try {
    await engine.renderLoop(w, h, async (gl, i, total) => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(gl, 0, 0);
      ctx.globalCompositeOperation = op;
      ctx.drawImage(text, 0, 0);
      await source.add(i / LOOP_FPS, 1 / LOOP_FPS); // awaits encoder backpressure
      onProgress((i + 1) / total);
    });
    await output.finalize();
  } catch (e) {
    await output.cancel();
    throw e;
  }

  const bytes = output.target.buffer!.byteLength;
  const ext = mp4 ? 'mp4' : 'webm';
  const slug = STYLES[state.style].toLowerCase().replace(/\s+/g, '-');
  download(new Blob([output.target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }), `poster-${slug}-${state.seed}-6s-loop.${ext}`);
  return { ext, bytes };
}
