"use client";

import { useMemo, useState } from "react";
import { Box, List, ListItemButton, Paper, TextField, Typography } from "@mui/material";
import { colors } from "../theme/colors";

type SearchPlayer = {
  id: string;
  name?: string;
  n?: string;
  s?: string | number;
  e?: string | number;
  start?: string | number;
  end?: string | number;
  p?: string;
  pos?: string;
};
type SearchProps = {
  players: SearchPlayer[];
  guesses?: string[];
  disabled?: boolean;
  onSelect: (player: SearchPlayer) => void;
  onInputChange?: () => void;
  minLetters?: number;
};
const noGuesses: string[] = [];

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}]/gu, "");
}

export default function StrikeoutSearch({ players, guesses = noGuesses, disabled, onSelect, onInputChange, minLetters = 1 }: SearchProps) {
  const [inputValue, setInputValue] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const filteredPlayers = useMemo(() => {
    const query = normalize(inputValue);
    if (Array.from(query).length < minLetters) return [];
    return players
      .filter((player: SearchPlayer) => {
        const name = player.name || player.n || "";
        return normalize(name).includes(query) && !guesses.includes(player.id);
      })
      .slice(0, 8);
  }, [guesses, inputValue, minLetters, players]);

  const choose = (player: SearchPlayer) => {
    onSelect(player);
    setInputValue("");
    setHighlightedIndex(0);
  };

  const handleKeyDown = (event: any) => {
    if (!filteredPlayers.length) return;
    if (event.key === "ArrowDown" || (event.key === "Tab" && !event.shiftKey)) {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filteredPlayers.length);
    } else if (event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey)) {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev === 0 ? filteredPlayers.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(filteredPlayers[highlightedIndex] ?? filteredPlayers[0]);
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 3, width: "100%", position: "relative" }}>
      <TextField
        fullWidth
        variant="outlined"
        color="primary"
        placeholder={minLetters === 1 ? "Type a player name..." : `Type at least ${minLetters} letters…`}
        value={inputValue}
        onChange={(event) => {
          setInputValue(event.target.value);
          setHighlightedIndex(0);
          onInputChange?.();
        }}
        onKeyDown={handleKeyDown}
        aria-label="Guess player input"
        disabled={disabled}
        sx={{
          "& .MuiInputBase-input": {
            color: colors.text,
            bgcolor: colors.backgroundHighlight,
            borderRadius: 1,
          },
        }}
      />
      {inputValue && filteredPlayers.length > 0 ? (
        <Paper sx={{ position: "absolute", top: "100%", width: "100%", zIndex: 10, p: 0 }}>
          <List dense sx={{ bgcolor: colors.background }}>
            {filteredPlayers.map((player: SearchPlayer, index: number) => (
              <ListItemButton
                key={player.id}
                onClick={() => choose(player)}
                selected={index === highlightedIndex}
                sx={{
                  bgcolor: index === highlightedIndex ? colors.backgroundHighlight : "transparent",
                  "&:hover": { bgcolor: colors.backgroundHighlight },
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body1" sx={{ fontWeight: 700 }}>
                    {player.name || player.n}
                  </Typography>
                  <Typography variant="body2" sx={{ color: colors.secondaryText }}>
                    {[player.s || player.start, player.e || player.end].filter(Boolean).join(" - ")}
                    {(player.p || player.pos) ? ` | ${player.p || player.pos}` : ""}
                  </Typography>
                </Box>
              </ListItemButton>
            ))}
          </List>
        </Paper>
      ) : null}
    </Box>
  );
}
