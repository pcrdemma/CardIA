import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";

type Props = {
  patientUserId: string;
};

type Fiche = {
  id: string;
  nom: string;
  age: number | null;
  sexe: string | null;
  pathologie: string | null;
  statut: string | null;
  antecedents: string[] | null;
  traitement: string[] | null;
  allergies: string | null;
  note: string | null;
};

type Document = {
  id: string;
  type: string;
  titre: string;
  note: string | null;
  created_at: string;
};

const SECTIONS: { type: string; libelle: string }[] = [
  { type: "compteRendu", libelle: "Comptes rendus" },
  { type: "ordonnance", libelle: "Ordonnances" },
  { type: "analyse", libelle: "Analyses" },
  { type: "resultat", libelle: "Résultats" },
  { type: "imagerie", libelle: "Imagerie" },
];

export default function DossierCardiologique({ patientUserId }: Props) {
  const [chargement, setChargement] = useState(true);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);

  useEffect(() => {
    let actif = true;

    async function charger() {
      setChargement(true);

      const { data: patient } = await supabase
        .from("patients")
        .select(
          "id, nom, age, sexe, pathologie, statut, antecedents, traitement, allergies, note"
        )
        .eq("patient_user_id", patientUserId)
        .maybeSingle();

      if (!actif) return;

      if (!patient) {
        setFiche(null);
        setDocuments([]);
        setChargement(false);
        return;
      }

      setFiche(patient as Fiche);

      const { data: docs } = await supabase
        .from("documents")
        .select("id, type, titre, note, created_at")
        .eq("patient_id", patient.id)
        .order("created_at", { ascending: false });

      if (!actif) return;

      setDocuments((docs ?? []) as Document[]);
      setChargement(false);
    }

    void charger();

    return () => {
      actif = false;
    };
  }, [patientUserId]);

  if (chargement) {
    return <ActivityIndicator style={styles.loader} size="large" color="#188B8B" />;
  }

  if (!fiche) {
    return (
      <Text style={styles.vide}>
        Dossier indisponible : le patient n’a pas autorisé l’accès.
      </Text>
    );
  }

  return (
    <ScrollView style={styles.conteneur}>
      <Text style={styles.titre}>{fiche.nom}</Text>
      <Text style={styles.ligne}>Âge : {fiche.age ?? "—"} · Sexe : {fiche.sexe ?? "—"}</Text>
      <Text style={styles.ligne}>Pathologie : {fiche.pathologie ?? "—"}</Text>
      <Text style={styles.ligne}>Statut : {fiche.statut ?? "—"}</Text>
      <Text style={styles.ligne}>
        Antécédents : {fiche.antecedents?.join(", ") || "—"}
      </Text>
      <Text style={styles.ligne}>
        Traitement : {fiche.traitement?.join(", ") || "—"}
      </Text>
      <Text style={styles.ligne}>Allergies : {fiche.allergies ?? "—"}</Text>
      {fiche.note ? <Text style={styles.ligne}>Note : {fiche.note}</Text> : null}

      {SECTIONS.map((section) => {
        const items = documents.filter((d) => d.type === section.type);
        return (
          <View key={section.type} style={styles.section}>
            <Text style={styles.sousTitre}>
              {section.libelle} ({items.length})
            </Text>
            {items.length === 0 ? (
              <Text style={styles.vide}>Aucun document</Text>
            ) : (
              items.map((doc) => (
                <View key={doc.id} style={styles.carte}>
                  <Text style={styles.docTitre}>{doc.titre}</Text>
                  <Text style={styles.docDate}>
                    {new Date(doc.created_at).toLocaleDateString("fr-FR")}
                  </Text>
                  {doc.note ? <Text style={styles.ligne}>{doc.note}</Text> : null}
                </View>
              ))
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteneur: { maxHeight: 480 },
  loader: { marginVertical: 24 },
  titre: { fontSize: 20, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  ligne: { fontSize: 14, color: "#334155", marginBottom: 4 },
  sousTitre: { fontSize: 16, fontWeight: "700", color: "#188B8B", marginBottom: 6 },
  section: { marginTop: 16 },
  carte: {
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  docTitre: { fontSize: 15, fontWeight: "600", color: "#0F172A" },
  docDate: { fontSize: 12, color: "#64748B", marginBottom: 4 },
  vide: { fontSize: 14, color: "#64748B", fontStyle: "italic" },
});