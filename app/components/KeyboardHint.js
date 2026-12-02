import { Box } from "@mui/material";
import { colors } from "../theme/colors";

const symbolPaths = {
  "↑": "M8 13V3 M4 7l4-4 4 4",
  "↓": "M8 3v10 M4 9l4 4 4-4",
  "←": "M13 8H3 M7 4L3 8l4 4",
  "→": "M3 8h10 M9 4l4 4-4 4",
  "/": "M10 3L6 13",
};

// A quiet, non-interactive hint for controls with keyboard shortcuts.
export default function KeyboardHint({ keyLabel, children, color = colors.secondaryText }) {
  const displayKey = String(keyLabel).toLowerCase() === "enter" ? "Enter" : keyLabel;
  const isBackspace = keyLabel === "Backspace" || keyLabel === "⌫";
  const singleKey = isBackspace || String(keyLabel).length === 1;
  const glyphs = Array.from(String(keyLabel));
  const symbols = glyphs.length > 0 && glyphs.every(glyph => Object.hasOwn(symbolPaths, glyph));
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: .65, whiteSpace: "nowrap", color, fontSize: ".7rem", lineHeight: 1, letterSpacing: 0, textIndent: 0, verticalAlign: "middle", pointerEvents: "none", userSelect: "none" }}>
      <Box component="kbd" aria-label={isBackspace ? "Backspace" : symbols ? keyLabel : undefined}
        sx={{ display: "inline-grid", placeItems: "center", boxSizing: "border-box", width: singleKey ? "1.35rem" : "auto", minWidth: "1.35rem", height: "1.35rem", fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontSize: "inherit", textTransform: "none", fontWeight: 600, lineHeight: 1, letterSpacing: 0, textIndent: 0, textAlign: "center", flexShrink: 0, px: singleKey ? 0 : .6, py: 0, color: "inherit", border: "1px solid currentColor", borderRadius: "4px" }}>
        {isBackspace ? <svg aria-hidden="true" width="14" height="14" viewBox="0 0 23 24" fill="none"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-7-7 7-7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>
          : symbols ? <Box component="span" sx={{ display: "inline-flex", alignItems: "center" }}>{glyphs.map((glyph, index) => <svg key={index} aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none"><path d={symbolPaths[glyph]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>)}</Box>
          : <Box component="span" sx={{ textBoxTrim: "trim-both", textBoxEdge: "cap alphabetic" }}>{displayKey}</Box>}
      </Box>
      {children}
    </Box>
  );
}
