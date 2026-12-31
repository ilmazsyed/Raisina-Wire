// The on-air looks the control room can switch to live. Each is a self-contained re-skin of the
// channel's background, ticker and jacket chrome, defined in src/tv.css as `.tvp[data-look=<key>]`;
// src/engine.js sets the attribute on the player, src/control.js carries the live choice and
// src/pcr.js is the switch. "As built" is no look at all — the channel's own red look. A look never
// touches the brand marks, the logo, the layout or the content: only colours and the backdrop.
export const LOOKS = {
  classic: { label: "Classic bulletin" },
  aurora: { label: "Aurora glass" },
  bold: { label: "Bold / breaking" },
  data: { label: "Data desk" }
};

// True when a live key names a real look or is the "as built" clear (null/empty).
export const lookValid = key => key == null || key === "" || Boolean(LOOKS[key]);
