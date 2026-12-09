import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export type Statut = "alerte" | "surveiller" | "stable";

export type Patient = {
  id: string;
  doctor_id: string;
  nom: string;
  age: number;
  sexe: "F" | "H";
  pathologie: string;
  statut: Statut;
  fc: number | null;
  tension: string | null;
  spo2: number | null;
  prochain_rdv: string | null;
  derniere_consultation: string | null;
  antecedents: string[];
  traitement: string[];
  allergies: string | null;
  note: string | null;
};

export type NouveauPatient = {
  nom: string;
  age: number;
  sexe: "F" | "H";
  pathologie: string;
  statut: Statut;
};

export function usePatients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(async () => {
    setChargement(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setPatients([]);
      setErreur(authError?.message ?? "Aucun médecin connecté.");
      setChargement(false);
      return;
    }

    const doctorId = authData.user.id;

    const { data, error } = await supabase
      .from("patients")
      .select("*")
      .eq("doctor_id", doctorId)
      .order("nom", { ascending: true });

    if (error) {
      console.error("Erreur chargement patients :", error);
      setErreur(error.message);
    } else {
      setErreur(null);
      setPatients((data ?? []) as Patient[]);
    }

    setChargement(false);
  }, []);

  useEffect(() => {
    void recharger();

    const canal = supabase
      .channel(`patients-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "patients",
        },
        () => {
          void recharger();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(canal);
    };
  }, [recharger]);

  // Cette fonction est appelée par dossiers.tsx via ajouterPatient(donnees).
  const ajouterPatient = async (donnees: NouveauPatient): Promise<boolean> => {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setErreur(authError?.message ?? "Aucun médecin connecté.");
      return false;
    }

    const { error } = await supabase.from("patients").insert({
      ...donnees,
      doctor_id: authData.user.id,
    });

    if (error) {
      console.error("Erreur ajout patient :", error);
      setErreur(error.message);
      return false;
    }

    await recharger();
    return true;
  };

  const supprimerPatient = async (id: string): Promise<boolean> => {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setErreur(authError?.message ?? "Aucun médecin connecté.");
      return false;
    }

    const { error } = await supabase
      .from("patients")
      .delete()
      .eq("id", id)
      .eq("doctor_id", authData.user.id);

    if (error) {
      console.error("Erreur suppression patient :", error);
      setErreur(error.message);
      return false;
    }

    await recharger();
    return true;
  };

  return {
    patients,
    chargement,
    erreur,
    ajouterPatient,
    supprimerPatient,
    recharger,
  };
}