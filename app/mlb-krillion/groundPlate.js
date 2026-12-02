// Coordinates are registered to the plate and the near batter's box in park.webp.
export function groundLayout(plate, w, h, immersive) {
  const scale = Math.max(w / plate.naturalWidth, h / plate.naturalHeight);
  const width = plate.naturalWidth * scale;
  const height = plate.naturalHeight * scale;
  const left = Math.max(w - width, Math.min(0, w * (immersive ? .58 : .70) - width * .583));
  const top = h - height;
  return { left, top, width, height, footX: left + width * .583, footY: top + height * .89 };
}

export function paintGroundPlate(canvas, plate, w, h, immersive) {
  canvas.width = w;
  canvas.height = h;
  const {left, top, width, height} = groundLayout(plate, w, h, immersive);
  canvas.getContext("2d").drawImage(plate, left, top, width, height);
}
