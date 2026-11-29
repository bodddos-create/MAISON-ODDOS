"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import PilotageFrame from "../PilotageFrame";
import HygieneTraceability from "./HygieneTraceability";

const sb = createClient(
  "https://ldwgsogeqreywbqulqyj.supabase.co",
  "sb_publishable_heJuVcHJZcNkQm2w5Q2dIA_bUTPZTOE",
);

export default function HygienePage() {
  const [access, setAccess] = useState("loading");
  useEffect(() => {
    let active = true;
    async function checkAccess() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) {
        if (active) setAccess("denied");
        return;
      }
      const { data: profile } = await sb.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
      if (active) setAccess(["direction", "administratif"].includes(profile?.role) ? "ready" : "denied");
    }
    checkAccess().catch(() => { if (active) setAccess("denied"); });
    return () => { active = false; };
  }, []);

  if (access !== "ready") {
    return <main><p>{access === "loading" ? "Chargement…" : "Connectez-vous avec un compte de direction ou administratif."} <a href="/">Accueil</a></p></main>;
  }

  return (
    <PilotageFrame current="hygiene" title="Hygiène">
      <HygieneTraceability client={sb} />
      <iframe
        className="hygieneDemoFrame"
        src="/hygiene-demo/index.html"
        title="Registre Hygiène Maison Oddos"
      />
    </PilotageFrame>
  );
}
