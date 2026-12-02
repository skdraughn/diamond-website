// Original screen anchor for the batter and the contact animation.
export function groundLayout(plate, w, h, immersive) {
  const scale = Math.max(w / plate.naturalWidth, h / plate.naturalHeight);
  const width = plate.naturalWidth * scale;
  const height = plate.naturalHeight * scale;
  const left = Math.max(w - width, Math.min(0, w * (immersive ? .58 : .70) - width * .583));
  const top = h - height;
  return { left, top, width, height, footX: left + width * .583, footY: top + height * .89 };
}

export const batterSpriteHeight = viewportHeight => .7 * Math.min(viewportHeight * .62, 456);

export function paintGroundPlate(canvas, plate, w, h, immersive, viewportHeight) {
  canvas.width = w;
  canvas.height = h;
  const {footX, footY} = groundLayout(plate, w, h, immersive);
  const spriteHeight = batterSpriteHeight(viewportHeight) * h / viewportHeight;
  // In the park art the near chalk edge of the far box lies at y=356/450. Register that dirt to
  // the soles and the pitcher's edge of home plate to the barrel's contact lane.
  const boxY = 353 / 450;
  const plateX = 500 / 900;
  const soleY = footY - spriteHeight * 11 / 400;
  const barrelX = footX - spriteHeight * .35;
  const aspect = plate.naturalWidth / plate.naturalHeight;
  const height = Math.max(soleY / boxY, (h - soleY) / (1 - boxY),
    barrelX / (plateX * aspect), (w - barrelX) / ((1 - plateX) * aspect));
  const width = height * aspect;
  canvas.getContext("2d").drawImage(plate, barrelX - width * plateX, soleY - height * boxY, width, height);
}
