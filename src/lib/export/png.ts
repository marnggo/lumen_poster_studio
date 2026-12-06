import type { ShaderEngine } from '../webgl/ShaderEngine';
import { EXPORT_SIZE, STYLES, effectiveBlend, type PosterState } from '../poster/state';
import { drawTypography, type Fonts } from './typography';
import { download } from './download';

/** 4K PNG: render one frame at full export size, composite typography, download, restore preview. */
export async function exportPng(engine: ShaderEngine, state: PosterState, fonts: Fonts) {
  let [w, h] = EXPORT_SIZE[state.aspect];
  const fit = Math.min(1, engine.maxSize / Math.max(w, h)); // step down on GPUs that can't do 4K
  w = Math.floor(w * fit);
  h = Math.floor(h * fit);

  await document.fonts.ready;
  const out = document.createElement('canvas');
  // Copy in the same task as the draw: no preserveDrawingBuffer needed. The browser may hand back
  // a smaller drawing buffer than asked for (memory limits): export at that true size, never upscaled.
  engine.renderAt(w, h, (gl, bw, bh) => {
    [out.width, out.height] = [bw, bh];
    out.getContext('2d')!.drawImage(gl, 0, 0, bw, bh, 0, 0, bw, bh);
  });
  [w, h] = [out.width, out.height];
  drawTypography(out.getContext('2d')!, { ...state, blend: effectiveBlend(state) }, w, h, fonts, true);

  const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed');
  const slug = STYLES[state.style].toLowerCase().replace(/\s+/g, '-');
  download(blob, `poster-${slug}-${state.seed}-${w}x${h}.png`);
  return { w, h };
}
