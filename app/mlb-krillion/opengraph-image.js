import { createGameImage } from '../lib/gameOpenGraph/render';
import aurora from './share/aurora.json';

export const runtime = 'nodejs';
export const dynamic = 'force-static';
export const alt = 'A flaming Grillion football flying past the northern lights';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

function FlightPreview() {
  const panel = { display: 'flex', flexDirection: 'column', backgroundColor: '#101b2c', borderRadius: 12 };
  return (
    <div style={{ display: 'flex', width: 720, height: 540, borderRadius: 16, overflow: 'hidden', position: 'relative' }}>
      <img src={aurora} width={720} height={540} alt="" />
      <div style={{ ...panel, position: 'absolute', left: 200, top: 24, padding: '12px 24px', alignItems: 'center' }}>
        <span style={{ fontSize: 17, color: '#afd2e2' }}>Altitude · Location</span>
        <strong style={{ fontSize: 30 }}>120 km · Thermosphere</strong>
      </div>
    </div>
  );
}

export default function GameImage() {
  return createGameImage('nfl-krillion', ['nfl-krillion', 'Grillion', 'Seven NFL prompts. Rarer picks fly farther.', '#c3a0ff', FlightPreview]);
}
