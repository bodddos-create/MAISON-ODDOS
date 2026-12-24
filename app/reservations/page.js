"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import PilotageFrame from "../PilotageFrame";

const sb = createClient(
  "https://ldwgsogeqreywbqulqyj.supabase.co",
  "sb_publishable_heJuVcHJZcNkQm2w5Q2dIA_bUTPZTOE",
);
const statusLabels = {
  pending: "À confirmer",
  confirmed: "Confirmée",
  cancelled: "Annulée",
  no_show: "Absent",
  completed: "Terminée",
};
const emailStatusLabels = {
  sending: "Envoi en cours",
  sent: "Accepté par Resend",
  delivered: "Livré au client",
  failed: "Échec d’envoi",
  bounced: "Adresse refusée",
  complained: "Signalé comme indésirable",
  suppressed: "Envoi bloqué",
};
const emailStatusLabel = (status) =>
  emailStatusLabels[status] || "Non suivi (ancienne réservation)";
const dayLabels = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const serviceLabels = ["Déjeuner", "Dîner"];
const timeValue = (value) => String(value || "").slice(0, 5);
const parisToday = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const csvValue = (value) => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const splitCustomerName = (value) => {
  // Le formulaire de réservation demande « Nom et prénom ».
  const parts = String(value ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return ["", parts[0] || ""];
  const isUpper = (part) => part === part.toLocaleUpperCase("fr") && part !== part.toLocaleLowerCase("fr");
  const trailing = parts.findIndex((part) => isUpper(part));
  if (trailing > 0 && parts.slice(trailing).every(isUpper)) {
    return [parts.slice(0, trailing).join(" "), parts.slice(trailing).join(" ")];
  }
  let surnameLength = 1;
  while (surnameLength < parts.length - 1 && isUpper(parts[surnameLength]) && isUpper(parts[0])) surnameLength++;
  return [parts.slice(surnameLength).join(" "), parts.slice(0, surnameLength).join(" ")];
};
const euro = (value) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(value || 0));
const menuBucket = "business-documents";
const maxMenuSize = 10 * 1024 * 1024;

async function validateMenuPdf(file) {
  if (!file) return;
  if (file.size > maxMenuSize || file.size === 0) throw new Error("Le PDF doit faire moins de 10 Mo.");
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (header !== "%PDF-") throw new Error("Sélectionnez un véritable fichier PDF.");
}

function ServiceCalendar({ selected, today, bookedDays, isClosed, onSelect }) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [year, selectedMonth] = selected.split("-").map(Number);
  const month = new Date(Date.UTC(year, selectedMonth - 1 + offset, 1));
  const leading = (month.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  const dayFormat = { timeZone: "UTC", dateStyle: "full" };
  function choose(date) {
    onSelect(date);
    setOffset(0);
    setOpen(false);
  }
  return <div className="reservationCalendar">
    <div className="reservationCalendarControls">
      <button type="button" className="secondary" aria-expanded={open} aria-controls="reservation-calendar" onClick={() => { setOpen(!open); setOffset(0); }}>Choisir une date</button>
      {selected !== today && <button type="button" className="secondary" onClick={() => choose(today)}>Aujourd’hui</button>}
    </div>
    {open && <div id="reservation-calendar" className="reservationCalendarPanel">
      <div className="reservationCalendarControls">
        <button type="button" className="secondary" aria-label="Mois précédent" onClick={() => setOffset(offset - 1)}>‹</button>
        <strong aria-live="polite">{month.toLocaleDateString("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" })}</strong>
        <button type="button" className="secondary" aria-label="Mois suivant" onClick={() => setOffset(offset + 1)}>›</button>
      </div>
      <div className="reservationCalendarDays">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => <span key={day} aria-hidden="true">{day}</span>)}
        {Array.from({ length: leading }, (_, i) => <span key={`space-${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const day = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), i + 1));
          const date = day.toISOString().slice(0, 10);
          const booked = bookedDays.has(date);
          const closed = isClosed(date, day.getUTCDay());
          return <button type="button" key={date} style={closed ? { background: "#ffe58a", color: "#302600" } : undefined} aria-pressed={date === selected} aria-current={date === today ? "date" : undefined}
            aria-label={`${day.toLocaleDateString("fr-FR", dayFormat)}${closed ? ", fermé" : ""}${booked ? ", avec réservations" : ""}`}
            onClick={() => choose(date)}>{i + 1}{booked && <span className="reservationCalendarDot" aria-hidden="true" />}</button>;
        })}
      </div>
      <small><span className="reservationCalendarLegend" aria-hidden="true" /> Réservations enregistrées</small>
      <small style={{display:"block"}}><span aria-hidden="true" style={{display:"inline-block",width:"1em",height:".8em",background:"#ffe58a",borderRadius:3}} /> Fermé sur la période choisie</small>
    </div>}
  </div>;
}

export default function ReservationsAdmin() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(undefined);
  const [mailId, setMailId] = useState("");
  const [mailBusy, setMailBusy] = useState(false);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("confirmer");
    const id = requested || sessionStorage.getItem("reservationFromMail");
    sessionStorage.removeItem("reservationFromMail");
    if (id && /^[a-f0-9-]{36}$/i.test(id)) setMailId(id);
  }, []);
  const [blocks, setBlocks] = useState([]);
  const [blocking, setBlocking] = useState(false);
  const [reservations, setReservations] = useState([]);
  const [establishments, setEstablishments] = useState([]);
  const [services, setServices] = useState([]);
  const [settings, setSettings] = useState([]);
  const [exceptions, setExceptions] = useState([]);
  const [view, setView] = useState("service");
  const [selectedEstablishment, setSelectedEstablishment] = useState("");
  const [reservationEstablishment, setReservationEstablishment] = useState("all");
  const [chosenDate, setChosenDate] = useState("");
  const [servicePeriod, setServicePeriod] = useState("all");
  const [filter, setFilter] = useState("upcoming");
  const [today, setToday] = useState(parisToday);
  const [projectionRestaurant, setProjectionRestaurant] = useState("all");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState("default");
  const [closure, setClosure] = useState({ exception_date: "", service_scope: "all", note: "" });
  const [commercial, setCommercial] = useState({
    establishment_id: "", reservation_date: "", service_scope: "midi",
    reservation_time: "12:00", reservation_type: "standard", status: "confirmed",
    party_size: "2", customer_name: "", phone: "", email: "", notes: "", sold_amount: "", menu_label: "",
  });
  const [menuFile, setMenuFile] = useState(null);
  const [menuInputKey, setMenuInputKey] = useState(0);
  const [editingSale, setEditingSale] = useState(null);
  const [editingNote, setEditingNote] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamForm, setTeamForm] = useState({
    full_name: "",
    email: "",
    password: "",
    establishment_id: "",
  });
  const reservationIds = useRef(new Set());
  const alertsEnabledRef = useRef(false);
  const audioContextRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(parisToday()), 60000);
    const refreshDate = () => setToday(parisToday());
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);

  useEffect(() => {
    sb.auth.getUser().then(async ({ data }) => {
      const currentUser = data?.user || null;
      setUser(currentUser);
      if (!currentUser) {
        setProfile(null);
        return;
      }
      const { data: currentProfile } = await sb
        .from("profiles")
        .select("user_id,full_name,role,establishment_id")
        .eq("user_id", currentUser.id)
        .maybeSingle();
      setProfile(currentProfile || null);
    });
    const enabled = window.localStorage.getItem("reservation-alerts-enabled") === "true";
    alertsEnabledRef.current = enabled;
    setAlertsEnabled(enabled);
    if ("Notification" in window) setNotificationPermission(Notification.permission);
  }, []);

  async function load() {
    setLoading(true);
    const results = await Promise.all([
      sb.from("reservations").select("*").order("reservation_date", { ascending: true }).order("reservation_time", { ascending: true }),
      sb.from("establishments").select("id,name").eq("active", true).order("name"),
      sb.from("reservation_services").select("*").order("weekday").order("start_time"),
      sb.from("reservation_settings").select("*"),
      sb.from("reservation_exceptions").select("*").order("exception_date"),
      sb.from("reservation_email_blocks").select("establishment_id,email"),
    ]);
    const firstError = results.find((result) => result.error)?.error;
    if (firstError) setMessage(`Erreur : ${firstError.message}`);
    setReservations(results[0].data || []);
    reservationIds.current = new Set((results[0].data || []).map((item) => item.id));
    setEstablishments(results[1].data || []);
    setServices(results[2].data || []);
    setSettings(results[3].data || []);
    setExceptions(results[4].data || []);
    setBlocks(results[5].data || []);
    setSelectedEstablishment((current) => current || results[1].data?.[0]?.id || "");
    setCommercial((current) => ({
      ...current, establishment_id: current.establishment_id || results[1].data?.[0]?.id || "",
    }));
    setLoading(false);
  }

  useEffect(() => {
    if (user && profile) load();
  }, [user, profile]);

  const isManagement = ["direction", "administratif"].includes(profile?.role);
  const isReservationStaff = profile?.role === "reservation_staff";

  const names = useMemo(
    () => Object.fromEntries(establishments.map((item) => [item.id, item.name])),
    [establishments],
  );

  async function playReservationSound() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      const context = audioContextRef.current || new AudioContext();
      audioContextRef.current = context;
      if (context.state !== "running") {
        await Promise.race([context.resume(), new Promise((resolve) => window.setTimeout(resolve, 750))]);
      }
      if (context.state !== "running") return false;
      const now = context.currentTime;
      [0, 0.26, 0.52, 1.05, 1.31, 1.57].forEach((delay, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + delay;
        oscillator.type = "triangle";
        oscillator.frequency.value = [740, 988, 1175][index % 3];
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.82, start + 0.025);
        gain.gain.setValueAtTime(0.82, start + 0.13);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.23);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(start);
        oscillator.stop(start + 0.24);
      });
      return true;
    } catch (error) {
      console.warn("reservation sound", error);
      return false;
    }
  }

  const pendingAlertsCount = reservations.filter((item) =>
    item.status === "pending" && item.reservation_date >= today &&
    (isManagement || (item.establishment_id === profile?.establishment_id &&
      item.reservation_type !== "privatisation")),
  ).length;
  const hasPendingAlerts = pendingAlertsCount > 0;

  useEffect(() => {
    if (!alertsEnabled || !hasPendingAlerts) return;
    const timer = window.setInterval(() => { void playReservationSound(); }, 8000);
    return () => window.clearInterval(timer);
  }, [alertsEnabled, hasPendingAlerts]);

  async function activateAlerts() {
    // Unlock audio during the click, before a notification prompt can consume it.
    const sound = playReservationSound();
    window.localStorage.setItem("reservation-alerts-enabled", "true");
    alertsEnabledRef.current = true;
    setAlertsEnabled(true);
    let permission = "unsupported";
    if ("Notification" in window) {
      permission = Notification.permission;
      try {
        if (permission === "default") permission = await Notification.requestPermission();
      } catch {
        permission = "unsupported";
      }
      setNotificationPermission(permission);
    }
    const played = await sound;
    setMessage(played
      ? "Sonnerie activée et test joué. Gardez cette page ouverte."
      : "Le navigateur n’a pas pu jouer la sonnerie. Vérifiez le son de l’onglet et cliquez sur Tester la sonnerie.");
  }

  async function testReservationSound() {
    const played = await playReservationSound();
    setMessage(played
      ? "Test joué. Si le son est faible, augmentez le volume de l’appareil."
      : "Le navigateur n’a pas pu jouer la sonnerie. Vérifiez le son de cet onglet.");
  }

  useEffect(() => {
    if (!user || loading) return undefined;
    let stopped = false;

    const checkNewReservations = async () => {
      const { data, error } = await sb
        .from("reservations")
        .select("*")
        .order("reservation_date", { ascending: true })
        .order("reservation_time", { ascending: true });
      if (stopped || error || !data) return;
      const newReservations = data.filter((item) => !reservationIds.current.has(item.id));
      data.forEach((item) => reservationIds.current.add(item.id));
      setReservations(data);
      if (!newReservations.length || !alertsEnabledRef.current) return;

      if (newReservations.some((item) => item.status === "pending" && item.reservation_date >= parisToday() &&
        (isManagement || (item.establishment_id === profile?.establishment_id && item.reservation_type !== "privatisation")))) {
        void playReservationSound();
      }
      const latest = newReservations[newReservations.length - 1];
      const restaurantName = names[latest.establishment_id] || "Maison Oddos";
      const title = newReservations.length > 1
        ? `${newReservations.length} nouvelles réservations`
        : `Nouvelle réservation — ${restaurantName}`;
      const body = newReservations.length > 1
        ? "Ouvrez le tableau pour les valider."
        : `${latest.customer_name} · ${latest.party_size} pers. · ${latest.reservation_date} à ${timeValue(latest.reservation_time)}`;
      if ("Notification" in window && Notification.permission === "granted") {
        const notification = new Notification(title, { body, tag: `reservation-${latest.id}` });
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      }
      setMessage(`${title}. À confirmer dans la liste ci-dessous.`);
    };

    const timer = window.setInterval(checkNewReservations, 15000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") checkNewReservations();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user, loading, names, isManagement, profile?.establishment_id]);
  const restaurantReservations = reservations.filter((reservation) => (
    reservationEstablishment === "all" ||
    reservation.establishment_id === reservationEstablishment
  ));
  async function toggleBlock(item, remove) {
    const email = item.email.trim().toLowerCase();
    const establishment_id = item.establishment_id;
    const label = names[establishment_id];
    if (!window.confirm(remove ? "Autoriser à nouveau " + email + " à réserver chez " + label + " ?" :
      "Bannir " + email + " pour les prochaines réservations en ligne chez " + label + " ? Les réservations existantes seront conservées.")) return;
    setBlocking(true);
    try {
      const table = sb.from("reservation_email_blocks");
      const { error } = remove ? await table.delete().eq("establishment_id", establishment_id).eq("email", email)
        : await table.insert({ establishment_id, email });
      if (error && error.code !== "23505") throw error;
      setBlocks((list) => {
        const others = list.filter((b) => b.establishment_id !== establishment_id || b.email !== email);
        return remove ? others : [...others, { establishment_id, email }];
      });
      setMessage(remove ? "Adresse débloquée." : "Adresse bannie pour " + label + ".");
    } catch {
      window.alert("Modification impossible. Actualisez la page et vérifiez le statut de la réservation.");
    } finally { setBlocking(false); }
  }
  function blockButton(item) {
    if (!item.email?.trim() || item.reservation_type !== "standard") return null;
    const blocked = blocks.some((b) => b.establishment_id === item.establishment_id && b.email === item.email.trim().toLowerCase());
    if (!blocked && (item.status !== "no_show" || item.reservation_date > today)) return null;
    return <button type="button" disabled={blocking} className={blocked ? "secondary" : "banClientButton"} onClick={() => toggleBlock(item, blocked)}>
      {blocked ? "Débloquer cette adresse" : "Bannir ce client"}
    </button>;
  }
  const visible = restaurantReservations.filter((reservation) => {
    if (filter === "absent") return reservation.status === "no_show";
    if (reservation.reservation_date < today) return false;
    if (filter === "pending") return reservation.status === "pending";
    if (filter === "upcoming") return reservation.status !== "cancelled";
    return true;
  });
  const selectedSetting = settings.find((item) => item.establishment_id === selectedEstablishment) || {
    establishment_id: selectedEstablishment,
    online_enabled: true,
    booking_days_ahead: 180,
  };
  const selectedServices = services.filter((item) => item.establishment_id === selectedEstablishment);
  const selectedExceptions = exceptions.filter((item) => item.establishment_id === selectedEstablishment);
  const projected = reservations.filter((item) =>
    item.reservation_date >= today && item.status === "confirmed" &&
    item.sold_amount !== null && Number(item.sold_amount) > 0 &&
    (projectionRestaurant === "all" || item.establishment_id === projectionRestaurant),
  ).sort((a, b) => `${a.reservation_date} ${a.reservation_time}`.localeCompare(`${b.reservation_date} ${b.reservation_time}`));
  const projectedTotal = projected.reduce((sum, item) => sum + Number(item.sold_amount), 0);
  const projectedByMonth = Object.entries(projected.reduce((months, item) => {
    const month = item.reservation_date.slice(0, 7);
    months[month] = (months[month] || 0) + Number(item.sold_amount);
    return months;
  }, {}));

  async function attachMenuPdf(reservationId, file, previousPath = null) {
    await validateMenuPdf(file);
    const path = `commercial-menus/${reservationId}/${crypto.randomUUID()}.pdf`;
    const { error: uploadError } = await sb.storage.from(menuBucket)
      .upload(path, file, { contentType: "application/pdf", upsert: false });
    if (uploadError) throw new Error(`Envoi du PDF : ${uploadError.message}`);
    const { data, error } = await sb.from("reservations")
      .update({ menu_pdf_path: path, updated_at: new Date().toISOString() })
      .eq("id", reservationId).select().single();
    if (error || !data) {
      await sb.storage.from(menuBucket).remove([path]);
      throw new Error(error?.message || "Le PDF n’a pas pu être associé à la réservation.");
    }
    if (previousPath && previousPath !== path) {
      await sb.storage.from(menuBucket).remove([previousPath]);
    }
    return data;
  }

  async function openMenuPdf(path) {
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const { data, error } = await sb.storage.from(menuBucket).createSignedUrl(path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message || "lien impossible");
      if (tab) tab.location.href = data.signedUrl;
      else window.location.href = data.signedUrl;
    } catch (error) {
      tab?.close();
      setMessage(`PDF indisponible : ${error.message}`);
    }
  }

  async function saveSale(event) {
    event.preventDefault();
    if (!isManagement || !editingSale || saving) return;
    const amount = editingSale.sold_amount.trim() === "" ? null : Number(editingSale.sold_amount);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 9999999999.99)) {
      return setMessage("Saisissez un montant valide en euros.");
    }
    setSaving(true);
    setMessage("");
    try {
      if (editingSale.file) await validateMenuPdf(editingSale.file);
      const { data, error } = await sb.from("reservations")
        .update({ sold_amount: amount, menu_label: editingSale.menu_label.trim() || null, updated_at: new Date().toISOString() })
        .eq("id", editingSale.id).select().single();
      if (error || !data) throw new Error(error?.message || "Mise à jour impossible.");
      setReservations((items) => items.map((item) => item.id === data.id ? data : item));
      let updated = data;
      if (editingSale.file) {
        try {
          updated = await attachMenuPdf(data.id, editingSale.file, data.menu_pdf_path);
        } catch (uploadError) {
          setMessage(`Montant enregistré, mais PDF non joint : ${uploadError.message}. Réessayez ici.`);
          return;
        }
      }
      setReservations((items) => items.map((item) => item.id === updated.id ? updated : item));
      setEditingSale(null);
      setMessage("Prestation mise à jour.");
    } catch (error) {
      setMessage(`Erreur : ${error.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function createCommercialReservation(event) {
    event.preventDefault();
    if (!isManagement || saving) return;
    setMessage("");
    const sameService = reservations.filter((item) =>
      item.establishment_id === commercial.establishment_id &&
      item.reservation_date === commercial.reservation_date &&
      ["pending", "confirmed"].includes(item.status) &&
      (commercial.service_scope === "midi" ? timeValue(item.reservation_time) < "17:00" : timeValue(item.reservation_time) >= "17:00"),
    );
    const acceptExisting = commercial.reservation_type === "privatisation" && sameService.length > 0;
    if (acceptExisting && !window.confirm(
      `Ce service compte déjà ${sameService.length} réservation(s). Elles resteront actives. Avez-vous vérifié ces réservations avant de bloquer le service ?`,
    )) return;
    const soldAmount = commercial.sold_amount.trim() === "" ? null : Number(commercial.sold_amount);
    if (soldAmount !== null && (!Number.isFinite(soldAmount) || soldAmount < 0 || soldAmount > 9999999999.99)) {
      return setMessage("Saisissez un montant valide en euros.");
    }
    try {
      if (menuFile) await validateMenuPdf(menuFile);
    } catch (error) {
      return setMessage(`Erreur : ${error.message}`);
    }
    setSaving(true);
    const { data, error } = await sb.rpc("create_commercial_sale", {
      p_establishment_id: commercial.establishment_id,
      p_reservation_date: commercial.reservation_date,
      p_service_scope: commercial.service_scope,
      p_reservation_time: commercial.reservation_time,
      p_party_size: Number(commercial.party_size),
      p_customer_name: commercial.customer_name.trim(),
      p_phone: commercial.phone.trim(),
      p_email: commercial.email.trim() || null,
      p_notes: commercial.notes.trim() || null,
      p_reservation_type: commercial.reservation_type,
      p_status: commercial.status,
      p_accept_existing: acceptExisting,
      p_sold_amount: soldAmount,
      p_menu_label: commercial.menu_label.trim() || null,
    });
    if (error) {
      setSaving(false);
      return setMessage(`Erreur : ${error.message}`);
    }
    let booked = data;
    let pdfError = "";
    if (menuFile) {
      try {
        booked = await attachMenuPdf(data.id, menuFile);
      } catch (uploadError) {
        pdfError = uploadError.message;
      }
    }
    setSaving(false);
    reservationIds.current.add(data.id);
    setReservations((items) => [...items, booked].sort((a, b) =>
      `${a.reservation_date} ${a.reservation_time}`.localeCompare(`${b.reservation_date} ${b.reservation_time}`),
    ));
    if (commercial.reservation_type === "privatisation") {
      const { data: updatedExceptions } = await sb.from("reservation_exceptions").select("*").order("exception_date");
      if (updatedExceptions) setExceptions(updatedExceptions);
    }
    setReservationEstablishment(commercial.establishment_id);
    setCommercial((current) => ({
      ...current, customer_name: "", phone: "", email: "", notes: "", party_size: "2", sold_amount: "", menu_label: "",
    }));
    setMenuFile(null);
    setMenuInputKey((key) => key + 1);
    setView("reservations");
    setFilter("upcoming");
    setMessage(pdfError
      ? `Réservation enregistrée, mais le PDF n’a pas été joint : ${pdfError}. Ajoutez-le depuis la réservation.`
      : commercial.reservation_type === "privatisation"
        ? "Privatisation enregistrée et service bloqué aux réservations en ligne."
        : "Réservation commerciale enregistrée.");
  }

  async function saveAnnotation(event) {
    event.preventDefault();
    if (!isManagement || !editingNote) return;
    setSaving(true);
    const { data, error } = await sb.from("reservations")
      .update({ notes: editingNote.notes.trim() || null, updated_at: new Date().toISOString() })
      .eq("id", editingNote.id).select().single();
    setSaving(false);
    if (error) return setMessage(`Erreur : ${error.message}`);
    setReservations((items) => items.map((item) => item.id === data.id ? data : item));
    setEditingNote(null);
    setMessage("Annotation enregistrée.");
  }

  async function authenticatedTeamRequest(options = {}) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) throw new Error("Votre session a expiré. Reconnectez-vous.");
    const response = await fetch("/api/team-users", {
      ...options,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Opération impossible.");
    return body;
  }

  async function loadTeamUsers() {
    if (!isManagement) return;
    setTeamLoading(true);
    try {
      const body = await authenticatedTeamRequest();
      setTeamUsers(body.users || []);
    } catch (error) {
      setMessage(`Erreur : ${error.message}`);
    } finally {
      setTeamLoading(false);
    }
  }

  async function createTeamUser(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const body = await authenticatedTeamRequest({
        method: "POST",
        body: JSON.stringify(teamForm),
      });
      setTeamUsers((items) => [...items, body.user]);
      setTeamForm({
        full_name: "",
        email: "",
        password: "",
        establishment_id: establishments[0]?.id || "",
      });
      setMessage("Accès équipe créé. Vous pouvez transmettre l’adresse /equipe et le mot de passe au salarié.");
    } catch (error) {
      setMessage(`Erreur : ${error.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function deleteTeamUser(teamUser) {
    if (!window.confirm(`Supprimer l’accès de ${teamUser.full_name || teamUser.email} ?`)) return;
    setMessage("");
    try {
      await authenticatedTeamRequest({
        method: "DELETE",
        body: JSON.stringify({ user_id: teamUser.user_id }),
      });
      setTeamUsers((items) => items.filter((item) => item.user_id !== teamUser.user_id));
      setMessage("Accès équipe supprimé.");
    } catch (error) {
      setMessage(`Erreur : ${error.message}`);
    }
  }

  useEffect(() => {
    if (view === "team" && isManagement) loadTeamUsers();
  }, [view, isManagement]);

  useEffect(() => {
    if (!teamForm.establishment_id && establishments[0]?.id) {
      setTeamForm((current) => ({ ...current, establishment_id: establishments[0].id }));
    }
  }, [establishments, teamForm.establishment_id]);

  async function logout() {
    await sb.auth.signOut();
    window.location.replace("/equipe");
  }

  async function changeStatus(id, status, pendingOnly = false) {
    setMessage("");
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) return setMessage("Votre session a expiré. Reconnectez-vous.");
    try {
      const response = await fetch("/api/reservations", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, status, pendingOnly }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setReservations((items) => items.map((item) => (item.id === id ? body.reservation : item)));
      if (status === "cancelled" && body.reservation.reservation_type === "privatisation") {
        setExceptions((items) => items.filter((item) => item.reservation_id !== id));
      }
      if (status !== "confirmed") {
        setMessage(body.reservation.reservation_type === "privatisation" && status === "cancelled"
          ? "Privatisation annulée : le service est de nouveau disponible."
          : "Réservation mise à jour.");
      } else if (body.reservation.reservation_type === "privatisation") {
        setMessage("Privatisation confirmée.");
      } else if (body.email_sent) {
        setMessage("Réservation confirmée et courriel envoyé au client.");
      } else if (body.email_reason === "no_email") {
        setMessage("Réservation confirmée, mais le client n’a pas renseigné d’adresse e-mail.");
      } else {
        setMessage(`Réservation confirmée, mais le courriel n’a pas pu être envoyé${body.email_details ? ` : ${body.email_details}` : "."} Vous pouvez cliquer à nouveau sur Confirmer.`);
      }
    } catch (error) {
      setMessage(`Erreur : ${error.message || "mise à jour impossible"}`);
    }
  }

  async function deleteReservation(reservation) {
    const label = `${reservation.customer_name}, le ${new Date(`${reservation.reservation_date}T12:00:00`).toLocaleDateString("fr-FR")}`;
    if (!window.confirm(`Supprimer définitivement la réservation de ${label} ?${reservation.reservation_type === "privatisation" ? " Le service sera de nouveau disponible." : ""}`)) return;
    setMessage("");
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.access_token) return setMessage("Votre session a expiré. Reconnectez-vous.");
    try {
      const response = await fetch("/api/reservations", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: reservation.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setReservations((items) => items.filter((item) => item.id !== reservation.id));
      if (reservation.reservation_type === "privatisation") {
        setExceptions((items) => items.filter((item) => item.reservation_id !== reservation.id));
      }
      if (reservation.menu_pdf_path) {
        const { error: documentError } = await sb.storage.from(menuBucket).remove([reservation.menu_pdf_path]);
        if (documentError) {
          setMessage("Réservation supprimée, mais le PDF n’a pas pu être effacé. Contactez la direction.");
          return;
        }
      }
      setMessage("Réservation supprimée.");
    } catch (error) {
      setMessage(`Erreur : ${error.message || "suppression impossible"}`);
    }
  }

  function exportCustomerEmails() {
    const selectedRows = reservations.filter((reservation) => (
      String(reservation.email ?? "").trim() &&
      (reservationEstablishment === "all" || reservation.establishment_id === reservationEstablishment)
    ));
    const customersByEmail = new Map();
    selectedRows.forEach((reservation) => {
      const email = String(reservation.email).trim().toLowerCase();
      const current = customersByEmail.get(email);
      if (!current || reservation.reservation_date > current.reservation_date) {
        customersByEmail.set(email, reservation);
      }
    });
    const customers = [...customersByEmail.values()].sort((a, b) => (
      String(a.customer_name).localeCompare(String(b.customer_name), "fr")
    ));
    if (!customers.length) return setMessage("Aucune adresse e-mail à exporter pour cette sélection.");
    const lines = [
      ["First Name", "Last Name", "Email", "Phone", "Address", "City", "Country", "Company", "Label"],
      ...customers.map((reservation) => {
        const [firstName, lastName] = splitCustomerName(reservation.customer_name);
        return [
          firstName,
          lastName,
          String(reservation.email).trim(),
          reservation.phone,
          "", "", "", "",
          names[reservation.establishment_id] || "Restaurant",
        ];
      }),
    ];
    const csv = lines.map((line) => line.map(csvValue).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `clients-wix-${reservationEstablishment === "all" ? "maison-oddos" : (names[reservationEstablishment] || "restaurant").toLowerCase().replaceAll(" ", "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setMessage(`${customers.length} adresse${customers.length > 1 ? "s" : ""} e-mail exportée${customers.length > 1 ? "s" : ""}.`);
  }

  function changeSetting(field, value) {
    setSettings((items) => {
      const exists = items.some((item) => item.establishment_id === selectedEstablishment);
      if (!exists) return [...items, { ...selectedSetting, [field]: value }];
      return items.map((item) => item.establishment_id === selectedEstablishment ? { ...item, [field]: value } : item);
    });
  }

  function changeService(id, field, value) {
    setServices((items) => items.map((item) => item.id === id ? { ...item, [field]: value } : item));
  }

  async function saveSchedule() {
    setSaving(true);
    setMessage("");
    const settingPayload = {
      establishment_id: selectedEstablishment,
      online_enabled: Boolean(selectedSetting.online_enabled),
      booking_days_ahead: Number(selectedSetting.booking_days_ahead || 180),
      updated_at: new Date().toISOString(),
    };
    const servicePayload = selectedServices.map((item) => ({
      id: item.id,
      establishment_id: item.establishment_id,
      weekday: Number(item.weekday),
      label: item.label,
      start_time: timeValue(item.start_time),
      end_time: timeValue(item.end_time),
      slot_interval: Number(item.slot_interval),
      max_party_size: Number(item.max_party_size),
      active: Boolean(item.active),
      updated_at: new Date().toISOString(),
    }));
    const [{ error: settingError }, { error: servicesError }] = await Promise.all([
      sb.from("reservation_settings").upsert(settingPayload, { onConflict: "establishment_id" }),
      sb.from("reservation_services").upsert(servicePayload, { onConflict: "id" }),
    ]);
    setSaving(false);
    const error = settingError || servicesError;
    if (error) return setMessage(`Erreur : ${error.message}`);
    setMessage(`Horaires de ${names[selectedEstablishment]} enregistrés.`);
  }

  async function addClosure(event) {
    event.preventDefault();
    setMessage("");
    if (!closure.exception_date) return;
    const existing = exceptions.filter((item) =>
      item.establishment_id === selectedEstablishment && item.exception_date === closure.exception_date && item.is_closed,
    );
    if (existing.some((item) => item.reservation_id && (item.service_scope === closure.service_scope || closure.service_scope === "all"))) {
      return setMessage("Ce service est lié à une privatisation. Gérez-la dans Réservations.");
    }
    if (existing.some((item) => item.service_scope === "all" && closure.service_scope !== "all")) {
      return setMessage("La journée entière est déjà bloquée.");
    }
    const { data, error } = await sb.from("reservation_exceptions").upsert({
      establishment_id: selectedEstablishment,
      exception_date: closure.exception_date,
      service_scope: closure.service_scope,
      is_closed: true,
      note: closure.note.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "establishment_id,exception_date,service_scope" }).select().single();
    if (error) return setMessage(`Erreur : ${error.message}`);
    setExceptions((items) => [...items.filter((item) => item.id !== data.id), data].sort((a, b) => a.exception_date.localeCompare(b.exception_date)));
    setClosure({ exception_date: "", service_scope: "all", note: "" });
    setMessage("Fermeture exceptionnelle ajoutée.");
  }

  async function removeClosure(id) {
    setMessage("");
    const { error } = await sb.from("reservation_exceptions").delete().eq("id", id);
    if (error) return setMessage(`Erreur : ${error.message}`);
    setExceptions((items) => items.filter((item) => item.id !== id));
    setMessage("Fermeture supprimée.");
  }

  if (user === undefined || profile === undefined || (user && profile && loading)) return <main><section><p>Chargement des réservations…</p></section></main>;
  if (!user) return <main><section><h2>Accès protégé</h2><p>Connectez-vous à l’espace équipe Maison Oddos.</p><a href="/equipe" onClick={() => { if (mailId) sessionStorage.setItem("reservationFromMail", mailId); }}><button>Se connecter</button></a></section></main>;
  if (!isManagement && !isReservationStaff) return <main><section><h2>Accès refusé</h2><p>Ce compte n’est pas autorisé à gérer les réservations.</p><button onClick={logout}>Déconnexion</button></section></main>;

  const scopedEstablishments = isManagement ? establishments : establishments.filter((item) => item.id === profile.establishment_id);
  const serviceDate = chosenDate || today;
  const calendarRestaurants = scopedEstablishments.filter(({ id }) =>
    reservationEstablishment === "all" || reservationEstablishment === id);
  const isCalendarClosed = (date, weekday) => calendarRestaurants.length > 0 &&
    calendarRestaurants.every(({ id }) => {
      const schedule = services.filter(row => row.establishment_id === id);
      const closures = exceptions.filter(row => row.establishment_id === id &&
        row.exception_date === date && row.is_closed);
      return ["midi", "soir"].every((period, index) =>
        (servicePeriod !== "all" && servicePeriod !== period) ||
        closures.some(row => !row.service_scope || row.service_scope === "all" || row.service_scope === period) ||
        (schedule.length > 0 && !schedule.some(row => Number(row.weekday) === weekday &&
          row.label === serviceLabels[index] && row.active)));
    });
  const bookedDays = new Set(restaurantReservations.filter((item) =>
    (isManagement || item.establishment_id === profile.establishment_id) &&
    ["pending", "confirmed", "completed"].includes(item.status),
  ).map((item) => item.reservation_date));
  const bookRows = restaurantReservations.filter((item) => item.reservation_date === serviceDate &&
    (isManagement || item.establishment_id === profile.establishment_id) &&
    (servicePeriod === "all" || servicePeriod === (timeValue(item.reservation_time) < "17:00" ? "midi" : "soir")));
  const pendingForDate = bookRows.filter((item) => item.status === "pending");
  const confirmedForDate = bookRows.filter((item) => item.status === "confirmed");
  const covers = (items) => items.reduce((sum, item) => sum + Number(item.party_size || 0), 0);
  const parisTime = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(":", "");
  const nextArrival = serviceDate === today
    ? confirmedForDate.find((item) => timeValue(item.reservation_time).replace(":", "") >= parisTime)
    : serviceDate > today ? confirmedForDate[0] : null;
  const slots = new Map();
  for (const item of bookRows.filter((item) => item.status !== "pending")) {
    const time = timeValue(item.reservation_time);
    if (!slots.has(time)) slots.set(time, []);
    slots.get(time).push(item);
  }
  let serviceRowIndex = 0;
  const renderServiceRow = (item) => (
    <details className="serviceBookRow" style={serviceRowIndex++ % 2 ? { backgroundColor: "#edf0f2" } : undefined} key={item.id}>
      <summary>
        <span><strong>{item.customer_name} · {item.party_size} pers.</strong>
          <small>{names[item.establishment_id] || "Restaurant"}{item.reservation_type === "privatisation" ? " · Privatisation" : ""}</small>
        </span>
        <span className={`status status-${item.status}`}>{statusLabels[item.status] || item.status}</span>
      </summary>
      <div className="serviceBookDetails">
        {item.notes && <p className="reservationNote">{item.notes}</p>}
        {item.phone && <p><a href={`tel:${item.phone}`}>{item.phone}</a></p>}
        {item.email && <p>{item.email}</p>}
        <div className="reservationFilters">
          {(isManagement || item.reservation_type !== "privatisation") && item.status === "pending" && <button onClick={() => changeStatus(item.id, "confirmed")}>Confirmer</button>}
          {(isManagement || item.reservation_type !== "privatisation") && item.status === "confirmed" && <button className="secondary" onClick={() => changeStatus(item.id, "completed")}>Marquer terminée</button>}
          {item.status === "confirmed" && item.reservation_type === "standard" && item.reservation_date <= today &&
            <button className="secondary" onClick={() => changeStatus(item.id, "no_show")}>Marquer absent</button>}
          {blockButton(item)}
          <button className="secondary" onClick={() => { setFilter("all"); setView("reservations"); }}>Voir toutes les réservations</button>
        </div>
      </div>
    </details>
  );

  const pendingCount = restaurantReservations.filter((item) => item.status === "pending" && item.reservation_date >= today).length;
  const confirmedCount = restaurantReservations.filter((item) => item.status === "confirmed" && item.reservation_date >= today).length;
  const upcomingCovers = restaurantReservations.filter((item) => item.status === "confirmed" && item.reservation_date >= today).reduce((sum, item) => sum + Number(item.party_size || 0), 0);

  const mailBooking = reservations.find((item) => item.id === mailId && item.source === "online");
  return (
    <PilotageFrame
      current="reservations"
      title="Réservations"
      subtitle="Réservations, confirmations et paramètres des deux restaurants."
    >
      {mailId && <section aria-label="Demande reçue par e-mail">
        {mailBooking ? <>
          <h2>{names[mailBooking.establishment_id]} · {statusLabels[mailBooking.status]}</h2>
          <p><strong>{mailBooking.customer_name} · {mailBooking.party_size} pers.</strong><br />
          {mailBooking.reservation_date.split("-").reverse().join("/")} à {mailBooking.reservation_time.slice(0, 5)}</p>
          {mailBooking.notes && <p>{mailBooking.notes}</p>}
          {mailBooking.status === "pending" && mailBooking.reservation_date >= today &&
            <button disabled={mailBusy} onClick={async () => {
              setMailBusy(true);
              try { await changeStatus(mailBooking.id, "confirmed", true); }
              finally { setMailBusy(false); }
            }}>{mailBusy ? "Confirmation en cours…" : "Confirmer la réservation"}</button>}
        </> : <p>Cette réservation est introuvable ou inaccessible avec ce compte.</p>}
        {message && <p role="status">{message}</p>}
        <button className="secondary" disabled={mailBusy} onClick={() => {
          setMailId("");
          window.history.replaceState(null, "", "/reservations");
        }}>Fermer</button>
      </section>}
      <section>
        <div className="reservationViewTabs">
          <button className={`reservationPrimaryTab ${view === "service" ? "active" : ""}`} aria-pressed={view === "service"} onClick={() => setView("service")}>Cahier de service</button>
          <button className={`reservationPrimaryTab ${view === "reservations" ? "active" : ""}`} aria-pressed={view === "reservations"} onClick={() => setView("reservations")}>Toutes les réservations</button>
          {isManagement && <button className={`commercialTab ${view === "commercial" ? "active" : ""}`} onClick={() => setView("commercial")}>Saisie commerciale</button>}
          {isManagement && <button className={view === "settings" ? "active" : "secondary"} onClick={() => setView("settings")}>Horaires et fermetures</button>}
          {isManagement && <button className={view === "team" ? "active" : "secondary"} onClick={() => setView("team")}>Accès équipe</button>}
        </div>
        {["service", "reservations"].includes(view) && <div className="reservationFilters">
          <button type="button" className={alertsEnabled ? "secondary" : ""} onClick={activateAlerts}>
            {alertsEnabled ? "Réactiver la sonnerie" : "Activer la sonnerie"}
          </button>
          <button type="button" className="secondary" onClick={testReservationSound}>Tester la sonnerie</button>
        </div>}
        {alertsEnabled && hasPendingAlerts && <div className="serviceBookClosed">
          <strong>{pendingAlertsCount} {pendingAlertsCount === 1 ? "demande à traiter" : "demandes à traiter"}</strong>
          <p>La sonnerie se répète toutes les 8 secondes jusqu’au traitement des demandes.</p>
          <button type="button" className="secondary" onClick={() => {
            setReservationEstablishment("all");
            setFilter("pending");
            setView("reservations");
          }}>Afficher les demandes à confirmer</button>
        </div>}
        {message && <p className="message">{message}</p>}
        {alertsEnabled && notificationPermission === "granted" && <p className="reservationAlertStatus">Sonnerie et notifications du téléphone actives. Gardez cette page ouverte en arrière-plan.</p>}
        {alertsEnabled && notificationPermission !== "granted" && <p className="reservationAlertStatus">Sonnerie active lorsque cette page reste ouverte.</p>}

        {view === "service" ? <div className="serviceBook">
          <div className="serviceBookHead">
            <div><h2>{serviceDate === today ? "Aujourd’hui" : "Réservations du jour"}</h2><p>{new Date(`${serviceDate}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
            <ServiceCalendar selected={serviceDate} today={today} bookedDays={bookedDays} isClosed={isCalendarClosed}
              onSelect={(date) => setChosenDate(date === today ? "" : date)} />
            <div className="reservationFilters" aria-label="Restaurant">
              {isManagement && [{ id: "all", name: "Les deux restaurants" }, ...scopedEstablishments].map((item) => (
                <button key={item.id} aria-pressed={reservationEstablishment === item.id} className={reservationEstablishment === item.id ? "active" : "secondary"} onClick={() => setReservationEstablishment(item.id)}>{item.name}</button>
              ))}
              {!isManagement && <strong>{names[profile.establishment_id] || "Votre restaurant"}</strong>}
            </div>
          </div>
          {scopedEstablishments.filter((item) => (reservationEstablishment === "all" || reservationEstablishment === item.id) &&
            settings.some((setting) => setting.establishment_id === item.id && setting.online_enabled === false)).map((item) => (
              <p className="serviceBookClosed" key={item.id}>{item.name} · Réservations en ligne fermées</p>
          ))}
          <div className="reservationFilters" aria-label="Service">
            {[["all", "Journée"], ["midi", "Midi"], ["soir", "Soir"]].map(([value, label]) => (
              <button key={value} data-service-period={value} aria-pressed={servicePeriod === value} className={servicePeriod === value ? "active" : "secondary"} onClick={() => setServicePeriod(value)}>{label}</button>
            ))}
          </div>
          <div className="grid">
            <article className="card"><span>Couverts confirmés</span><strong>{covers(confirmedForDate)}</strong></article>
            <article className="card"><span>Demandes à traiter</span><strong>{pendingForDate.length}</strong></article>
            <article className="card"><span>{serviceDate > today ? "Première arrivée prévue" : "Prochaine arrivée"}</span><strong>{nextArrival ? timeValue(nextArrival.reservation_time) : "—"}</strong></article>
          </div>
          {pendingForDate.length > 0 && <div className="serviceBookGroup serviceBookPending">
            <h3>À confirmer</h3>
            {pendingForDate.map((item) => <div key={item.id}><small>{timeValue(item.reservation_time)}</small>{renderServiceRow(item)}</div>)}
          </div>}
          {[...slots].map(([time, items]) => <div className="serviceBookGroup" key={time}>
            <div className="serviceBookSlot"><h3>{time}</h3><span>{covers(items.filter((item) => item.status === "confirmed"))} couverts confirmés</span></div>
            {items.map(renderServiceRow)}
          </div>)}
          {!bookRows.length && <div className="formCard"><p>Aucune réservation pour ce service.</p></div>}
        </div> : view === "reservations" ? <>
          <div className="grid">
            <article className="card"><span>À confirmer</span><strong>{pendingCount}</strong></article>
            <article className="card"><span>Confirmées à venir</span><strong>{confirmedCount}</strong></article>
            <article className="card"><span>Couverts confirmés à venir</span><strong>{upcomingCovers}</strong></article>
          </div>
          <div className="reservationToolbar">
            {isManagement ? <label>Restaurant
              <select value={reservationEstablishment} onChange={(event) => setReservationEstablishment(event.target.value)}>
                <option value="all">Tous les restaurants</option>
                {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label> : <div className="formCard"><b>{names[profile.establishment_id] || establishments[0]?.name || "Votre restaurant"}</b></div>}
            {isManagement && <button className="secondary" onClick={exportCustomerEmails}>Exporter les e-mails clients (Wix)</button>}
          </div>
          <div className="reservationFilters">
            {[["upcoming", "À venir"], ["pending", "À confirmer"], ["all", "Toutes à venir"], ["absent", "Absents"], ["blocks", "Adresses bannies"]].map(([value, label]) => <button key={value} className={filter === value ? "active" : "secondary"} onClick={() => setFilter(value)}>{label}</button>)}
          </div>
          {filter === "blocks" ? <div className="reservationList">{!blocks.some(b => reservationEstablishment === "all" || b.establishment_id === reservationEstablishment) && <p>Aucune adresse bannie.</p>}{blocks.filter(b => reservationEstablishment === "all" || b.establishment_id === reservationEstablishment).map(b => <div className="formCard" key={b.establishment_id + b.email}><strong>{names[b.establishment_id]}</strong><p style={{overflowWrap:"anywhere"}}>{b.email}</p><button disabled={blocking} onClick={() => toggleBlock(b, true)}>Débloquer cette adresse</button></div>)}</div> : !visible.length ? <div className="formCard"><p>Aucune réservation dans cette vue.</p></div> : <div className="reservationList">
            {visible.map((reservation) => <article className="reservationCard" key={reservation.id}>
              <div className="reservationDate"><strong>{new Date(`${reservation.reservation_date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}</strong><span>{timeValue(reservation.reservation_time)}</span></div>
              <div className="reservationIdentity"><span className={`status status-${reservation.status}`}>{statusLabels[reservation.status]}</span>{reservation.reservation_type === "privatisation" && <span className="privateBadge">Privatisation · {timeValue(reservation.reservation_time) < "17:00" ? "midi" : "soir"}</span>}<h3>{reservation.customer_name} · {reservation.party_size} pers.</h3><p><b>{names[reservation.establishment_id] || "Restaurant"}</b></p><p>{reservation.phone}{reservation.email ? ` · ${reservation.email}` : ""}</p>{reservation.email && reservation.reservation_type !== "privatisation" && <div className="reservationEmailTracking"><p><b>Demande reçue :</b> {emailStatusLabel(reservation.acknowledgement_email_status)}</p>{reservation.status === "confirmed" && <p><b>Confirmation :</b> {emailStatusLabel(reservation.confirmation_email_status)}{reservation.confirmation_email_attempts ? ` · ${reservation.confirmation_email_attempts} tentative${reservation.confirmation_email_attempts > 1 ? "s" : ""}` : ""}</p>}{reservation.confirmation_email_status === "failed" && reservation.confirmation_email_error && <small>Erreur : {reservation.confirmation_email_error}</small>}</div>}{reservation.notes && <p className="reservationNote">{reservation.notes}</p>}{isManagement && (editingNote?.id === reservation.id ? <form className="annotationForm" onSubmit={saveAnnotation}><label>Annotation<textarea maxLength="2000" rows="3" value={editingNote.notes} onChange={(event) => setEditingNote({ ...editingNote, notes: event.target.value })} /></label><div><button disabled={saving}>Enregistrer</button><button type="button" className="secondary" onClick={() => setEditingNote(null)}>Annuler</button></div></form> : <button className="annotationButton" onClick={() => setEditingNote({ id: reservation.id, notes: reservation.notes || "" })}>{reservation.notes ? "Modifier l’annotation" : "Ajouter une annotation"}</button>)}{isManagement && <div className="saleDetails">{reservation.menu_label && <span className="menuLabel">{reservation.menu_label}</span>}<b>{reservation.sold_amount !== null && reservation.sold_amount !== undefined ? `${euro(reservation.sold_amount)} TTC` : "Montant non renseigné"}</b>{reservation.menu_pdf_path && <button className="secondary" onClick={() => openMenuPdf(reservation.menu_pdf_path)}>Ouvrir le menu PDF ↗</button>}{editingSale?.id === reservation.id ? <form className="saleEditForm" onSubmit={saveSale}><label>Type de menu vendu<input maxLength="160" placeholder="Ex. Menu à 39 €" value={editingSale.menu_label} onChange={(event) => setEditingSale({ ...editingSale, menu_label: event.target.value })} /></label><label>Montant vendu TTC (€)<input type="number" min="0" max="9999999999.99" step="0.01" value={editingSale.sold_amount} onChange={(event) => setEditingSale({ ...editingSale, sold_amount: event.target.value })} /></label><label>Menu vendu en PDF <small>10 Mo maximum</small><input type="file" accept="application/pdf,.pdf" onChange={(event) => setEditingSale({ ...editingSale, file: event.target.files?.[0] || null })} /></label><div><button disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</button><button type="button" className="secondary" onClick={() => setEditingSale(null)}>Annuler</button></div></form> : <button className="annotationButton" onClick={() => setEditingSale({ id: reservation.id, sold_amount: reservation.sold_amount === null || reservation.sold_amount === undefined ? "" : String(reservation.sold_amount), menu_label: reservation.menu_label || "", file: null })}>Modifier montant / PDF</button>}</div>}</div>
              <div className="reservationActions">{blockButton(reservation)}{(isManagement || reservation.reservation_type !== "privatisation") && <><button disabled={reservation.reservation_type === "privatisation" && reservation.status === "cancelled"} onClick={() => changeStatus(reservation.id, "confirmed")}>Confirmer</button><select value={reservation.status} disabled={reservation.reservation_type === "privatisation" && reservation.status === "cancelled"} onChange={(event) => changeStatus(reservation.id, event.target.value)}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></>}{isManagement && <button className="dangerButton" onClick={() => deleteReservation(reservation)}>Supprimer</button>}</div>
            </article>)}
          </div>}
        </> : view === "commercial" && isManagement ? <div className="settingsLayout">
          <article className="closureCard commercialProjection">
            <div><span>Direction commerciale</span><h2>Prestations vendues à venir</h2><p>Seules les prestations confirmées et chiffrées entrent dans ce total. Elles en sortent automatiquement le lendemain de leur date.</p></div>
            <label>Restaurant<select value={projectionRestaurant} onChange={(event) => setProjectionRestaurant(event.target.value)}><option value="all">Tous les restaurants</option>{establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <div className="projectionSummary"><div><span>Montant à réaliser</span><strong>{euro(projectedTotal)}</strong><small>{projected.length} prestation{projected.length > 1 ? "s" : ""} confirmée{projected.length > 1 ? "s" : ""}</small></div><div><span>Répartition par mois</span>{projectedByMonth.length ? projectedByMonth.map(([month, amount]) => <p key={month}><b>{new Date(`${month}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</b><strong>{euro(amount)}</strong></p>) : <p>Aucune prestation chiffrée à venir.</p>}</div></div>
            {projected.length > 0 && <div className="projectionList">{projected.map((item) => <div key={item.id}><span>{new Date(`${item.reservation_date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} · {names[item.establishment_id]}</span><b>{item.customer_name}{item.menu_label ? ` · ${item.menu_label}` : ""}</b><strong>{euro(item.sold_amount)}</strong></div>)}</div>}
          </article>
          <article className="closureCard commercialCard">
          <div><span>Service commercial</span><h2>Ajouter une réservation</h2><p>Une privatisation bloque le service choisi sur la page de réservation client et apparaît dans la liste ci-dessus.</p></div>
          <form className="commercialForm" onSubmit={createCommercialReservation}>
            <label>Restaurant<select required value={commercial.establishment_id} onChange={(event) => setCommercial({ ...commercial, establishment_id: event.target.value })}>{establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label>Type<select value={commercial.reservation_type} onChange={(event) => setCommercial({ ...commercial, reservation_type: event.target.value })}><option value="standard">Réservation</option><option value="privatisation">Privatisation du service</option></select></label>
            <label>Date<input required min={today} type="date" value={commercial.reservation_date} onChange={(event) => setCommercial({ ...commercial, reservation_date: event.target.value })} /></label>
            <label>Service<select value={commercial.service_scope} onChange={(event) => setCommercial({ ...commercial, service_scope: event.target.value, reservation_time: event.target.value === "midi" ? "12:00" : "19:00" })}><option value="midi">Midi</option><option value="soir">Soir</option></select></label>
            <label>Heure<input required type="time" value={commercial.reservation_time} onChange={(event) => setCommercial({ ...commercial, reservation_time: event.target.value })} /></label>
            <label>Nombre de personnes<input required type="number" min="1" max="300" value={commercial.party_size} onChange={(event) => setCommercial({ ...commercial, party_size: event.target.value })} /></label>
            <label>Statut<select value={commercial.status} onChange={(event) => setCommercial({ ...commercial, status: event.target.value })}><option value="confirmed">Confirmée</option><option value="pending">Option à confirmer</option></select></label>
            <label>Nom du client ou de l’entreprise<input required minLength="2" maxLength="120" value={commercial.customer_name} onChange={(event) => setCommercial({ ...commercial, customer_name: event.target.value })} /></label>
            <label>Téléphone<input required type="tel" minLength="8" maxLength="30" value={commercial.phone} onChange={(event) => setCommercial({ ...commercial, phone: event.target.value })} /></label>
            <label>E-mail <small>facultatif</small><input type="email" maxLength="160" value={commercial.email} onChange={(event) => setCommercial({ ...commercial, email: event.target.value })} /></label>
            <label>Type de menu vendu <small>facultatif</small><input maxLength="160" placeholder="Ex. Menu à 39 €" value={commercial.menu_label} onChange={(event) => setCommercial({ ...commercial, menu_label: event.target.value })} /></label>
            <label>Montant vendu TTC (€) <small>facultatif</small><input type="number" min="0" max="9999999999.99" step="0.01" placeholder="Ex. 2500,00" value={commercial.sold_amount} onChange={(event) => setCommercial({ ...commercial, sold_amount: event.target.value })} /></label>
            <label>Menu vendu en PDF <small>facultatif · 10 Mo maximum</small><input key={menuInputKey} type="file" accept="application/pdf,.pdf" onChange={(event) => setMenuFile(event.target.files?.[0] || null)} /></label>
            <label className="commercialWide">Annotation<textarea rows="4" maxLength="2000" placeholder="Événement, besoins particuliers, devis, suivi commercial…" value={commercial.notes} onChange={(event) => setCommercial({ ...commercial, notes: event.target.value })} /></label>
            {commercial.reservation_type === "privatisation" && <p className="commercialWide commercialHint">Une option à confirmer bloque aussi le service. L’annulation de cette privatisation libère le service. Les réservations déjà présentes restent visibles et doivent être traitées séparément.</p>}
            <button disabled={saving || !commercial.establishment_id}>{saving ? "Enregistrement…" : commercial.reservation_type === "privatisation" ? "Enregistrer et bloquer le service" : "Enregistrer la réservation"}</button>
          </form>
          </article>
        </div> : view === "settings" ? <div className="settingsLayout">
          <div className="settingsToolbar">
            <label>Restaurant<select value={selectedEstablishment} onChange={(event) => setSelectedEstablishment(event.target.value)}>{establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="toggleLine"><input type="checkbox" checked={Boolean(selectedSetting.online_enabled)} onChange={(event) => changeSetting("online_enabled", event.target.checked)} /><span>Réservations en ligne ouvertes</span></label>
            <label>Réservation possible jusqu’à<input type="number" min="1" max="365" value={selectedSetting.booking_days_ahead} onChange={(event) => changeSetting("booking_days_ahead", event.target.value)} /><small>jours à l’avance</small></label>
          </div>

          <div className="scheduleGrid">
            {dayLabels.map((day, weekday) => <article className="scheduleDay" key={day}>
              <h3>{day}</h3>
              {serviceLabels.map((label) => {
                const service = selectedServices.find((item) => Number(item.weekday) === weekday && item.label === label);
                if (!service) return null;
                return <div className={`serviceEditor ${service.active ? "open" : "closed"}`} key={service.id}>
                  <label className="toggleLine"><input type="checkbox" checked={Boolean(service.active)} onChange={(event) => changeService(service.id, "active", event.target.checked)} /><b>{label}</b><span>{service.active ? "Ouvert" : "Fermé"}</span></label>
                  <div className="serviceFields">
                    <label>De<input type="time" value={timeValue(service.start_time)} disabled={!service.active} onChange={(event) => changeService(service.id, "start_time", event.target.value)} /></label>
                    <label>À<input type="time" value={timeValue(service.end_time)} disabled={!service.active} onChange={(event) => changeService(service.id, "end_time", event.target.value)} /></label>
                    <label>Créneaux<select value={service.slot_interval} disabled={!service.active} onChange={(event) => changeService(service.id, "slot_interval", event.target.value)}>{[15, 30, 45, 60].map((value) => <option key={value} value={value}>{value} min</option>)}</select></label>
                    <label>Max. personnes<input type="number" min="1" max="50" value={service.max_party_size} disabled={!service.active} onChange={(event) => changeService(service.id, "max_party_size", event.target.value)} /></label>
                  </div>
                </div>;
              })}
            </article>)}
          </div>
          <button className="saveSchedule" disabled={saving} onClick={saveSchedule}>{saving ? "Enregistrement…" : `Enregistrer les horaires de ${names[selectedEstablishment] || "ce restaurant"}`}</button>

          <article className="closureCard">
            <div><span>Fermetures exceptionnelles</span><h2>Bloquer une date</h2><p>Choisissez la journée entière, le service du midi ou celui du soir.</p></div>
            <form className="closureForm" onSubmit={addClosure}><label>Date<input required type="date" value={closure.exception_date} onChange={(event) => setClosure({ ...closure, exception_date: event.target.value })} /></label><label>Service<select value={closure.service_scope} onChange={(event) => setClosure({ ...closure, service_scope: event.target.value })}><option value="all">Journée entière</option><option value="midi">Midi</option><option value="soir">Soir</option></select></label><label>Motif <small>facultatif</small><input placeholder="Congés, privatisation…" value={closure.note} onChange={(event) => setClosure({ ...closure, note: event.target.value })} /></label><button>Ajouter la fermeture</button></form>
            <div className="closureList">{!selectedExceptions.length ? <p>Aucune fermeture exceptionnelle enregistrée.</p> : selectedExceptions.map((item) => <div key={item.id}><b>{new Date(`${item.exception_date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b><span>{({ all: "Journée entière", midi: "Midi", soir: "Soir" })[item.service_scope || "all"]} · {item.note || "Fermé"}</span>{item.reservation_id ? <span>Gérée depuis Réservations</span> : <button className="secondary" onClick={() => removeClosure(item.id)}>Supprimer</button>}</div>)}</div>
          </article>
        </div> : <div className="settingsLayout">
          <article className="closureCard">
            <div>
              <span>Comptes salariés</span>
              <h2>Accès réservations uniquement</h2>
              <p>Chaque compte est limité au restaurant choisi et ne peut pas ouvrir le pilotage.</p>
            </div>
            <form className="closureForm" onSubmit={createTeamUser}>
              <label>Nom du salarié<input required minLength="2" value={teamForm.full_name} onChange={(event) => setTeamForm({ ...teamForm, full_name: event.target.value })} /></label>
              <label>Adresse e-mail<input required type="email" value={teamForm.email} onChange={(event) => setTeamForm({ ...teamForm, email: event.target.value })} /></label>
              <label>Mot de passe provisoire<input required type="password" minLength="10" value={teamForm.password} onChange={(event) => setTeamForm({ ...teamForm, password: event.target.value })} /><small>10 caractères minimum</small></label>
              <label>Restaurant<select required value={teamForm.establishment_id} onChange={(event) => setTeamForm({ ...teamForm, establishment_id: event.target.value })}>{establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <button disabled={saving}>{saving ? "Création…" : "Créer l’accès équipe"}</button>
            </form>
            <p><b>Adresse à transmettre :</b> {typeof window !== "undefined" ? `${window.location.origin}/equipe` : "/equipe"}</p>
          </article>
          <article className="closureCard">
            <div><span>Accès actifs</span><h2>Équipe réservations</h2></div>
            {teamLoading ? <p>Chargement…</p> : <div className="closureList">
              {!teamUsers.length ? <p>Aucun accès équipe créé.</p> : teamUsers.map((teamUser) => <div key={teamUser.user_id}>
                <b>{teamUser.full_name || teamUser.email}</b>
                <span>{teamUser.email} · {names[teamUser.establishment_id] || "Restaurant"}</span>
                <button className="dangerButton" onClick={() => deleteTeamUser(teamUser)}>Supprimer l’accès</button>
              </div>)}
            </div>}
          </article>
        </div>}
      </section>

    </PilotageFrame>
  );
}
