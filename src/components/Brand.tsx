/** Yemilo'nun işareti: dilimli tabak ve iki yapraktan Y. Aynı çizim public/favicon.svg içindedir. */
const EDGE =
  'M-50.7-189.3Q0-242 50.7-189.3Q121-209.6 138.6-138.6Q209.6-121 189.3-50.7Q242 0 189.3 50.7Q209.6 121 138.6 138.6Q121 209.6 50.7 189.3Q0 242-50.7 189.3Q-121 209.6-138.6 138.6Q-209.6 121-189.3 50.7Q-242 0-189.3-50.7Q-209.6-121-138.6-138.6Q-121-209.6-50.7-189.3Z';
const LEAF = 'M0 6C-54-40-54-122 0-172C54-122 54-40 0 6Z';

export function Brand() {
  return (
    <span className="brand" translate="no">
      <svg viewBox="-225 -225 450 450" aria-hidden="true" focusable="false">
        <path className="brand-plate" d={EDGE} />
        <g transform="translate(0 22)">
          <path className="brand-stem" d="M0-14V102" />
          <path className="brand-leaf" d={LEAF} transform="rotate(-37)" />
          <path className="brand-leaf-2" d={LEAF} transform="rotate(37)" />
        </g>
      </svg>
      Yemilo
    </span>
  );
}
