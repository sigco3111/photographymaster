/** What is printed on the shirts: crest, sponsor, name and squad number. */
import { makeTexture } from '../../kits/materials';

export interface Strip { team: 0 | 1; sponsor: string; ink: string; crest: [string, string, string]; }
export const STRIPS: [Strip, Strip] = [{ team: 0, sponsor: 'ORBITA AIR', ink: '#f6f3ec', crest: ['#f6f3ec', '#8d1119', '#e0b04a'] }, { team: 1, sponsor: 'mira phone', ink: '#ffffff', crest: ['#ffffff', '#14306f', '#f0c83c'] }];
/** 512 px sheet: upper half = back (name over number), lower half = front (crest, sponsor, number) */
export function sheet(s: Strip, num: number, name: string) {
  return makeTexture(512, 1024, c => {
    c.clearRect(0, 0, 512, 1024); c.fillStyle = s.ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const F = '"Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif';
    c.font = `800 74px ${F}`; const n = name.split(''), w = n.map(q => c.measureText(q).width + 5), W = w.reduce((a, q) => a + q, 0), k = Math.min(1, 450 / W); c.save(); c.translate(256 - W * k / 2, 92); c.scale(k, 1); let x = 0; n.forEach((q, i) => { c.fillText(q, x + w[i] / 2, 0); x += w[i]; }); c.restore();
    const number = (t: string, y: number, px: number) => { c.save(); c.translate(256, y); c.font = `900 ${px}px ${F}`; c.lineJoin = 'round'; c.lineWidth = px * 0.055; c.strokeStyle = s.crest[1]; c.strokeText(t, 0, 0); c.fillText(t, 0, 0); c.restore(); }; number(String(num), 440, 410);
    // front: crest on the wearer's left (right of the sheet), maker's chevron opposite, sponsor, number
    c.save(); c.translate(400, 512 + 74); const cr = (g: number) => { c.beginPath(); c.moveTo(-38 * g, -46 * g); c.quadraticCurveTo(0, -56 * g, 38 * g, -46 * g); c.lineTo(38 * g, 6 * g); c.quadraticCurveTo(34 * g, 40 * g, 0, 58 * g); c.quadraticCurveTo(-34 * g, 40 * g, -38 * g, 6 * g); c.closePath(); }; cr(1); c.fillStyle = s.crest[0]; c.fill(); cr(0.86); c.fillStyle = s.crest[1]; c.fill(); c.save(); cr(0.86); c.clip(); c.fillStyle = s.crest[2]; if (s.team) { c.fillRect(-40, -8, 80, 16); c.beginPath(); c.arc(0, -26, 11, 0, 7); c.fill(); } else { c.beginPath(); c.moveTo(-8, -60); c.lineTo(8, -60); c.lineTo(8, 70); c.lineTo(-8, 70); c.fill(); c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill(); c.fillStyle = s.crest[1]; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); } c.restore(); c.restore();
    c.fillStyle = s.ink; c.save(); c.translate(116, 512 + 74); for (const q of [0, 1]) { c.beginPath(); c.moveTo(-26, 12 - q * 22); c.lineTo(0, -8 - q * 22); c.lineTo(26, 12 - q * 22); c.lineTo(26, 24 - q * 22); c.lineTo(0, 4 - q * 22); c.lineTo(-26, 24 - q * 22); c.fill(); } c.restore();
    c.font = `${s.team ? '700' : 'italic 900'} 88px "Avenir Next", "Helvetica Neue", Arial, sans-serif`; const sw = c.measureText(s.sponsor).width; c.save(); c.translate(256, 512 + 236); c.scale(Math.min(1, 440 / sw), 1); c.fillText(s.sponsor, 0, 0); c.restore(); number(String(num), 512 + 440, 190);
  }, { srgb: true, mipmaps: true, anisotropy: 8 });
}
