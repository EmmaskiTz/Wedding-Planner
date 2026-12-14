import type { CSSProperties } from 'react';

// Positions and timings are copied from the design (wedding-planner-design/html/*/home.html).
// Each layer has a wide set and a phone set; CSS shows the one that fits the screen.

type Vars = CSSProperties & Record<`--${string}`, string>;

// [left, top, size px, blur px, drift s, x px, y px, pulse s, opacity low, opacity high]
type Disc = [string, string, number, number, number, number, number, number, number, number];

const DISCS_WIDE: Disc[] = [
  ['3%', '22%', 140, 12, 38, 46, -30, 11, 0.14, 0.4],
  ['88%', '30%', 90, 7, 31, -36, 28, 8, 0.2, 0.5],
  ['6%', '52%', 70, 4, 27, 30, 40, 6.5, 0.22, 0.55],
  ['91%', '61%', 160, 14, 42, -50, -34, 12, 0.12, 0.34],
  ['2%', '80%', 100, 9, 35, 40, -44, 9.5, 0.16, 0.42],
  ['86%', '88%', 56, 3, 24, -28, -30, 7.2, 0.22, 0.6],
];

const DISCS_PHONE: Disc[] = [
  ['-5%', '30%', 90, 9, 34, 30, -24, 10, 0.14, 0.4],
  ['85%', '46%', 70, 6, 29, -24, 30, 8, 0.18, 0.48],
  ['-2.5%', '66%', 60, 4, 26, 24, -30, 7, 0.2, 0.5],
  ['82%', '82%', 100, 11, 38, -30, -26, 11, 0.12, 0.36],
];

function discStyle([left, top, size, blur, d, x, y, p, o1, o2]: Disc): Vars {
  return {
    left, top, width: size, height: size, filter: `blur(${blur}px)`,
    '--d': `${d}s`, '--x': `${x}px`, '--y': `${y}px`, '--p': `${p}s`, '--o1': String(o1), '--o2': String(o2),
  };
}

/** Soft gold bokeh discs behind the cards. */
export function Decor() {
  return (
    <div className="decor" aria-hidden="true">
      <div className="on-wide">{DISCS_WIDE.map((d, i) => <span key={i} className="bk" style={discStyle(d)} />)}</div>
      <div className="on-narrow">{DISCS_PHONE.map((d, i) => <span key={i} className="bk" style={discStyle(d)} />)}</div>
    </div>
  );
}

// [left, top, size px or 0 for default, x drift s, x px, y drift s, y px, glow s, delay s]
type Fly = [string, string, number, number, number, number, number, number, number];

const FLIES_WIDE: Fly[] = [
  ['2%', '5%', 0, 15, 110, 10, 70, 4.2, 0],
  ['30%', '3%', 6, 19, 140, 8.5, 40, 4.7, -2.8],
  ['62%', '2%', 0, 17, -120, 9, 50, 5.3, -1.2],
  ['97%', '8%', 8, 16, -110, 10, 80, 4.6, -1],
  ['1%', '26%', 8, 13, 90, 9, 60, 3.9, -1.4],
  ['97%', '22%', 6, 14, -70, 12, -70, 5.2, -3.5],
  ['5%', '50%', 8, 14, 100, 10.5, 90, 5.6, -0.5],
  ['98%', '60%', 8, 15, -100, 10.5, 70, 5.5, -1.7],
  ['2%', '80%', 0, 15.5, 80, 9.5, -100, 5, -2.1],
  ['97%', '88%', 0, 14.5, -80, 9.5, -70, 5.1, -0.3],
  ['4%', '14%', 0, 14, 70, 9.5, -60, 4.3, 0],
  ['8%', '37%', 0, 17, -40, 11, 50, 5.1, -2],
  ['3%', '63%', 0, 12, 56, 8.4, -44, 3.8, -1],
  ['6%', '91%', 0, 15, 64, 10, -70, 6, -3.4],
  ['94%', '34%', 0, 13, -60, 9, 54, 4.8, -0.6],
  ['90%', '50%', 0, 16, 44, 12, -48, 5.6, -4],
  ['95%', '74%', 0, 11, -52, 8, -62, 4.1, -2.7],
  ['48%', '97%', 0, 18, 90, 10.5, -40, 5.3, -1.8],
];

const FLIES_PHONE: Fly[] = [
  ['30%', '1.5%', 0, 15, 90, 9, 30, 4.4, -1.6],
  ['72%', '4%', 7, 17, -80, 10, 40, 5.2, -2],
  ['1%', '12%', 7, 13, 40, 9, -60, 4, -1],
  ['97%', '30%', 7, 16, -40, 11, 70, 5.6, -3],
  ['0.5%', '48%', 0, 14, 30, 10, -80, 4.6, -0.5],
  ['50%', '40%', 0, 18, 120, 11, -90, 4.5, -1.1],
  ['98%', '62%', 7, 15, -30, 12, -60, 5, -2.5],
  ['20%', '72%', 0, 19, 140, 10, 80, 5.3, -2.7],
  ['2.5%', '20%', 0, 13, 30, 9, -40, 4.4, 0],
  ['95%', '38%', 0, 15, -30, 10, 36, 5.2, -2],
  ['2%', '57%', 0, 12, 26, 8, -30, 3.9, -1.2],
  ['96%', '74%', 0, 14, -28, 9.5, -44, 4.9, -3],
  ['49%', '95%', 0, 16, 50, 11, -34, 5.6, -0.8],
];

function fly([left, top, size, fx, dx, fy, dy, fg, delay]: Fly, i: number) {
  const outer: Vars = { left, top, '--fx': `${fx}s`, '--dx': `${dx}px` };
  if (size) { outer.width = size; outer.height = size; }
  const inner: Vars = { '--fy': `${fy}s`, '--dy': `${dy}px`, '--fg': `${fg}s` };
  if (delay) inner.animationDelay = `${delay}s`;
  return <span key={i} className="ff" style={outer}><i style={inner} /></span>;
}

/** Fireflies in front of everything, screen-blended so they glow on navy and fade on ivory. */
export function Fireflies() {
  return (
    <div className="fireflies" aria-hidden="true">
      <div className="on-wide">{FLIES_WIDE.map(fly)}</div>
      <div className="on-narrow">{FLIES_PHONE.map(fly)}</div>
    </div>
  );
}

// [left, fall s, delay s, sway s, sway px, image, width px, tumble s]
type Petal = [string, number, number, number, number, string, number, number];

const PETALS_WIDE: Petal[] = [
  ['8%', 13, -1, 3.6, 22, 'petal-ivory-0', 26, 5.4],
  ['22%', 15, -9, 4.2, 30, 'petal-navy-1', 20, 6.2],
  ['36%', 12, -5, 3.1, 18, 'petal-ivory-2', 30, 4.6],
  ['51%', 16, -12, 4.8, 28, 'petal-ivory-5', 22, 7],
  ['64%', 14, -3, 3.9, 24, 'petal-navy-4', 24, 5.8],
  ['77%', 12.5, -7, 3.3, 20, 'petal-ivory-3', 28, 5],
  ['88%', 17, -14, 4.5, 26, 'petal-ivory-6', 20, 6.6],
  ['44%', 18, -16, 5, 32, 'petal-navy-1', 18, 7.4],
];

const PETALS_PHONE: Petal[] = [
  ['10%', 12, -2, 3.4, 16, 'petal-ivory-0', 22, 5.2],
  ['30%', 14, -8, 4, 20, 'petal-navy-1', 17, 6],
  ['52%', 11.5, -5, 3.1, 14, 'petal-ivory-2', 24, 4.6],
  ['70%', 15, -11, 4.4, 22, 'petal-navy-4', 19, 6.6],
  ['86%', 13, -4, 3.7, 16, 'petal-ivory-3', 21, 5.4],
];

function petal([left, t, dl, sw, amp, img, w, tt]: Petal, i: number) {
  return (
    <span key={i} className="pf" style={{ left, '--t': `${t}s`, '--dl': `${dl}s` } as Vars}>
      <span className="ps" style={{ '--sw': `${sw}s`, '--amp': `${amp}px` } as Vars}>
        <img className="pt" src={`/img/${img}.png`} alt="" style={{ '--w': `${w}px`, '--tt': `${tt}s` } as Vars} />
      </span>
    </span>
  );
}

/** Rose petals falling behind the text of the home title card. */
export function Petals() {
  return (
    <div className="petals" aria-hidden="true">
      <div className="on-wide">{PETALS_WIDE.map(petal)}</div>
      <div className="on-narrow">{PETALS_PHONE.map(petal)}</div>
    </div>
  );
}
