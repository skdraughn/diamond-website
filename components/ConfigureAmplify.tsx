// components/ConfigureAmplify.tsx
"use client";

import "aws-amplify/auth/enable-oauth-listener";
import { Amplify } from "aws-amplify";
import awsmobile from "@/src/aws-exports"; // Adjust path if needed

const clientId=process.env.NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID;
const domain=process.env.NEXT_PUBLIC_DIAMOND_AUTH_DOMAIN;
const webConfig=process.env.NEXT_PUBLIC_MLB_KRILLION_ENABLED==="1" && clientId && domain ? {...awsmobile,aws_user_pools_web_client_id:clientId,oauth:{
  domain,scope:["openid","email","profile"],responseType:"code",
  redirectSignIn:"https://www.diamondtrivia.app/mlb-krillion",
  redirectSignOut:"https://www.diamondtrivia.app/mlb-krillion",
}} : awsmobile;
Amplify.configure(webConfig, { ssr: true });

export default function ConfigureAmplify() {
  return null;
}
