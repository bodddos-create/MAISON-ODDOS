"use client";
import {useEffect,useRef,useState} from "react";
import {localSignals,registryKey,isBrowserId} from "../../lib/security-device.mjs";
import WindowsAgent from "./WindowsAgent";

const Badge=({state,children})=><span className={"securityBadge "+state}>{children}</span>;
const Row=({label,state,children})=><div className="deviceCheck"><span>{label}</span><Badge state={state}>{children}</Badge></div>;
const columns="browser_id,label,platform,browser,device_type,created_at";
const table="security_device_registry";

export default function DeviceSecurity({sb}){
  const [signals,setSignals]=useState(null), [aal,setAal]=useState(null);
  const [devices,setDevices]=useState([]), [localId,setLocalId]=useState(null);
  const [owner,setOwner]=useState(null), [label,setLabel]=useState("");
  const [busy,setBusy]=useState(true), [message,setMessage]=useState(""), [loaded,setLoaded]=useState(false);
  const generation=useRef(0);
  const known=devices.some(d=>d.browser_id===localId);
  async function load(){
    const seq=++generation.current;
    setBusy(true);setMessage("");setLoaded(false);setDevices([]);setOwner(null);setLocalId(null);setAal(null);
    const snapshot=localSignals(window);setSignals(snapshot);
    try{
      const {data,error}=await sb.auth.getUser();
      if(error||!data?.user) throw new Error("Session non vérifiée.");
      const uid=data.user.id;
      const [auth,list]=await Promise.all([
        sb.auth.mfa.getAuthenticatorAssuranceLevel(),
        sb.from(table).select(columns).eq("user_id",uid).order("created_at",{ascending:false}).limit(100)
      ]);
      if(seq!==generation.current)return;
      if(list.error)throw new Error("Registre indisponible.");
      let id=null;
      try{const value=localStorage.getItem(registryKey(uid));if(isBrowserId(value))id=value;}catch{}
      setAal(auth.error?null:auth.data?.currentLevel||null);
      setOwner(uid);setLocalId(id);setDevices(list.data||[]);setLoaded(true);
      setLabel(snapshot.type+" – "+snapshot.os);
    }catch{if(seq===generation.current)setMessage("Contrôle indisponible. Réessayez ou reconnectez-vous.");}
    finally{if(seq===generation.current)setBusy(false);}
  }
  useEffect(()=>{load();return()=>{generation.current++;};},[]);
  async function register(){
    if(!owner||!loaded||!signals?.secure||!signals.crypto||!label.trim()||known||busy)return;
    const seq=++generation.current;setBusy(true);setMessage("");
    try{
      const user=await sb.auth.getUser();
      if(user.error||user.data?.user?.id!==owner)throw new Error("Session modifiée.");
      const id=crypto.randomUUID();
      // The marker is not a credential and is not fingerprinting. Store only on explicit registration.
      localStorage.setItem(registryKey(owner),id);
      const {error}=await sb.from(table).insert({user_id:owner,browser_id:id,label:label.trim().slice(0,80),platform:signals.os,browser:signals.browser,device_type:signals.type});
      if(error){if(localStorage.getItem(registryKey(owner))===id)localStorage.removeItem(registryKey(owner));throw error;}
      if(seq===generation.current){await load();if(generation.current===seq+1)setMessage("Navigateur enregistré dans votre registre.");}
    }catch{if(seq===generation.current)setMessage("Enregistrement impossible. Vérifiez la session et le stockage local.");}
    finally{if(seq===generation.current)setBusy(false);}
  }
  async function remove(id){
    if(!owner||busy||!loaded||!isBrowserId(id))return;
    if(!window.confirm("Retirer ce navigateur du registre ? Ses sessions ne seront pas fermées."))return;
    const seq=++generation.current;setBusy(true);setMessage("");
    try{
      const user=await sb.auth.getUser();
      if(user.error||user.data?.user?.id!==owner)throw new Error("Session modifiée.");
      const {error}=await sb.from(table).delete().eq("user_id",owner).eq("browser_id",id);
      if(error)throw error;
      try{if(localStorage.getItem(registryKey(owner))===id)localStorage.removeItem(registryKey(owner));}catch{}
      if(seq===generation.current){await load();if(generation.current===seq+1)setMessage("Registre actualisé.");}
    }catch{if(seq===generation.current)setMessage("Suppression impossible. Réessayez.");}
    finally{if(seq===generation.current)setBusy(false);}
  }
  return <section className="securityPanel devicePanel">
    <div className="deviceHeader"><div><h2>Sécurité de mon appareil</h2><p>Oddos Device Security · Diagnostic indicatif</p></div><Badge state="unknown">Intégrité non vérifiée</Badge></div>
    <p>Les signaux du navigateur ne prouvent pas qu’un appareil est sain. Aucun historique, position ou inventaire de logiciels n’est collecté. Vous pouvez importer volontairement le rapport local Windows.</p>
    {signals&&<div className="deviceGrid"><div>
      <h3>{signals.type} · {signals.os}</h3><p>Navigateur : {signals.browser} (détection indicative)</p>
      <Row label="Connexion HTTPS" state={signals.secure?"present":"missing"}>{signals.secure?"Contexte sécurisé":"Non sécurisé"}</Row>
      <Row label="Fonctions cryptographiques" state={signals.crypto?"present":"unknown"}>{signals.crypto?"Disponibles":"Non vérifiées"}</Row>
      <Row label="Double authentification de la session" state={aal==="aal2"?"present":"unknown"}>{aal==="aal2"?"Vérifiée (AAL2)":aal==="aal1"?"Non vérifiée (AAL1)":"Non déterminée"}</Row>
      <Row label="Navigateur inscrit au registre" state={known?"present":"unknown"}>{!loaded?"Non vérifié":known?"Enregistré":"Non enregistré"}</Row>
    </div><div><h3>Contrôles non vérifiables par le navigateur</h3>
      {["Virus et logiciels malveillants","Antivirus et pare-feu","Mises à jour du système","Intégrité et chiffrement"].map(x=><Row key={x} label={x} state="unknown">Agent local requis</Row>)}
    </div></div>}
    <WindowsAgent os={signals?.os}/>
    <div className="deviceRegistry"><h3>Mes navigateurs enregistrés</h3>
    <p>Registre informatif, limité à votre compte direction. Chaque navigateur doit être inscrit séparément. Effacer ses données locales le rend méconnaissable ; ce registre n’accorde ni ne bloque aucun accès.</p>
    {busy&&<p role="status">Vérification en cours…</p>}
    {message&&<p role="status">{message}</p>}
    {loaded&&<>{devices.length?<ul className="deviceList">{devices.map(d=><li key={d.browser_id}><div><strong>{d.label}</strong><small>{d.device_type} · {d.platform} · {d.browser} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</small>{d.browser_id===localId&&<Badge state="present">Ce navigateur</Badge>}</div><button className="secondary" disabled={busy} onClick={()=>remove(d.browser_id)}>Retirer</button></li>)}</ul>:<p>Aucun navigateur enregistré.</p>}
    {!known&&<div className="deviceRegister"><label htmlFor="deviceLabel">Nom de ce navigateur</label><input id="deviceLabel" type="text" maxLength={80} value={label} onChange={e=>setLabel(e.target.value)}/><button disabled={busy||!signals?.secure||!signals?.crypto||!label.trim()} onClick={register}>Enregistrer ce navigateur</button></div>}</>}
    <div className="securityActions"><button className="secondary" disabled={busy} onClick={load}>Relancer le diagnostic</button></div>
    <p><strong>En cas de doute :</strong> quittez Pilotage, utilisez un autre appareil sûr, faites analyser le premier et changez vos identifiants si nécessaire.</p></div>
  </section>;
}
