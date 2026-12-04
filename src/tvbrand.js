// Raisina TV's own mark, for screens: a crimson broadcast tile with the Raisina dome sending out
// signal waves, and the lockup RAISINA + TV (a solid block, the broadcast way). Vector, so it is
// sharp from the phone's mini player to a 4K playout. Used by the TV player's on-screen bug, the
// home page's TV, the posters and the brand kit.
let uid = 0;
// The tile alone. `tri` adds the tricolour rule under the dome.
export function tvMark(cls = "rtv-mark", { tri = true } = {}) {
  const g = `rtvg${++uid}`;
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0283a"/><stop offset=".55" stop-color="#c3101f"/><stop offset="1" stop-color="#7d0813"/></linearGradient></defs>
<rect width="64" height="64" rx="15" fill="url(#${g})"/>
<rect x="1" y="1" width="62" height="62" rx="14" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="1.2"/>
<g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="2.3">
<path d="M23.8 9.6a11 11 0 0 0 0 11" stroke-opacity=".5"/><path d="M40.2 9.6a11 11 0 0 1 0 11" stroke-opacity=".5"/>
<path d="M27.6 11.8a5.6 5.6 0 0 0 0 6.6"/><path d="M36.4 11.8a5.6 5.6 0 0 1 0 6.6"/>
</g>
<circle cx="32" cy="15.1" r="2.3" fill="#fff"/>
<path d="M32 17.4v5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
<path d="M23 31.6a9 9.2 0 0 1 18 0z" fill="#fff"/>
<rect x="21.4" y="32.3" width="21.2" height="4.6" rx=".8" fill="#fff"/>
<g fill="#c3101f">${[24.6, 28.2, 31.8, 35.4, 39].map(x => `<rect x="${x - .55}" y="33.3" width="1.1" height="2.6" rx=".5"/>`).join("")}</g>
<rect x="14.5" y="38" width="35" height="2.9" rx="1" fill="#fff"/>
<g fill="#fff">${[17.5, 22, 26.5, 31, 35.5, 40, 44.5].map(x => `<rect x="${x - .9}" y="41.9" width="1.8" height="6.2" rx=".5"/>`).join("")}</g>
<rect x="12.5" y="49" width="39" height="2.8" rx="1" fill="#fff"/>
${tri ? `<g><rect x="20" y="55" width="7.6" height="2.2" rx="1.1" fill="#ff9a3c"/><rect x="28.2" y="55" width="7.6" height="2.2" rx="1.1" fill="#fff"/><rect x="36.4" y="55" width="7.6" height="2.2" rx="1.1" fill="#21a84f"/></g>` : ""}
</svg>`;
}
// The lockup: the tile, RAISINA, and TV in a block. `tone`: "dark" (white letters, for video and
// dark pages) or "light" (ink letters).
export function tvLogo({ cls = "rtv-logo", tone = "dark", live = false } = {}) {
  return `<span class="${cls} rtv-${tone}" role="img" aria-label="Raisina TV${live ? ", live" : ""}">${tvMark("rtv-mark")}<span class="rtv-word"><b>RAISINA</b><i>TV</i></span>${live ? `<span class="rtv-live"><span class="pulse"></span>LIVE</span>` : ""}</span>`;
}
