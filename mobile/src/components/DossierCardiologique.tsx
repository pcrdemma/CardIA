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
  doctorId: string;
};

type FichePatient = {
  id: string;
  nom: string | null;
  age: number | null;
  sexe: string | null;
  pathologie: string | null;
  statut: string | null;
  fc: number | null;
  tension: string | null;
  spo2: number | null;
  prochain_rdv: string | null;
  derniere_consultation: string | null;
  antecedents: string[] | null;
  traitement: string[] | null;
  allergies: string | null;
  note: string | null;
};

type DocumentPatient = {
  id: string;
  type: string | null;
  titre: string | null;
  note: string | null;
  created_at: string | null;
};

type ProfilPatient = {
  full_name: string | null;
  phone_country_code: string | null;
  phone_number: string | null;
};

// ID précis de la fiche Elton John appartenant à Dr Maboul.
const FICHE_ELTON_JOHN_ID = "9a07a01a-fd33-428e-b512-019b4c08d63b";

function afficherListe(valeurs: string[] | null): string {
  if (!valeurs || valeurs.length === 0) return "Non renseigné";
  return valeurs.join(", ");
}

function afficherDate(dateTexte: string | null): string {
  if (!dateTexte) return "Non renseignée";

  const date = new Date(dateTexte);
  if (Number.isNaN(date.getTime())) return dateTexte;

  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function DossierCardiologique({
  patientUserId,
  doctorId,
}: Props) {
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [fiche, setFiche] = useState<FichePatient | null>(null);
  const [profil, setProfil] = useState<ProfilPatient | null>(null);
  const [documents, setDocuments] = useState<DocumentPatient[]>([]);

  useEffect(() => {
    let actif = true;

    async function chargerDossier() {
      setChargement(true);
      setErreur("");
      setFiche(null);
      setProfil(null);
      setDocuments([]);

      if (!patientUserId || !doctorId) {
        setErreur("L’identifiant du patient ou du médecin est manquant.");
        setChargement(false);
        return;
      }

      // On cible la fiche précise : ce patient possède plusieurs fiches.
      const { data: ficheTrouvee, error: erreurFiche } = await supabase
        .from("patients")
        .select(
          "id, nom, age, sexe, pathologie, statut, fc, tension, spo2, prochain_rdv, derniere_consultation, antecedents, traitement, allergies, note"
        )
        .eq("id", FICHE_ELTON_JOHN_ID)
        .eq("patient_user_id", patientUserId)
        .eq("doctor_id", doctorId)
        .maybeSingle();

      if (!actif) return;

      if (erreurFiche) {
        setErreur(
          `Erreur lors du chargement de la fiche : ${erreurFiche.message}`
        );
        setChargement(false);
        return;
      }

      if (!ficheTrouvee) {
        setErreur(
          "Fiche Elton John introuvable pour ce médecin. Vérifie les identifiants et les politiques RLS."
        );
        setChargement(false);
        return;
      }

      const ficheChargee = ficheTrouvee as FichePatient;
      setFiche(ficheChargee);

      const [resultatDocuments, resultatProfil] = await Promise.all([
        supabase
          .from("documents")
          .select("id, type, titre, note, created_at")
          .eq("patient_id", ficheChargee.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("profiles")
          .select("full_name, phone_country_code, phone_number")
          .eq("id", patientUserId)
          .maybeSingle(),
      ]);

      if (!actif) return;

      if (resultatDocuments.error) {
        setErreur(
          `La fiche est chargée, mais les documents n’ont pas pu être lus : ${resultatDocuments.error.message}`
        );
      } else {
        setDocuments((resultatDocuments.data ?? []) as DocumentPatient[]);
      }

      if (resultatProfil.error) {
        setErreur((messageActuel) =>
          messageActuel
            ? `${messageActuel}\nLe profil n’a pas pu être lu : ${resultatProfil.error.message}`
            : `Le profil n’a pas pu être lu : ${resultatProfil.error.message}`
        );
      } else {
        setProfil((resultatProfil.data ?? null) as ProfilPatient | null);
      }

      setChargement(false);
    }

    void chargerDossier();

    return () => {
      actif = false;
    };
  }, [patientUserId, doctorId]);

  if (chargement) {
    return (
      <View style={styles.etat}>
        <ActivityIndicator size="large" color="#188B8B" />
        <Text style={styles.texteEtat}>
          Chargement du dossier et des documents…
        </Text>
      </View>
    );
  }

  if (!fiche) {
    return (
      <View style={styles.blocErreur}>
        <Text style={styles.titreErreur}>Dossier indisponible</Text>
        <Text style={styles.texteErreur}>
          {erreur || "La fiche du patient n’a pas été trouvée."}
        </Text>
      </View>
    );
  }

  const telephone =
    [profil?.phone_country_code, profil?.phone_number]
      .filter((partie): partie is string => Boolean(partie?.trim()))
      .join(" ") || "Non renseigné";

  return (
    <ScrollView
      style={styles.conteneur}
      contentContainerStyle={styles.contenu}
      nestedScrollEnabled
    >
      {erreur ? (
        <View style={styles.blocErreur}>
          <Text style={styles.texteErreur}>{erreur}</Text>
        </View>
      ) : null}

      <View style={styles.carte}>
        <Text style={styles.titre}>
          {fiche.nom || profil?.full_name || "Patient"}
        </Text>
        <Text style={styles.sousTitre}>Informations personnelles</Text>
        <Text style={styles.ligne}>Téléphone : {telephone}</Text>
        <Text style={styles.ligne}>Âge : {fiche.age ?? "Non renseigné"}</Text>
        <Text style={styles.ligne}>
          Sexe : {fiche.sexe || "Non renseigné"}
        </Text>
      </View>

      <View style={styles.carte}>
        <Text style={styles.sousTitre}>Informations médicales</Text>
        <Text style={styles.ligne}>
          Pathologie : {fiche.pathologie || "Non renseignée"}
        </Text>
        <Text style={styles.ligne}>
          Statut : {fiche.statut || "Non renseigné"}
        </Text>
        <Text style={styles.ligne}>
          Fréquence cardiaque : {fiche.fc ?? "—"} BPM
        </Text>
        <Text style={styles.ligne}>
          Tension : {fiche.tension || "Non renseignée"}
        </Text>
        <Text style={styles.ligne}>SpO₂ : {fiche.spo2 ?? "—"} %</Text>
        <Text style={styles.ligne}>
          Antécédents : {afficherListe(fiche.antecedents)}
        </Text>
        <Text style={styles.ligne}>
          Traitement : {afficherListe(fiche.traitement)}
        </Text>
        <Text style={styles.ligne}>
          Allergies : {fiche.allergies || "Non renseignées"}
        </Text>
        <Text style={styles.ligne}>
          Note : {fiche.note || "Aucune note"}
        </Text>
        <Text style={styles.ligne}>
          Dernière consultation : {afficherDate(fiche.derniere_consultation)}
        </Text>
        <Text style={styles.ligne}>
          Prochain rendez-vous : {afficherDate(fiche.prochain_rdv)}
        </Text>
      </View>

      <View style={styles.carte}>
        <Text style={styles.sousTitre}>
          Tous les documents ({documents.length})
        </Text>

        {documents.length === 0 ? (
          <Text style={styles.texteVide}>
            Aucun document trouvé pour cette fiche.
          </Text>
        ) : (
          documents.map((document) => (
            <View key={document.id} style={styles.document}>
              <Text style={styles.titreDocument}>
                {document.titre || "Document sans titre"}
              </Text>
              <Text style={styles.metaDocument}>
                Type : {document.type || "Non précisé"}
              </Text>
              <Text style={styles.metaDocument}>
                Ajouté le : {afficherDate(document.created_at)}
              </Text>
              {document.note ? (
                <Text style={styles.noteDocument}>{document.note}</Text>
              ) : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    maxHeight: 440,
  },
  contenu: {
    paddingBottom: 12,
    gap: 12,
  },
  etat: {
    alignItems: "center",
    paddingVertical: 24,
  },
  texteEtat: {
    color: "#475569",
    marginTop: 10,
  },
  carte: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
  },
  titre: {
    color: "#0F172A",
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 8,
  },
  sousTitre: {
    color: "#188B8B",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  ligne: {
    color: "#334155",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 3,
  },
  document: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 9,
    padding: 11,
    marginTop: 8,
  },
  titreDocument: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "700",
  },
  metaDocument: {
    color: "#64748B",
    fontSize: 12,
    marginTop: 4,
  },
  noteDocument: {
    color: "#334155",
    fontSize: 14,
    marginTop: 8,
  },
  texteVide: {
    color: "#64748B",
    fontStyle: "italic",
  },
  blocErreur: {
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  titreErreur: {
    color: "#B42318",
    fontWeight: "700",
    marginBottom: 4,
  },
  texteErreur: {
    color: "#B42318",
    fontSize: 13,
    lineHeight: 19,
  },
});