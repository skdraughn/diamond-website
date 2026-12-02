import {DynamoDBClient} from "@aws-sdk/client-dynamodb";
import {DynamoDBDocumentClient,GetCommand,TransactWriteCommand} from "@aws-sdk/lib-dynamodb";
import {CognitoJwtVerifier} from "aws-jwt-verify";
import config from "../../src/aws-exports.js";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({region:config.aws_project_region}));
const verifier = CognitoJwtVerifier.create({
  userPoolId:config.aws_user_pools_id, clientId:process.env.NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID || config.aws_user_pools_web_client_id, tokenUse:"id",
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

export function accountStore(user,day,boardHash,guestID){
  const TableName=process.env.MLB_KRILLION_ATTEMPTS_TABLE;
  if(!TableName)throw Error("Diamond attempt storage is unavailable");
  const Key={id:"flight#"+user+"#"+day};
  async function read(){
    return (await db.send(new GetCommand({TableName,Key,ConsistentRead:true}))).Item;
  }
  async function save(run,revision){
    const items=[{Put:{TableName,Item:{...Key,user,day,boardHash,run,revision:(revision??0)+1},
      ConditionExpression:revision==null?"attribute_not_exists(id)":"revision = :r AND attribute_not_exists(points)",
      ...(revision==null?{}:{ExpressionAttributeValues:{":r":revision}})}}];
    if(revision==null && guestID)items.push({Put:{TableName,Item:{id:"claim#"+guestID,user},
      ConditionExpression:"attribute_not_exists(id)"}});
    try{await db.send(new TransactWriteCommand({TransactItems:items}));}
    catch(error){error.conflict=error.name==="TransactionCanceledException";throw error;}
  }
  async function history(){
    const row=(await db.send(new GetCommand({TableName,Key:{id:"history#"+user},ConsistentRead:true}))).Item??{};
    const {id,...days}=row;
    return days;
  }
  async function settle(points,total,correct){
    const Users=process.env.MLB_KRILLION_USERS_TABLE;
    if(!Users)throw Error("Diamond points storage is unavailable");
    const saved=await read();
    if(saved?.points!=null)return saved.points;
    if(saved?.run?.picks.length!==7 || saved.boardHash!==boardHash)throw Error("Incomplete flight");
    try{
      await db.send(new TransactWriteCommand({TransactItems:[
        {Update:{TableName,Key,ConditionExpression:"revision = :r AND attribute_not_exists(points)",
          UpdateExpression:"SET points = :p",ExpressionAttributeValues:{":p":points,":r":saved.revision}}},
        {Update:{TableName,Key:{id:"history#"+user},UpdateExpression:"SET #day=:flight",
          ExpressionAttributeNames:{"#day":day},ExpressionAttributeValues:{":flight":[total,correct]}}},
        {Update:{TableName:Users,Key:{id:user},ConditionExpression:"attribute_exists(id)",
          UpdateExpression:"ADD gridiron :p",ExpressionAttributeValues:{":p":points}}}
      ]}));
    }catch(error){const result=await read();if(result?.points!=null)return result.points;throw error;}
    return points;
  }
  return {read,save,settle,history};
}
