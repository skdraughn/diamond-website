export function paintGroundPlate(groundPlate, plate, pixelWidth, pixelHeight) {
  groundPlate.width = pixelWidth;
  groundPlate.height = pixelHeight;
  const g = groundPlate.getContext("2d");
  const scale = Math.max(
    groundPlate.width / plate.naturalWidth,
    groundPlate.height / plate.naturalHeight,
  );
  const width = plate.naturalWidth * scale,
    height = plate.naturalHeight * scale;
  g.drawImage(
    plate,
    (groundPlate.width - width) / 2,
    groundPlate.height - height,
    width,
    height,
  );
  const edge = g.createLinearGradient(0, 0, 0, groundPlate.height * 0.22);
  edge.addColorStop(0, "transparent");
  edge.addColorStop(1, "black");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = edge;
  g.fillRect(0, 0, groundPlate.width, groundPlate.height);
}
