import {S3Client,GetObjectCommand} from "@aws-sdk/client-s3";
import {GetSecretValueCommand,SecretsManagerClient} from "@aws-sdk/client-secrets-manager";
import {readFile} from "node:fs/promises";
import path from "node:path";
const root=path.join(process.cwd(),"data","mlb-krillion");
const s3=new S3Client({});
let secret;

export async function publicationBytes(folder,file){
  if(!process.env.MLB_KRILLION_BOARD_BUCKET)return readFile(path.join(root,folder,file));
  const data=await s3.send(new GetObjectCommand({Bucket:process.env.MLB_KRILLION_BOARD_BUCKET,
    Key:"mlb-krillion/v1/"+folder+"/"+file}));
  if(!data.ContentLength || data.ContentLength>4_000_000)throw Error("Invalid board file size");
  return Buffer.from(await data.Body.transformToByteArray());
}

export async function signingKey(){
  if(process.env.MLB_KRILLION_ATTEMPT_SECRET)return process.env.MLB_KRILLION_ATTEMPT_SECRET;
  if(process.env.MLB_KRILLION_SECRET_ARN){
    const client=new SecretsManagerClient({});
    secret??=client.send(new GetSecretValueCommand({SecretId:process.env.MLB_KRILLION_SECRET_ARN}))
      .then(row=>{if(!row.SecretString)throw Error("Empty signing key");return row.SecretString;})
      .catch(error=>{secret=undefined;throw error;});
    return secret;
  }
  if(process.env.NODE_ENV==="development")return "diamond-local-test-only";
  throw Error("Diamond flight signing key is unavailable");
}
