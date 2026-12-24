/**
 * Maps normalized MediaPipe landmarks [0..1] into the rendered video rect
 * under either CSS object-fit: contain or object-fit: cover.
 */
export function getVideoDrawRect(vw, vh, cw, ch, fitMode = 'contain') {
  if (!vw || !vh || !cw || !ch) return { dx: 0, dy: 0, dw: cw, dh: ch };
  const vr = vw / vh;
  const cr = cw / ch;
  let dw, dh;
  if (fitMode === 'cover') {
    if (vr > cr) { dh = ch; dw = ch * vr; }
    else { dw = cw; dh = cw / vr; }
  } else {
    if (vr > cr) { dw = cw; dh = cw / vr; }
    else { dh = ch; dw = ch * vr; }
  }
  return { dx: (cw - dw) / 2, dy: (ch - dh) / 2, dw, dh };
}
