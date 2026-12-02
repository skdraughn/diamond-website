export const isGridironId = id => typeof id === "string" &&
  /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);

// Directory IDs identify a pick on a particular board. Shared metadata can
// change without changing the ID in a saved attempt.
export function pickerDirectory(boardPlayers, basicPlayers) {
  const basic = new Map(basicPlayers.map(player => [player.id, player]));
  return boardPlayers.map(row => {
    const shared = basic.get(row.gridironId);
    return {
      ...row,
      name: shared?.name ?? row.name,
      pos: shared?.pos ?? row.pos,
      start: shared?.start ?? row.start,
      end: shared?.end ?? row.end,
    };
  });
}

export async function resolveBoardPick(id, board, legacyAliases, dataIndex) {
  if (typeof id !== "string") return null;
  if (board?.canonical) {
    const key = isGridironId(id) ? id : board.aliases.get(id) ?? (await dataIndex())[id]?.gridironId;
    return Object.hasOwn(board.extra,key) ? key : null;
  }
  if (isGridironId(id) && !Object.hasOwn(board?.extra ?? {},id))
    return (await legacyAliases()).get(id) ?? id;
  return id;
}
