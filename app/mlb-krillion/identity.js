"use client";
import {useState,useEffect} from "react";
import {getCurrentUser} from "aws-amplify/auth";
import {Hub} from "aws-amplify/utils";

export function useDiamondIdentity(){
  const [identity,setIdentity]=useState({loading:true,dbUser:null});
  useEffect(()=>{
    let current=true;
    async function refresh(){
      let dbUser=null;
      try {const user=await getCurrentUser(); dbUser={id:user.userId};}
      catch(error){if(error.name!=="UserUnAuthenticatedException") console.warn("Diamond session unavailable",error.name);}
      if(current)setIdentity({loading:false,dbUser});
    }
    const unsubscribe=Hub.listen("auth",refresh);
    refresh();
    return ()=>{current=false; unsubscribe();};
  },[]);
  return identity;
}
