import {GetSecretValueCommand,SecretsManagerClient} from "@aws-sdk/client-secrets-manager";
import {randomBytes} from "node:crypto";
let secret;

export async function signingKey(){
  if(process.env.MLB_KRILLION_ATTEMPT_SECRET)return process.env.MLB_KRILLION_ATTEMPT_SECRET;
  if(process.env.MLB_KRILLION_SECRET_ARN){
    const client=new SecretsManagerClient({});
    secret??=client.send(new GetSecretValueCommand({SecretId:process.env.MLB_KRILLION_SECRET_ARN}))
      .then(row=>{if(!row.SecretString)throw Error("Empty signing key");return row.SecretString;})
      .catch(error=>{secret=undefined;throw error;});
    return secret;
  }
  if(process.env.NODE_ENV==="development")return globalThis.__diamondKrillionDevKey ??= randomBytes(32).toString("hex");
  throw Error("Diamond flight signing key is unavailable");
}
