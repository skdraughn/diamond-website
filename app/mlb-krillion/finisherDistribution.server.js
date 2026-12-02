import {DynamoDBClient, QueryCommand} from "@aws-sdk/client-dynamodb";

const table="DailyGameLeaderboardEntry-5ezgpew36fe4zjst6hkrfpimze-staging";
const minimumFinishers=30;
let client, cached;

async function readScores(day){
  client??=new DynamoDBClient({region:"us-east-1",maxAttempts:2});
  const values=[];
  const signal=AbortSignal.timeout(6000);
  let cursor;
  do {
    const page=await client.send(new QueryCommand({
      TableName:table,IndexName:"byScopeAndRank",
      KeyConditionExpression:"scopeKey = :scope",
      ExpressionAttributeValues:{":scope":{S:"GRILLION#"+day}},
      Select:"SPECIFIC_ATTRIBUTES",ProjectionExpression:"primaryValue",ExclusiveStartKey:cursor,
    }),{abortSignal:signal});
    for(const item of page.Items??[]){
      if(item.primaryValue?.N!==undefined)values.push(Number(item.primaryValue.N));
    }
    cursor=page.LastEvaluatedKey;
  }while(cursor);
  return values.sort((a,b)=>a-b);
}

export async function finisherDistribution(day,simulate){
  if(cached?.day===day && cached.until>Date.now())return cached.result;
  try {
    const scores=await readScores(day);
    if(scores.length>=minimumFinishers){
      const result={projection:scores,estimated:false};
      cached={day,until:Date.now()+60000,result};
      return result;
    }
    // Read again on the next finish so a cached 29 cannot mask the 30th score.
  }catch(error){
    console.warn("Grillion finisher scores unavailable",error.name);
  }
  return {projection:simulate(),estimated:true};
}
