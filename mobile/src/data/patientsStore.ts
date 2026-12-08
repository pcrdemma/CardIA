import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export type Statut = "alerte" | "surveiller" | "stable";

export type Patient = {
  id: string;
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
    const { data, error } = await supabase
      .from("patients")
      .select("*")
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
    recharger();

    // Mise à jour en direct : toute modification de la table recharge la liste
    const canal = supabase
      .channel(`patients-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "patients" },
        () => recharger()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [recharger]);

  const ajouterPatient = async (donnees: NouveauPatient) => {
    const { error } = await supabase.from("patients").insert(donnees);
    if (error) {
      console.error("Erreur ajout patient :", error);
      setErreur(error.message);
      return false;
    }
    await recharger();
    return true;
  };

  const supprimerPatient = async (id: string) => {
    // Les documents du patient sont supprimés automatiquement (on delete cascade)
    const { error } = await supabase.from("patients").delete().eq("id", id);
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