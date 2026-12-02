import {DynamoDBClient} from "@aws-sdk/client-dynamodb";
import {DynamoDBDocumentClient} from "@aws-sdk/lib-dynamodb";
import {CognitoJwtVerifier} from "aws-jwt-verify";
import {createAccountStore,readFinisherScores} from "./accountStore.mjs";
import config from "../../src/aws-exports.js";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({region:config.aws_project_region}));
const verifier = CognitoJwtVerifier.create({
  userPoolId:config.aws_user_pools_id, clientId:[process.env.NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID || config.aws_user_pools_web_client_id,"5iuvf9t0kucea3qdg4i7rj6np8"], tokenUse:"id",
});

export async function diamondProfile(token){
  const claims=await verifier.verify(token);
  // Diamond's existing owner rule verifies the subject a second time at AppSync.
  const res=await fetch(config.aws_appsync_graphqlEndpoint,{method:"POST",cache:"no-store",
    headers:{Authorization:token,"Content-Type":"application/json"},
    body:JSON.stringify({query:"query Profile($id:ID!){getUser(id:$id){id}}",variables:{id:claims.sub}})});
  const {data}=await res.json();
  if(!res.ok || data?.getUser?.id!==claims.sub) throw Error("Diamond profile unavailable");
  return claims.sub;
}

const tables={
  attempts:process.env.MLB_KRILLION_ATTEMPTS_TABLE || "UserMLBKrillionGame-w4he56fwurcchnasluvbkmeire-prod",
  leaderboard:process.env.MLB_KRILLION_LEADERBOARD_TABLE || "DailyGameLeaderboardEntry-w4he56fwurcchnasluvbkmeire-prod",
  users:process.env.MLB_KRILLION_USERS_TABLE || "User-w4he56fwurcchnasluvbkmeire-prod",
};

export async function finisherScores(day){
  try{return await readFinisherScores(db,tables.leaderboard,day);}
  catch(error){
    console.warn("MLB Krillion finisher scores unavailable",error.name);
    return [];
  }
}

export function accountStore(user,day,boardHash,guestID){
  return createAccountStore(db,tables,user,day,boardHash,guestID);
}
