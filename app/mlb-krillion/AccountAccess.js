"use client";
import {useState} from "react";
import {Button,Stack,TextField} from "@mui/material";
import {signIn,signOut,confirmSignIn,signInWithRedirect} from "aws-amplify/auth";
import {useDiamondIdentity} from "./identity";
export default function AccountAccess(){
  const {dbUser,loading}=useDiamondIdentity();
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[challenge,setChallenge]=useState("");
  if(loading)return null;
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    setBusy(true);setMessage("");
    const fields=new FormData(event.currentTarget);
    try{
      const result=challenge? await confirmSignIn({challengeResponse:String(fields.get("answer"))}):
        await signIn({username:String(fields.get("username")).trim(),password:String(fields.get("password"))});
      if(result.isSignedIn){setOpen(false);setChallenge("");}
      else if(["CONFIRM_SIGN_IN_WITH_EMAIL_CODE","CONFIRM_SIGN_IN_WITH_SMS_CODE","CONFIRM_SIGN_IN_WITH_TOTP_CODE"].includes(result.nextStep.signInStep))setChallenge("Verification code");
      else {setMessage("Finish your account setup in the Diamond Trivia app, then sign in here.");setChallenge("");}
    }catch(error){setMessage(error.message || "Sign-in failed.");}
    finally{setBusy(false);}
  }
  if(dbUser)return <Button onClick={()=>signOut()}>Sign out of Diamond</Button>;
  if(!open)return <Button onClick={()=>setOpen(true)}>Sign in to Diamond</Button>;
  return <Stack component="form" onSubmit={submit} spacing={1} sx={{my:2,maxWidth:340}}>
    {challenge?<TextField label={challenge} name="answer" required autoComplete="one-time-code"/>:<>
      <TextField label="Diamond username or email" name="username" required autoComplete="username"/>
      <TextField type="password" label="Password" name="password" required autoComplete="current-password"/></>}
    {!challenge && process.env.NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID && process.env.NEXT_PUBLIC_DIAMOND_AUTH_DOMAIN &&
      ["Google","Apple"].map(provider=><Button key={provider} type="button" onClick={()=>
        signInWithRedirect({provider}).catch(()=>setMessage("Unable to open "+provider+" sign-in."))}>Continue with {provider}</Button>)}
    {message && <span role="alert">{message}</span>}
    <Button type="submit" disabled={busy}>{challenge?"Verify":"Sign in"}</Button>
  </Stack>;
}
