import GamePageLayout from "../components/GamePageLayout";
import GameStructuredData from "../components/GameStructuredData";
import Link from "next/link";
import {flightTier,tierMarkers,tierColors} from "./rarity";
import {roundMs} from "./roundTimer";
import OrbitGame from "./OrbitGame";
import styles from "./orbit.module.css";

const title = "Grillion | Daily NFL Krillion";
const description =
  "Play Grillion, Gridiron Trivia’s daily NFL Krillion game. Name an NFL player for each of seven prompts. Less recognizable qualifying players earn longer throws.";
const url = "https://www.gridirontrivia.com/nfl-krillion";
const preview = { url: url + "/opengraph-image", width: 1200, height: 630, alt: "A flaming Grillion football flying past the northern lights" };
export const metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: "Gridiron Trivia", type: "website", images: [preview] },
  twitter: { card: "summary_large_image", title, description, images: [preview] },
};
const sections = [
  {
    title: "How to play Grillion",
    content:
      `Grillion is the daily NFL Krillion game, inspired by the original Krillion. Everyone gets the same seven NFL player prompts each day. Starting with the November 27, 2026 board, you have ${roundMs / 1000} seconds per round. Type at least three letters, choose your player, and lock in your answer. Give the rarest answers possible to rocket yourself into orbit and beyond.`,
  },
  {
    title: "How does Grillion scoring work?",
    content: <>
      <p><Link className={styles.dataLink} href="/data">Gridiron Data</Link> supplies the stats behind each answer. Grillion ranks players by recognizability using career production, honors, standout seasons, recent performance and draft position. A familiar name earns fewer kilometers. Every prompt has at least one Hall of Famer. Players tied for the lowest recognition score all earn that tier.</p>
      <table className={styles.tierTable+" "+styles.scoringGuide} aria-label="Grillion scoring by tier">
        <thead><tr><th>Tier</th><th>Distance</th></tr></thead>
        <tbody>{[flightTier(0),...tierMarkers(100)].map(([distance,tier])=><tr key={tier} style={{"--tier":tierColors[tier]}}>
          <th scope="row">{tier}</th><td>{distance} km</td>
        </tr>)}</tbody>
      </table>
    </>,
  },
  {
    title: "How does the daily NFL trivia leaderboard work?",
    content:
      "Sign in and finish all seven rounds to post your total altitude. The leaderboard ranks completed flights by kilometers, and faster answers break ties. Your result shows how your full game compares with today’s other finishers. Your first flight counts toward the daily NFL Krillion leaderboard. Choose Retry to play the same prompts for practice. You can share your score without revealing your picks.",
  },
  {
    title: "When does the next Grillion start?",
    content: "A new set of seven prompts goes live every day at midnight Eastern.",
  },
];
export default async function Page({ searchParams }) {
  const adPreview = process.env.NODE_ENV === "development" && (await searchParams)?.ads;
  return (
    <div className={styles.page} data-ad-preview={adPreview || undefined}>
      <GamePageLayout
        heading="Grillion"
        headingInGame
        reserveRightRail
        showGamePromos={false}
        showLeaderboardLink={false}
        infoSections={sections}
      >
        <GameStructuredData
          name="Grillion"
          image={preview.url}
          path="/nfl-krillion"
          description={description}
        />
        <OrbitGame />
      </GamePageLayout>
      {adPreview && <div className={styles.previewFooter}>Footer ad</div>}
      {adPreview === "video" && <div className={styles.previewVideo + " raptive-player-sticky"}>Video ad</div>}
    </div>
  );
}
