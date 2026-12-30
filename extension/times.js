import BIK from "./bik-times.js";
import { ALBANIA_CITIES, ALBANIA_CITY_LABELS, getAlbanianTimesForDate } from "./albania-times.js";
export const KEYS = ["imsaku","sabahu","lindja","dreka","ikindia","akshami","jacia"];
export const LABELS = { imsaku:"Imsaku", sabahu:"Sabahu", lindja:"Lindja e Diellit", dreka:"Dreka", ikindia:"Ikindia", akshami:"Akshami", jacia:"Jacia" };
export const NOTIFY_KEYS = ["sabahu","dreka","ikindia","akshami","jacia"];
export const FRIDAY = { khutbah: "11:40", prayer: "12:00" };
export const CITIES = { Decan:["Deçan"], Gjakova:["Gjakovë"], Peja:["Pejë"], Prizreni:["Prizren"], Mitrovica:["Mitrovicë"], Sharri:["Sharr"], Ferizaj:["Ferizaj"], Gjilan:["Gjilan"], Prishtina:["Prishtinë"], FusheKosova:["Fushë Kosovë"], Podujeva:["Podujevë"], Vushtrri:["Vushtrri"], Presheva:["Preshevë"] };
export const AL_CITIES = Object.fromEntries(ALBANIA_CITIES.map(k=>[k,ALBANIA_CITY_LABELS[k]]));
export const DEFAULTS = { region:"ks", city:"Prishtina", alCity:"Tirane", notify:false, sound:true, beep:true, compact:false, offset:0, preAlert:0 };

export function cityLabel(s){ return s.region==="al" ? AL_CITIES[s.alCity] : CITIES[s.city]?.[0]; }

const toMin=t=>{const[h,m]=t.split(":").map(Number);return h*60+m};
const fmt=n=>`${String(Math.floor(n/60+24)%24).padStart(2,"0")}:${String(((n%60)+60)%60).padStart(2,"0")}`;

/** s = settings object ({region, city, alCity}) or a Kosovo city key (legacy). */
export function timesFor(date, s=DEFAULTS){
  if(typeof s==="string") s={region:"ks",city:s};
  const adj=Number(s.offset)||0;
  if(s.region==="al"){ const a=getAlbanianTimesForDate(date, s.alCity||"Tirane"),o={}; for(const k of KEYS) o[k]=fmt(toMin(a[k])+adj); return o; }
  const key=`${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  // Official BIK row for the day, shown unchanged: no city, season or manual correction.
  const row=BIK[key]; const out={};
  for(const k of KEYS) out[k]=row[k];
  return out;
}
export function atTime(date,hhmm){const[h,m]=hhmm.split(":").map(Number);const d=new Date(date);d.setHours(h,m,0,0);return d;}
export function nextPrayer(now,s){
  for(const off of [0,1]){const d=new Date(now);d.setDate(d.getDate()+off);const t=timesFor(d,s);
    for(const k of KEYS){const at=atTime(d,t[k]);if(at>now)return{key:k,at};}}
}
/** Currently running prayer period (the last time that has already started). */
export function currentPrayer(now,s){
  const t=timesFor(now,s); let cur="jacia";
  for(const k of KEYS) if(atTime(now,t[k])<=now) cur=k;
  return cur;
}
