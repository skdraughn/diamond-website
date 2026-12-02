import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import GamePageLayout from "../../components/GamePageLayout";
import FlightStandings from "../FlightStandings";
import {dailyStandings} from "../account.server";
import {guestUserID} from "../accountStore.mjs";
import {mlbKrillionEnabled} from "../enabled";
import {dayKey} from "../flight";
import {guestCookie,readGuest} from "../guest.server";
import {signingKey} from "../publication.server";

const path="/mlb-krillion/leaderboard";
export async function generateMetadata({searchParams}){
  const {date}=await searchParams;
  return {
    title:"MLB Krillion Daily Leaderboard | Diamond Trivia",
    description:"See the top flights on Diamond Trivia’s daily MLB Krillion leaderboard.",
    alternates:{canonical:path},
    robots:{index:!date,follow:true},
  };
}

export default async function Leaderboard({searchParams}){
  if(!mlbKrillionEnabled)notFound();
  const today=dayKey(Date.now());
  const day=(await searchParams).date ?? today;
  const parsed=new Date(day);
  if(typeof day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0,10)!==day || day>today)notFound();
  const cookie=(await cookies()).get(guestCookie)?.value;
  const guest=cookie ? readGuest(cookie,day,await signingKey()) : null;
  let entries;
  try{entries=await dailyStandings(day);}
  catch(error){console.error("MLB Krillion leaderboard unavailable",error.name);}
  return <GamePageLayout heading="MLB Krillion daily leaderboard" reserveRightRail
    showHeader={false} showOtherSports={false} showGamePromos={false}>
    <FlightStandings entries={entries} day={day} today={today}
      guestID={guest?.attemptID ? guestUserID(guest.attemptID) : null}
      guestFinished={guest?.run?.picks.length===7}/>
  </GamePageLayout>;
}
