import {isGridironId} from "./playerIdentity.js";
import {tierMarkers} from "./rarity.js";
import { routePosition } from "./routeScale.js";
import { createHash } from "node:crypto";
import catalog from "./catalog.json" with { type: "json" };

import {legacyRoundMs} from "./roundTimer.js";
export const scoringVersion = 12;
export {easternDateKey as dayKey} from "../lib/dailyClock/core.js";
const normalize = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "");
const directory = Object.entries(catalog.players).map(
  ([id, [name, pos, first, last, games]]) => ({
    id,
    name,
    pos,
    first,
    last,
    games,
    search: normalize(name),
  }),
);
export const pickerPlayers = [...directory].sort((a,b)=>b.games-a.games).map(({id,name,pos,first,last})=>({id,name,pos,start:first,end:last}));
export function searchPlayers(input) {
  const q = normalize(input.trim());
  if (q.length < 3) return [];
  return directory
    .filter((p) => p.search.includes(q))
    .sort(
      (a, b) =>
        Number(b.search === q) - Number(a.search === q) || b.games - a.games,
    )
    .slice(0, 8)
    .map(({ id, name, pos, first, last }) => ({ id, name, pos, first, last }));
}
export function prepareBoard(data,day,basicPlayers=[]){
  if(data.day!==day || data.version!==scoringVersion || data.rounds?.length!==7)throw Error("Invalid daily flight");
  const canonical = data.idScheme === "gridiron";
  if (data.idScheme != null && !canonical) throw Error("Unknown Grillion ID scheme");
  if (canonical && !/^players_basic_[\w.-]+\.json(?:\.gz)?$/.test(data.playerFileName)) throw Error("Missing versioned basic catalog");
  const extra = canonical ? {
    ...Object.fromEntries(basicPlayers.map(p=>[p.id,[p.name,p.pos,p.start,p.end]])),
    ...data.extraPlayers,
  } : data.extraPlayers ?? {};
  const aliases = new Map();
  if (canonical) {
    for (const [id, player] of Object.entries(extra)) {
      if (!isGridironId(id) || !Array.isArray(player) || !player[0]) throw Error("Invalid Gridiron player " + id);
      const source = player[6];
      if (source) {
        if (aliases.has(source) || Object.hasOwn(extra, source)) throw Error("Ambiguous Grillion player " + source);
        aliases.set(source,id);
      }
    }
  }
  const extraDirectory=Object.entries(extra).map(([id,[name,pos,start,end]])=>({id,name,pos,start,end}));
  const prompts=data.rounds.map(p=>{
    if(!p.text || !p.stat || !Object.keys(p.answers??{}).length)throw Error("Empty daily prompt");
    for(const [id,e] of Object.entries(p.answers)){
      if(e.length>3 && !tierDistances.has(e[3]))throw Error("Invalid published tier for "+id);
      if(!(Object.hasOwn(data.extraPlayers ?? {},id) || (!canonical && Object.hasOwn(catalog.players,id))) || !Number.isFinite(e[0]) || !Number.isFinite(e[2]))throw Error("Invalid daily answer "+id);
    }
    return {...p,extraPlayers:extra};
  });
  return {prompts,extra,extraDirectory,canonical,aliases};
}
export function pack(day, version = 2) {
  const seed = createHash("sha256")
    .update("orbit-v1/" + day)
    .digest();
  const selected = Array.from({ length: 7 }, (_, i) => ({ i, key: seed[7 + i] }))
    .sort((a, b) => a.key - b.key)
    .map(
      ({ i }) =>
        catalog.prompts[i === 2 ? 21 + (seed[i] % 3) : i + 7 * (seed[i] % 3)],
    );
  if (version === 1) return selected;
  return selected.sort((a,b) => Object.keys(b.answers).length - Object.keys(a.answers).length);
}
const tierDistances=new Set(tierMarkers(100).map(([km])=>km));
const pools = new WeakMap();
function answerPool(prompt) {
  if(pools.has(prompt))return pools.get(prompt);
  const options=Object.entries(prompt.answers).map(([id,[value,season,frozenRecognition]])=>{
    const player=prompt.extraPlayers?.[id] ?? catalog.players[id];
    const name=player[0], recognition=frozenRecognition ?? player[5];
    if(!Number.isFinite(recognition))throw new Error("Missing recognizability for "+id);
    return {id,name,value,season,recognition};
  }).sort((a,b)=>b.recognition-a.recognition || a.name.localeCompare(b.name));
  const n=options.length;
  const lowest=options.at(-1).recognition;
  let rank=0;
  options.forEach((option,i)=>{
    if(i && option.recognition!==options[i-1].recognition)rank=i;
    const fraction=rank/n;
    option.rank=rank+1;
    option.percentile=Math.round(100*rank/Math.max(1,n-1));
    option.km=prompt.answers[option.id][3] ?? (option.recognition===lowest ? 100 : fraction<.35 ? 10 : fraction<.70 ? 20 : fraction<.90 ? 35 : 60);
  });
  const pool={options,byId:new Map(options.map(o=>[o.id,o]))};
  pools.set(prompt,pool);
  return pool;
}
export function score(prompt,id) {
  const evidence = prompt.answers[id];
  if (!evidence) {
    const player = prompt.extraPlayers?.[id] ?? catalog.players[id];
    const [first, last] = (prompt.range??"").split("–").map(Number);
    const outside = prompt.range && player && (player[2] > last || player[3] < first);
    const reason = outside ? `${player[0]} played outside this prompt’s ${prompt.range} window.` : prompt.range ? `No qualifying season in ${prompt.range}.` : "This player did not qualify.";
    return { id, km: 0, name: player?.[0] || null, valid: false, reason };
  }
  const pool=answerPool(prompt);
  const option=pool.byId.get(id);
  return {
    rarity:option.km,
    rank:option.rank,
    poolSize:pool.options.length,
    id,
    season: evidence[1],
    statLabel: prompt.stat,
    statValue: evidence[0],
    name: option.name,
    km:option.km,
    valid:true,
    evidence: [evidence[0] + " " + prompt.stat,evidence[1]].filter(Boolean).join(" · "),
  };
}
export function advance(run, action, now, prompt) {
  if (action.round !== run.picks.length) return;
  if (action.type === "next" && !run.deadline && run.picks.length < 7)
    run.deadline = now + (run.roundMs ?? legacyRoundMs);
  if (run.deadline && (now >= run.deadline || action.type === "pick")) {
    const expired = now >= run.deadline;
    if (!expired && (typeof action.id !== "string" || !Object.hasOwn(prompt.answers, action.id))) return;
    run.picks.push(expired ? null : action.id);
    run.deadline = null;
  }
}

export function chartCourse(results){
  let total=0,streak=0;
  return results.map(result=>{
    const start=total;
    total+=result.km;
    streak=result.valid ? streak+1 : 0;
    return {...result,leg:routePosition(total)-routePosition(start),launchKm:start,multiplier:1,streak};
  });
}

// The fallback percentile models flights through today's real answer pools.
export function projectedScores(prompts){
  let seed=9091;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const choices=prompts.map(prompt=>answerPool(prompt).options);
  return Array.from({length:512},()=>{
    const skill=random();
    let total=0;
    for(const options of choices){
      if(random()>.60+.38*skill)continue;
      const index=Math.floor(random()**(2.5-skill)*options.length);
      total+=options[index].km;
    }
    return total;
  }).sort((a,b)=>a-b);
}
export function roundAnswers(prompt,pick){
  const {options,byId}=answerPool(prompt);
  return {question:prompt.text,range:prompt.range,stat:prompt.stat,
    percentile:byId.get(pick)?.percentile??0,options};
}
