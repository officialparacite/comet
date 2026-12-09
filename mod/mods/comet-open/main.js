// The palette's "Space monitor" (mod.open:comet-open): comet's monitor in its own layout, from whichever layout
// you're in. Herdr's palette drops a mod's entry that runs the same command and arguments as one of its own, and
// layout.switch {name: "comet"} is its "Layout: Comet" (v0.1.21 defaults/frame/palette/main.js entries()), so the
// entry opens this one-shot mod instead: an empty, frameless window that doesn't take the keyboard. It notes the
// layout you came from in shared comet.back (unless that's comet's own), so the monitor's back goes there, switches
// to comet's layout and closes itself. Only when opened as an overlay: under `herdr-app check` it does nothing.
import { View, div } from "gpui-kit";
import { props, shared, setShared, run, closeOverlay } from "herdr";

export const MONITOR = "comet", BACK = "comet.back";

// Note where the owner is (shared "layout" is the shown layout's name), then show the monitor's layout.
export function openMonitor() {
  const from = shared("layout");
  if (typeof from === "string" && from && from !== MONITOR) setShared(BACK, from);
  run("layout.switch", { name: MONITOR });
}

export default class CometOpen extends View {
  init(_props, _cx) {
    const overlay = props()?.overlay;
    if (!overlay) return;
    try { openMonitor(); } finally { closeOverlay(overlay); }
  }

  render() { return div(); }
}
