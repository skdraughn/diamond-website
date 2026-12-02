import {createHmac,timingSafeEqual} from "node:crypto";

export const guestCookie = "diamond-mlb-krillion";

function signature(payload,key){
  return createHmac("sha256",key).update(payload).digest("base64url");
}

export function sealGuest(state,key){
  const payload=Buffer.from(JSON.stringify(state)).toString("base64url");
  return payload+"."+signature(payload,key);
}

export function readGuest(value,day,key,practice=false){
  if(!value || value.length>4096)return null;
  const [payload,mac]=value.split(".");
  const expected=signature(payload,key);
  if(!mac || Buffer.byteLength(mac)!==expected.length || !timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))return null;
  const saved=JSON.parse(Buffer.from(payload,"base64url"));
  return saved.day===day && Boolean(saved.practice)===practice ? saved : null;
}
