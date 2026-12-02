import {notFound} from "next/navigation";
import {mlbKrillionEnabled} from "./enabled";
import {Typography} from "@mui/material";
import GamePageLayout from "../components/GamePageLayout";
import GameStructuredData from "../components/GameStructuredData";
import OrbitGame from "./OrbitGame";
import AccountAccess from "./AccountAccess";

const description="Name MLB players who fit seven timed baseball clues. The harder your pick is to remember, the farther your baseball flies.";
export const metadata={title:"MLB Krillion | Daily Baseball Deep Cuts",description,
  alternates:{canonical:"/mlb-krillion"},openGraph:{title:"MLB Krillion",description,url:"https://www.diamondtrivia.app/mlb-krillion"}};

export default function Page(){
  if(!mlbKrillionEnabled)notFound();
  return <GamePageLayout heading="Play MLB Krillion" showHeader={false} maxWidth="xl" infoSections={[
    {title:"How to play MLB Krillion",content:<Typography>Take seven swings at today’s baseball trivia. Each round gives you 25 seconds to find an MLB player who fits the clue. Type a name, then select your pick. An incorrect guess leaves the clock running. After each reveal, start the next round when you’re ready.</Typography>},
    {title:"How far does each pick fly?",content:<Typography>A Benchwarmer answer earns 10 km, Starter 20 km, All-Star 35 km, MVP 60 km and Hall of Famer 100 km. These are rarity grades for your answer. The least recognizable qualifying players earn the most distance. A clue filled with familiar names can top out below 100 km. A timeout earns zero.</Typography>},
    {title:"Your daily flight",content:<><Typography>The board changes at midnight Eastern. Return to resume your first flight or review all seven rounds, see which other players qualified and share a spoiler-free score. Retry plays the same clues for practice. Sign in with a Diamond account to save your official flight and earn Diamond points.</Typography><AccountAccess/></>},
    {title:"More Krillion",content:<Typography>Play <a href="https://www.gridirontrivia.com/nfl-krillion?utm_source=diamondtrivia&utm_medium=referral&utm_campaign=mlb_krillion">NFL Krillion on Gridiron Trivia</a>.</Typography>}
  ]}><GameStructuredData name="MLB Krillion" description={description} path="/mlb-krillion"/><OrbitGame/></GamePageLayout>;
}
