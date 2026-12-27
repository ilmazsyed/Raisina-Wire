// The channel's freshness rule: no YouTube video more than 24 hours old (by its upload time on
// YouTube) goes on air by itself. It holds for the running order, the Producer Agent's videos in
// the Live Rundown, every video the Live Rundown has to play (already planned ones too, the desk's
// and the agent's), and the pickers the desks add videos from. The only exceptions are the
// control room's own marks: "keep running" and "evergreen" on a video, and scheduled cut-ins.
export const VIDEO_MAX_HOURS = 24;
export const videoCutoff = (now = Date.now()) => now - VIDEO_MAX_HOURS * 3600e3;
export const videoCutoffIso = (now = Date.now()) => new Date(videoCutoff(now)).toISOString();
// Fresh enough to air: uploaded within the 24 hours (a video with no known upload time is not).
export const freshVideo = (publishedAt, now = Date.now()) => (Date.parse(publishedAt || "") || 0) >= videoCutoff(now);
