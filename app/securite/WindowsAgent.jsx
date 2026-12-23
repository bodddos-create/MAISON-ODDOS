"use client";
import {useRef,useState} from "react";
import {MAX_REPORT_BYTES,parseWindowsReport,flagStatus,reportAge} from "../../lib/windows-security-report.mjs";

const download="/downloads/OddosDeviceSecurity-1.1.ps1";
const installCommand='powershell.exe -NoProfile -File ".\\OddosDeviceSecurity-1.1.ps1" -Install';
const hashCommand='Get-FileHash -Algorithm SHA256 ".\\OddosDeviceSecurity-1.1.ps1"';
const hash="f037e45d342a66f5f35f4aa8f5a1086dd389a0e52521f05d20cc7053208498eb";
const Badge=({state,children})=><span className={"securityBadge "+state}>{children}</span>;
function Check({label,state,children}){return <div className="deviceCheck"><span>{label}</span><Badge state={state}>{children}</Badge></div>;}
const flagText=v=>v===true?"Activé":v===false?"Désactivé":"Non vérifié";
const healthLabels={good:["present","Protection signalée correcte"],poor:["missing","Protection insuffisante"],snoozed:["missing","Protection suspendue"],not_monitored:["unknown","Non surveillée"]};
const dateText=v=>v?new Date(v).toLocaleString("fr-FR"):"Non vérifié";

export default function WindowsAgent({os}){
  const [report,setReport]=useState(null), [error,setError]=useState(""), [copyMessage,setCopyMessage]=useState("");
  const input=useRef(null), generation=useRef(0);
  async function importReport(event){
    const seq=++generation.current,file=event.target.files?.[0];
    setError("");setReport(null);event.target.value="";
    if(!file)return;
    try{
      if(file.size>MAX_REPORT_BYTES)throw new Error("Rapport trop volumineux.");
      const parsed=parseWindowsReport(await file.text());
      if(seq===generation.current)setReport(parsed);
    }catch(e){if(seq===generation.current)setError(e.message||"Impossible de lire le rapport.");}
  }
  async function copyCommand(){
    try{await navigator.clipboard.writeText(installCommand);setCopyMessage("Commande copiée.");}
    catch{setCopyMessage("Copiez la commande affichée manuellement.");}
  }
  return <div className="windowsAgent">
    <h3>Agent de sécurité Windows</h3>
    <p>Installer un outil local de contrôle en lecture seule sur un ordinateur Windows. Il ne fonctionne pas en arrière-plan et ne transmet rien automatiquement.</p>
    <div className="securityActions"><a className="agentDownload" href={download} download="OddosDeviceSecurity-1.1.ps1">Télécharger l’agent Windows 1.1</a><button type="button" className="secondary" onClick={()=>input.current?.click()}>Importer le rapport JSON</button></div>
    <input ref={input} type="file" accept=".json,application/json" hidden onChange={importReport}/>
    {os&&os!=="Windows"&&<p>Le téléchargement est prévu pour un ordinateur Windows, pas pour cet appareil.</p>}
    <details className="agentInstructions" open={!report}>
      <summary>Installation sous Windows</summary>
      <ol><li>Téléchargez le fichier, puis ouvrez son dossier dans l’Explorateur.</li><li>Ouvrez Windows PowerShell dans ce dossier et exécutez la commande suivante :</li></ol>
      <code className="agentCode">{installCommand}</code>
      <button type="button" className="secondary" onClick={copyCommand}>Copier la commande</button> <small role="status">{copyMessage}</small>
      <p>Un raccourci « Oddos Device Security » est ajouté au menu Démarrer du compte Windows. Un rapport JSON est généré et son dossier s’ouvre. Importez-le ci-dessus. Pour les prochains contrôles, ouvrez le raccourci.</p>
      <p><strong>Version 1.1 non signée :</strong> si Windows ou votre politique informatique refuse son exécution, demandez à votre administrateur de valider le script. Ne désactivez aucune protection pour le lancer. Certains résultats peuvent rester non vérifiés si les droits sont insuffisants.</p>
      <details><summary>Vérifier le fichier téléchargé (SHA-256)</summary><code className="agentCode">{hashCommand}</code><code className="agentCode">{hash}</code><p>L’empreinte doit correspondre. Elle vérifie la correspondance avec cette version du téléchargement, pas sa signature.</p></details>
      <p>Pour désinstaller, retirez le raccourci dans le menu Démarrer et le dossier OddosDeviceSecurity dans votre dossier LocalAppData après avoir conservé les rapports nécessaires.</p>
    </details>
    {error&&<p role="alert">{error}</p>}
    {!report&&<p><Badge state="unknown">Aucun rapport importé</Badge> Les contrôles Windows restent non vérifiés.</p>}
    {report&&<div className="agentResults">
      <h3>Rapport Windows importé</h3><p>Daté du {dateText(report.generatedAt)} · déclaratif, non attesté. En mémoire dans cette page uniquement.</p>
      {reportAge(report)>86400000&&<p role="alert"><Badge state="unknown">Rapport de plus de 24 h</Badge> Relancez l’agent.</p>}
      <Check label="Protection antivirus · Sécurité Windows" state={healthLabels[report.antivirusHealth]?.[0]||"unknown"}>{healthLabels[report.antivirusHealth]?.[1]||"Non vérifiée"}</Check>
      <Check label="Antivirus déclarés par Windows" state="unknown">{report.antivirusProviders===null?"Non vérifiés":report.antivirusProviders.length===0?"Aucun répertorié":String(report.antivirusProviders.length)+" répertorié(s)"}</Check>
      {report.antivirusProviders?.length>0&&<ul>{report.antivirusProviders.map((name,i)=><li key={i}>{name}</li>)}</ul>}
      <p>La liste ne certifie pas l’activité de chaque antivirus. L’état global est celui signalé par le Centre de sécurité Windows.</p>
      <Check label="Microsoft Defender" state={report.defenderEnabled===false&&report.antivirusHealth==="good"?"unknown":flagStatus(report.defenderEnabled)}>{report.defenderEnabled===false&&report.antivirusHealth==="good"?"Inactif · protection globale correcte":flagText(report.defenderEnabled)}</Check>
      <Check label="Protection en temps réel de Defender" state={report.realTimeEnabled===false&&report.antivirusHealth==="good"?"unknown":flagStatus(report.realTimeEnabled)}>{flagText(report.realTimeEnabled)}</Check>
      {report.defenderEnabled===false&&report.antivirusHealth!=="good"&&<p role="alert">Defender est inactif. Vérifiez la protection antivirus dans Sécurité Windows.</p>}
      {report.antivirusHealth===null&&report.antivirusProviders===null&&<p>Pour vérifier les antivirus tiers, téléchargez la version 1.1 et générez un nouveau rapport. Si ces contrôles restent indisponibles, vérifiez directement Sécurité Windows.</p>}
      <Check label="Menaces actives signalées par Defender" state={report.activeThreats>0?"missing":"unknown"}>{report.activeThreats===null?"Non vérifié":report.activeThreats===0?"0 signalée":String(report.activeThreats)+" signalée(s)"}</Check>
      {["domain","private","public"].map((k,i)=><Check key={k} label={"Pare-feu · "+["Domaine","Privé","Public"][i]} state={flagStatus(report.firewallProfiles?.[k])}>{flagText(report.firewallProfiles?.[k])}</Check>)}
      <Check label="Chiffrement du disque système (BitLocker)" state={flagStatus(report.systemDiskProtected)}>{report.systemDiskProtected===true?"Protection active":report.systemDiskProtected===false?"Protection inactive":"Non vérifié"}</Check>
      <dl className="agentDates"><dt>Signatures Defender</dt><dd>{dateText(report.signaturesAt)}</dd><dt>Dernière analyse rapide signalée</dt><dd>{dateText(report.lastQuickScanAt)}</dd><dt>Dernier correctif répertorié</dt><dd>{dateText(report.lastHotfixAt)}</dd></dl>
      <p>Le dernier correctif répertorié ne prouve pas que Windows est à jour. Ce rapport ne lance pas d’analyse antivirus et ne garantit pas l’intégrité de l’appareil, ni son identité.</p>
      <button type="button" className="secondary" onClick={()=>{generation.current++;setReport(null);setError("");}}>Effacer le rapport affiché</button>
    </div>}
  </div>;
}
