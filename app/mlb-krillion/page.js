import {notFound} from "next/navigation";
import {mlbKrillionEnabled} from "./enabled";
import {Typography} from "@mui/material";
import GamePageLayout from "../components/GamePageLayout";
import GameStructuredData from "../components/GameStructuredData";
import OrbitGame from "./OrbitGame";
import {flightTier, tierMarkers, tierColors} from "./rarity";
import {roundMs} from "./roundTimer";
import styles from "./orbit.module.css";
import AccountAccess from "./AccountAccess";

const description="Name MLB players who fit seven timed baseball clues. The harder your pick is to remember, the farther your baseball flies.";
const title = "MLB Krillion | Daily Baseball Deep Cuts";
const preview = {
  url: "https://www.diamondtrivia.app/mlb-krillion/opengraph-image.jpg",
  alt: "MLB Krillion daily baseball trivia game",
};
export const metadata = {
  title, description,
  robots: { index: true, follow: true },
  alternates: { canonical: "/mlb-krillion" },
  openGraph: {
    title, description, url: "https://www.diamondtrivia.app/mlb-krillion",
    siteName: "Diamond Trivia", type: "website", images: [preview],
  },
  twitter: { card: "summary_large_image", title, description, images: [preview] },
};

const sections = [
  {
    title: "How to play MLB Krillion",
    content: <>
      <Typography>MLB Krillion is the daily baseball Krillion game, inspired by the original Krillion. Everyone gets the same seven MLB player prompts each day. You have {roundMs / 1000} seconds per round. Type a player’s name and select your pick to lock in your answer. Give the rarest answers possible to rocket yourself into orbit and beyond.</Typography>
      <ul className={styles.relatedGames}>
        <li><a href="https://www.gridirontrivia.com/nfl-krillion?utm_source=diamondtrivia&utm_medium=referral&utm_campaign=mlb_krillion">Play NFL Krillion on Gridiron Trivia</a></li>
        <li><a href="https://www.blacktoptrivia.com/nba-krillion">Play NBA Krillion on Blacktop</a></li>
      </ul>
    </>,
  },
  {
    title: "How does MLB Krillion scoring work?",
    content: <>
      <Typography>MLB regular-season stats supply the numbers behind each answer. MLB Krillion ranks qualifying players by recognizability using performance, career achievements, and honors. Leaders in certain prompt stats also get a recognition boost. The qualifying season determines who counts, while current baseball prominence helps determine rarity. A familiar name earns fewer kilometers. Players tied for the same recognition score earn the same tier. Some prompts top out below Hall of Famer.</Typography>
      <table className={styles.tierTable + " " + styles.scoringGuide} aria-label="MLB Krillion scoring by tier">
        <thead><tr><th scope="col">Tier</th><th scope="col">Distance</th></tr></thead>
        <tbody>{[flightTier(0), ...tierMarkers(100)].map(([distance, tier]) =>
          <tr key={tier} style={{"--tier": tierColors[tier]}}>
            <th scope="row">{tier}</th><td>{distance} km</td>
          </tr>
        )}</tbody>
      </table>
    </>,
  },
  {
    title: "How does the daily MLB trivia leaderboard work?",
    content: <>
      <Typography>Finish all seven rounds to post your total altitude to the <a href="/mlb-krillion/leaderboard">daily leaderboard</a>. You can add a name to your guest score or sign in with your Diamond account. Higher altitude ranks first, and faster flights break ties. Choose Retry to play the same prompts for practice. You can share your score without revealing your picks.</Typography>
      <AccountAccess/>
    </>,
  },
  {
    title: "When does the next MLB Krillion start?",
    content: <Typography>A new set of seven prompts goes live every day at midnight Eastern.</Typography>,
  },
];

export default function Page(){
  if(!mlbKrillionEnabled)notFound();
  return <GamePageLayout heading="Play MLB Krillion" showHeader={false} maxWidth="xl" infoSections={sections}><GameStructuredData name="MLB Krillion" description={description} path="/mlb-krillion"/><OrbitGame/></GamePageLayout>;
}
