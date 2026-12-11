import { supabase } from "./supabase";

// À changer (ex. "2027-01-v2") dès que le texte montré au patient change :
// on saura ainsi quelle version il a acceptée.
export const VERSION_TEXTE_CONSENTEMENT = "2026-12-v1";

export type EtatConsentement = "accorde" | "refuse" | "non_repondu";

export async function lireConsentementAlertes(): Promise<EtatConsentement> {
  const {
    data: { user },
    error: erreurUtilisateur,
  } = await supabase.auth.getUser();

  if (erreurUtilisateur || !user) {
    throw new Error("Patient non connecté.");
  }

  const { data, error } = await supabase
    .from("consentements")
    .select("accorde")
    .eq("patient_user_id", user.id)
    .eq("type", "alertes_bpm")
    .maybeSingle();

  if (error) throw error;
  if (!data) return "non_repondu";

  return data.accorde ? "accorde" : "refuse";
}

export async function enregistrerConsentementAlertes(
  accorde: boolean
): Promise<void> {
  const {
    data: { user },
    error: erreurUtilisateur,
  } = await supabase.auth.getUser();

  if (erreurUtilisateur || !user) {
    throw new Error("Patient non connecté.");
  }

  const { error } = await supabase.from("consentements").upsert(
    {
      patient_user_id: user.id,
      type: "alertes_bpm",
      accorde,
      version_texte: VERSION_TEXTE_CONSENTEMENT,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "patient_user_id,type" }
  );

  if (error) throw error;
}