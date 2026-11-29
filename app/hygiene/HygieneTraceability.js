"use client";

import { useEffect, useRef, useState } from "react";

const restaurants = { villa: "Villa Valleyre", parc: "La Maison du Parc" };
const fields = "id,created_at,product,lot,expiry,supplier_reference";
const pageSize = 20;

async function preparePhoto(file) {
  if (file.size > 25_000_000) throw new Error("La photo dépasse 25 Mo.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const limit = Math.min(1, 1800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * limit));
    canvas.height = Math.max(1, Math.round(image.height * limit));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.72, 0.55, 0.40]) {
      const photo = canvas.toDataURL("image/jpeg", quality);
      if (photo.startsWith("data:image/jpeg;base64,") && photo.length <= 1_000_000) return photo;
    }
    throw new Error("La photo est trop lourde. Cadrez uniquement l’étiquette.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function readSuggestions(text) {
  const lot = text.match(/\b(?:n[°ºo.]?\s*(?:de\s+)?)?lot\s*[:.\-]?\s*([A-Z0-9][A-Z0-9./-]{1,45})/i)?.[1];
  const match = text.match(/(?:DLC|DDM|EXP(?:IRATION)?|(?:consommer|avant)[^\n\d]{0,40})\s*[:.\-]?\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/i);
  if (!match) return { lot };
  const [, day, month, year] = match;
  const iso = (year.length === 2 ? "20" + year : year) + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
  const date = new Date(iso + "T00:00:00Z");
  return { lot, expiry: !Number.isNaN(+date) && date.toISOString().slice(0, 10) === iso ? iso : "" };
}

export default function HygieneTraceability({ client }) {
  const [restaurant, setRestaurant] = useState("villa");
  const [product, setProduct] = useState("");
  const [lot, setLot] = useState("");
  const [expiry, setExpiry] = useState("");
  const [supplier, setSupplier] = useState("");
  const [photo, setPhoto] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState([]);
  const [limit, setLimit] = useState(pageSize);
  const [revision, setRevision] = useState(0);
  const [listStatus, setListStatus] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [openedPhoto, setOpenedPhoto] = useState("");
  const [photoStatus, setPhotoStatus] = useState("");
  const recordId = useRef(null);
  const photoDialog = useRef(null);

  useEffect(() => {
    let active = true;
    client.from("hygiene_traceability").select(fields)
      .eq("restaurant", restaurant).order("created_at", { ascending: false })
      .order("id", { ascending: false }).limit(limit + 1).then(({ data, error }) => {
        if (!active) return;
        setListStatus(error ? "Chargement du registre impossible." : "");
        setEntries(data?.slice(0, limit) || []);
        setHasMore((data?.length || 0) > limit);
      });
    return () => { active = false; };
  }, [client, restaurant, limit, revision]);

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhoto("");
    setBusy(true);
    setNotice("Préparation de la photo…");
    let worker;
    try {
      const prepared = await preparePhoto(file);
      setPhoto(prepared);
      setNotice("Lecture de l’étiquette…");
      try {
        const { createWorker } = await import("tesseract.js");
        worker = await createWorker("fra");
        const { data } = await worker.recognize(prepared);
        const suggestions = readSuggestions(data.text);
        if (suggestions.lot) setLot(current => current || suggestions.lot);
        if (suggestions.expiry) setExpiry(current => current || suggestions.expiry);
        setNotice(suggestions.lot || suggestions.expiry ? "Vérifie les informations proposées avant d’enregistrer." : "Saisis le numéro de lot et la date visibles sur la photo.");
      } catch {
        setNotice("Lecture automatique indisponible. Tu peux saisir les informations à la main.");
      }
    } catch (error) {
      setNotice(error.message || "Impossible de lire ce fichier.");
    } finally {
      if (worker) worker.terminate().catch(() => {});
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    if (!product.trim() || !lot.trim()) {
      setNotice("Renseigne le produit et le numéro de lot.");
      return;
    }
    setBusy(true);
    setNotice("Enregistrement…");
    recordId.current ||= crypto.randomUUID();
    try {
      const { error } = await client.from("hygiene_traceability").insert({
        id: recordId.current, restaurant, product: product.trim(), lot: lot.trim(),
        expiry: expiry || null, supplier_reference: supplier.trim(), photo: photo || null,
      });
      if (error && error.code !== "23505") throw error;
      recordId.current = null;
      setProduct("");
      setLot("");
      setExpiry("");
      setSupplier("");
      setPhoto("");
      setNotice("Fiche enregistrée dans le registre partagé.");
      setRevision(value => value + 1);
    } catch {
      setNotice("Enregistrement impossible. Tes informations sont conservées dans le formulaire.");
    } finally {
      setBusy(false);
    }
  }

  async function viewPhoto(id) {
    setOpenedPhoto("");
    setPhotoStatus("Chargement…");
    photoDialog.current.showModal();
    const { data, error } = await client.from("hygiene_traceability").select("photo").eq("id", id).single();
    setOpenedPhoto(data?.photo || "");
    setPhotoStatus(error ? "Impossible de charger la photo." : data?.photo ? "" : "Aucune photo pour ce lot.");
  }

  return (
    <section id="tracabilite" className="hygieneTrace">
      <h2>Traçabilité des étiquettes</h2>
      <label>Établissement
        <select value={restaurant} disabled={busy} onChange={event => {
          setEntries([]);
          setHasMore(false);
          setLimit(pageSize);
          setListStatus("Chargement…");
          setRestaurant(event.target.value);
        }}>
          {Object.entries(restaurants).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <div className="hygieneTracePhoto">
            <label className="hygieneUpload">Photographier l’étiquette
              <input type="file" accept="image/*" capture="environment" onChange={choosePhoto} />
            </label>
            <label className="hygieneUpload">Choisir une image
              <input type="file" accept="image/*" onChange={choosePhoto} />
            </label>
          </div>
          {photo && <><img className="hygieneThumbnail" src={photo} alt="Aperçu de l’étiquette" /><button type="button" onClick={() => setPhoto("")}>Retirer la photo</button></>}
          <label>Produit<input required maxLength={150} value={product} onChange={event => setProduct(event.target.value)} /></label>
          <label>Numéro de lot<input required maxLength={100} value={lot} onChange={event => setLot(event.target.value)} /></label>
          <label>Date limite (DLC ou DDM)<input type="date" value={expiry} onChange={event => setExpiry(event.target.value)} /></label>
          <label>Fournisseur ou référence de livraison<input maxLength={150} value={supplier} onChange={event => setSupplier(event.target.value)} /></label>
          <button className="hygieneSave" type="submit">Enregistrer la fiche</button>
        </fieldset>
        <p role="status">{notice}</p>
      </form>
      <h3>Registre partagé</h3>
      {listStatus && <p role="status">{listStatus}</p>}
      {!listStatus && !entries.length && <p>Aucune fiche pour cet établissement.</p>}
      {entries.map(entry => (
        <article key={entry.id}>
          <strong>{entry.product} · Lot {entry.lot}</strong>
          <p>{[new Date(entry.created_at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }), entry.expiry && "Date limite " + entry.expiry.split("-").reverse().join("/"), entry.supplier_reference].filter(Boolean).join(" · ")}</p>
          <button type="button" onClick={() => viewPhoto(entry.id)}>Consulter la photo</button>
        </article>
      ))}
      {hasMore && <button type="button" onClick={() => setLimit(value => value + pageSize)}>Afficher plus de fiches</button>}
      <dialog ref={photoDialog} className="hygienePhotoDialog">
        <button type="button" onClick={() => photoDialog.current.close()}>Fermer</button>
        {photoStatus && <p role="status">{photoStatus}</p>}
        {openedPhoto && <img src={openedPhoto} alt="Photographie de l’étiquette du lot" />}
      </dialog>
    </section>
  );
}
