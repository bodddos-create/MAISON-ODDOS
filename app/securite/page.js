"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import PilotageFrame from "../PilotageFrame";
import DeviceSecurity from "./DeviceSecurity";
import { inspectMessage } from "../../lib/security-mail.mjs";
import "./security.css";

const sb=createClient("https://ldwgsogeqreywbqulqyj.supabase.co","sb_publishable_heJuVcHJZcNkQm2w5Q2dIA_bUTPZTOE");
const labels={present:"Enregistrement trouvé",missing:"Absent sur ce nom",multiple:"Plusieurs enregistrements",unknown:"Contrôle indisponible",null_mx:"Pas de réception mail"};
const Badge=({state,children})=><span className={"securityBadge "+state}>{children || labels[state] || state}</span>;
export default function SecurityPage(){
  const generation=useRef(0);
  const [report,setReport]=useState(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(true);
  const [sample,setSample]=useState("");
  const [notices,setNotices]=useState(null);
  async function check(){
    const version=++generation.current;
    setBusy(true);setMessage("");setReport(null);
    try {
      const {data}=await sb.auth.getSession();
      if(version!==generation.current)return;
      if(!data.session){setMessage("Connectez-vous avec votre compte direction.");return;}
      const res=await fetch("/api/securite",{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
      const result=await res.json();
      if(version!==generation.current)return;
      if(!res.ok){setMessage(result.error || "Contrôle indisponible.");return;}
      setReport(result);
    } catch {if(version===generation.current)setMessage("Connexion au service de sécurité impossible.");}
    finally{if(version===generation.current)setBusy(false);}
  }
  useEffect(()=>{
    check();
    const {data:{subscription}}=sb.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"){generation.current++;setBusy(false);setReport(null);setSample("");setNotices(null);setMessage("Session terminée.");}
    });
    return ()=>{generation.current++;subscription.unsubscribe();};
  },[]);
  return <PilotageFrame current="securite" title="Centre de sécurité" subtitle="Protection des accès et de la messagerie" actions={<button disabled={busy} onClick={check}>{busy?"Contrôle en cours…":"Actualiser"}</button>}>
    <div className="securityDeck">
      {busy && <p role="status">Vérification des accès et des domaines…</p>}
      {message && <div className="securityPanel" role="alert">{message} <a href="/">Retour au pilotage</a></div>}
      {report && <>
        <div className="securityCards">
          <section className="securityPanel"><h2>Double authentification</h2><Badge state={report.mfa===true?"present":report.mfa===false?"missing":"unknown"}>{report.mfa===true?"Facteur vérifié enregistré":report.mfa===false?"Aucun facteur vérifié":"Non vérifié"}</Badge><p>État du compte connecté, pas une preuve de protection de tous les comptes.</p></section>
          <section className="securityPanel"><h2>Messageries</h2><Badge state="unknown">Non connectées</Badge><p>Les journaux, quarantaines et alertes automatiques nécessitent la connexion des hébergeurs e-mail.</p></section>
          <section className="securityPanel"><h2>Surveillance continue</h2><Badge state="unknown">À configurer</Badge><p>Les vérifications DNS sont réalisées à la demande. Aucun blocage automatique n’est activé.</p></section>
        </div>
        <DeviceSecurity sb={sb}/>
        <section className="securityPanel"><h2>Authentification des domaines e-mail</h2><p>Contrôle public DNS : les serveurs MX indiquent la destination du courrier entrant, pas les connexions aux boîtes. La présence d’un enregistrement ne garantit pas sa validité ni la protection effective des messages. Une politique de domaine parent peut s’appliquer aux sous-domaines.</p>
          <div className="securityTableWrap"><table className="securityTable"><thead><tr><th>Domaine</th><th>Réception (MX)</th><th>SPF</th><th>DMARC</th><th>DKIM</th></tr></thead><tbody>{report.domains.map(d=><tr key={d.domain}><th>{d.domain}<small>{new Date(d.checkedAt).toLocaleString("fr-FR")}</small></th><td>{d.mx?<><Badge state={d.mx.state}/>{d.mx.exchanges.map(x=><small key={x}>{x}</small>)}</>:<Badge state="unknown"/>}</td><td><Badge state={d.spf}/></td><td><Badge state={d.dmarc}/><small>{d.policy==="none"?"Observation uniquement":d.policy==="reject"?"Rejet demandé":d.policy==="quarantine"?"Quarantaine demandée":"Politique non déterminée"}</small></td><td>{d.dkim.length?d.dkim.map(k=><div key={k.selector}>{k.selector} <Badge state={k.status}/></div>):<Badge state="unknown">Sélecteurs à configurer</Badge>}</td></tr>)}</tbody></table></div>
        </section>
        <section className="securityPanel"><h2>Vérifier un message suspect</h2><p>Collez uniquement les passages nécessaires, sans données confidentielles. Analyse indicative sur cet appareil, sans envoi du texte au serveur.</p><label htmlFor="mailSample">Extrait du message ou de son objet</label><textarea id="mailSample" value={sample} maxLength={20000} rows={6} onChange={e=>{setSample(e.target.value);setNotices(null);}} placeholder="Exemple : merci de régler sur notre nouveau RIB…"/>
          <div className="securityActions"><button disabled={!sample.trim()} onClick={()=>setNotices(inspectMessage(sample))}>Analyser les signaux</button><button className="secondary" onClick={()=>{setSample("");setNotices(null);}}>Effacer</button></div>
          {notices && <div aria-live="polite">{notices.length?<ul>{notices.map(n=><li key={n.label}><Badge state={n.level==="high"?"missing":"unknown"}>{n.level==="high"?"Vigilance forte":"Vigilance"}</Badge> {n.label}</li>)}</ul>:<p>Aucun signal textuel repéré. Cela ne prouve pas que le message est sûr.</p>}</div>}
        </section>
        <section className="securityPanel"><h2>En cas de doute</h2><ol><li>Ne pas cliquer, ouvrir ou répondre.</li><li>Confirmer tout changement de RIB via le numéro de téléphone déjà connu.</li><li>Si un compte est suspect : utiliser un appareil sûr, prévenir la direction, révoquer les sessions et contacter l’hébergeur.</li></ol></section>
      </>}
    </div>
  </PilotageFrame>;
}
