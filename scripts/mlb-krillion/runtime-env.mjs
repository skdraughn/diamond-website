import {appendFile} from "node:fs/promises";
if(process.env.NEXT_PUBLIC_MLB_KRILLION_ENABLED==="1"){
  const fields=["MLB_KRILLION_USERS_TABLE","MLB_KRILLION_ATTEMPTS_TABLE","MLB_KRILLION_BOARD_BUCKET","MLB_KRILLION_SECRET_ARN","NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID","NEXT_PUBLIC_DIAMOND_AUTH_DOMAIN"];
  const lines=fields.map(key=>{
    const value=process.env[key];
    if(!value || !/^[a-zA-Z0-9:/_.-]+$/.test(value))throw Error("Missing or invalid Diamond resource identifier: "+key);
    return key+"="+value;
  });
  await appendFile(".env.production","\n"+lines.join("\n")+"\n");
}
