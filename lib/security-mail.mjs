// Analyse indicative, sans réseau ni stockage des messages.
export function inspectMessage(value) {
  const text = String(value || "").slice(0, 20000);
  const notices = [];
  if (/\b(rib|iban|coordonn[ée]es bancaires|compte bancaire|virement)\b/i.test(text))
    notices.push({level:"high", label:"Demande bancaire : confirmer par téléphone au numéro déjà connu du fournisseur."});
  if (/urgent|imm[ée]diat|dans l'heure|confidentiel|dernier avertissement/i.test(text))
    notices.push({level:"medium", label:"Pression ou urgence : prendre le temps de vérifier l'expéditeur."});
  if (/mot de passe|password|identifiants|code de s[ée]curit[ée]|connexion|v[ée]rifier votre compte/i.test(text))
    notices.push({level:"high", label:"Demande liée aux accès : ne transmettre aucun identifiant ou code."});
  if (/https?:\/\/[^\s]+/i.test(text))
    notices.push({level:"medium", label:"Lien présent : accéder au service depuis son adresse habituelle, sans cliquer."});
  if (/\.(exe|scr|bat|cmd|js|vbs|iso|msi)\b/i.test(text))
    notices.push({level:"high", label:"Nom de fichier potentiellement dangereux : ne pas ouvrir."});
  return notices;
}
