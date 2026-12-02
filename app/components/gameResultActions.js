// Shared sizing and neutral treatment for daily-game completion actions.
export const gameResultActionSx = {
  minHeight: 44,
  height: 44,
  borderRadius: 1.5,
  px: 2,
  py: 1,
  fontWeight: 700,
  textTransform: "none",
  lineHeight: 1.2,
  whiteSpace: "nowrap",
};
export const gameResultRowSx = {
  display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center",
  "& > .MuiButton-root": {
    ...gameResultActionSx,
    width: "auto", flex: "0 0 auto", margin: 0,
    color: "#fff", bgcolor: "#242427", border: 0, boxShadow: "none",
    "&:hover": { bgcolor: "#353539", border: 0, boxShadow: "none" },
  },
};
