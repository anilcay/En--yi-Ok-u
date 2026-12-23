type Kid = Node | string | null | undefined | false;
type Props = { class?: string; onclick?: () => void; title?: string; disabled?: boolean; style?: string; [k: string]: unknown };
/** Küçük DOM yardımcısı. Yazılar hep metin olarak eklenir, HTML olarak yorumlanmaz. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'style') e.style.cssText = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((x): x is Node | string => x !== null && x !== undefined && x !== false));
  return e;
}
/** Piksel simge: '#' dolu, 'o' ikinci renk */
export function icon(rows: string[], c = 'currentColor', c2 = '#fff', size = 1): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg'), w = Math.max(...rows.map((r) => r.length));
  s.setAttribute('viewBox', `0 0 ${w} ${rows.length}`);
  s.setAttribute('shape-rendering', 'crispEdges');
  s.setAttribute('class', 'ic');
  s.style.width = `${(w / 8) * size}em`; s.style.height = `${(rows.length / 8) * size}em`;
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '#' && ch !== 'o') return;
    const p = document.createElementNS(NS, 'rect');
    p.setAttribute('x', String(x)); p.setAttribute('y', String(y)); p.setAttribute('width', '1.02'); p.setAttribute('height', '1.02');
    p.setAttribute('fill', ch === '#' ? c : c2);
    s.append(p);
  }));
  return s;
}
export const IC = {
  star: ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.##...##.', '.#.....#.'],
  gear: ['...##...', '.######.', '.##..##.', '##....##', '##....##', '.##..##.', '.######.', '...##...'],
  pause: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##'],
  lock: ['..###..', '.#...#.', '.#...#.', '#######', '###o###', '###o###', '#######'],
  arrow: ['....#....', '...##....', '..#######', '...##....', '....#....'],
  ok: ['#.......o', '.#.....oo', '#########', '.#.....oo', '#.......o'],
  chat: ['.######.', '########', '#o#oo#o#', '########', '.######.', '..##....', '..#.....'],
  bolt: ['...##', '..##.', '.####', '...#.', '..#..', '.#...'],
  duo: ['.##..##.', '.##..##.', '........', '########', '########', '########'],
  flag: ['#.....', '####..', '######', '####..', '#.....', '#.....', '#.....'],
  bow: ['.###....', '#o..#...', '#.o..#..', '#..o.#..', '#...o#..', '#..o.#..', '#o..#...', '.###....'],
  home: ['...##...', '..####..', '.######.', '########', '.######.', '.##..##.', '.##..##.'],
  retry: ['..###.#.', '.#...##.', '#...###.', '#.......', '#.....#.', '.#...#..', '..###...'],
};
export const btn = (label: Kid | Kid[], onclick: () => void, cls = '', extra: Props = {}): HTMLButtonElement =>
  h('button', { class: `btn ${cls}`, type: 'button', onclick, ...extra }, ...(Array.isArray(label) ? label : [label]));
