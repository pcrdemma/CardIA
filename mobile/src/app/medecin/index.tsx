import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";
import AlerteRythmeBas, {
  PointBpm,
} from "../../components/AlerteRythmeBas";
import { Patient, usePatients } from "../../data/patientsStore";

type AlerteBpm = {
  patientUserId: string;
  doctorId: string;
  nomPatient: string;
  evolution: PointBpm[];
};

type RendezVousResume = {
  patient_name: string;
  date: string;
  heure: string;
  motif: string;
};

type DernierMessageResume = {
  texte: string;
  created_at: string;
  sender_role: string;
  nomPatient: string;
};

function dateLocale(): string {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

function afficherDate(dateTexte: string | null | undefined): string {
  if (!dateTexte) return "Date non renseignée";

  // Évite un décalage de jour pour les dates ISO YYYY-MM-DD.
  const correspondance = dateTexte.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (correspondance) {
    const [, annee, mois, jour] = correspondance;

    return new Date(
      Number(annee),
      Number(mois) - 1,
      Number(jour)
    ).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
    });
  }

  const date = new Date(dateTexte);
  if (Number.isNaN(date.getTime())) return dateTexte;

  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
  });
}

function afficherDateHeure(dateTexte: string): string {
  const date = new Date(dateTexte);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function nomMedecinDepuisEmail(email: string): string {
  const emailNormalise = email.toLowerCase();

  if (emailNormalise === "drgrey@cardia.com") return "Dr Grey";
  if (emailNormalise === "drmaboul@cardia.com") return "Dr Maboul";
  if (emailNormalise === "drhouse@cardia.com") return "Dr House";

  return "Docteur";
}

function trouverDernierPatient(patients: Patient[]): Patient | null {
  const patientsAvecDate = patients
    .filter((patient) => patient.derniere_consultation)
    .sort((a, b) => {
      const dateA = new Date(a.derniere_consultation ?? "").getTime();
      const dateB = new Date(b.derniere_consultation ?? "").getTime();
      return dateB - dateA;
    });

  return patientsAvecDate[0] ?? patients[0] ?? null;
}

function trouverPatientProchainRdv(patients: Patient[]): Patient | null {
  const aujourdhui = dateLocale();

  const patientsAvecRdv = patients
    .filter((patient) => patient.prochain_rdv)
    .sort((a, b) => {
      const dateA = a.prochain_rdv ?? "";
      const dateB = b.prochain_rdv ?? "";
      return dateA.localeCompare(dateB);
    });

  return (
    patientsAvecRdv.find(
      (patient) => (patient.prochain_rdv ?? "") >= aujourdhui
    ) ??
    patientsAvecRdv[0] ??
    null
  );
}

export default function IndexMedecinScreen() {
  const router = useRouter();

  const {
    patients,
    chargement: chargementPatients,
    recharger: rechargerPatients,
  } = usePatients();

  const [nomMedecin, setNomMedecin] = useState("Docteur");
  const [emailMedecin, setEmailMedecin] = useState("");
  const [nombreRendezVousAujourdhui, setNombreRendezVousAujourdhui] =
    useState(0);
  const [prochainRendezVous, setProchainRendezVous] =
    useState<RendezVousResume | null>(null);
  const [dernierMessage, setDernierMessage] =
    useState<DernierMessageResume | null>(null);
  const [chargementAccueil, setChargementAccueil] = useState(true);
  const [alerte, setAlerte] = useState<AlerteBpm | null>(null);

  // alertes_bpm.id est un UUID, donc une chaîne de caractères.
  const dejaAlertes = useRef<Set<string>>(new Set());

  const estDrMaboul = emailMedecin === "drmaboul@cardia.com";

  const chargerAccueil = useCallback(async () => {
    setChargementAccueil(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setNomMedecin("Docteur");
        setEmailMedecin("");
        setNombreRendezVousAujourdhui(0);
        setProchainRendezVous(null);
        setDernierMessage(null);
        return;
      }

      const email = authData.user.email?.trim().toLowerCase() ?? "";
      setEmailMedecin(email);

      let nom = email ? nomMedecinDepuisEmail(email) : "Docteur";

      const { data: profil, error: erreurProfil } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (erreurProfil) {
        console.warn("Erreur de chargement du profil :", erreurProfil.message);
      } else if (profil?.full_name?.trim()) {
        nom = profil.full_name.trim();
      }

      setNomMedecin(nom);

      if (!email) {
        setNombreRendezVousAujourdhui(0);
        setProchainRendezVous(null);
        setDernierMessage(null);
        return;
      }

      const aujourdhui = dateLocale();

      const { data: rendezVousDuJour, error: erreurCompteur } =
        await supabase
          .from("rendez_vous")
          .select("id")
          .eq("doctor_email", email)
          .eq("date", aujourdhui);

      if (erreurCompteur) {
        console.warn(
          "Erreur de chargement du compteur de rendez-vous :",
          erreurCompteur.message
        );
        setNombreRendezVousAujourdhui(0);
      } else {
        setNombreRendezVousAujourdhui(rendezVousDuJour?.length ?? 0);
      }

      const { data: rendezVous, error: erreurRendezVous } = await supabase
        .from("rendez_vous")
        .select("patient_name, date, heure, motif")
        .eq("doctor_email", email)
        .gte("date", aujourdhui)
        .order("date", { ascending: true })
        .order("heure", { ascending: true })
        .limit(1);

      if (erreurRendezVous) {
        console.warn(
          "Erreur de chargement du prochain rendez-vous :",
          erreurRendezVous.message
        );
        setProchainRendezVous(null);
      } else {
        setProchainRendezVous(rendezVous?.[0] ?? null);
      }

      const { data: conversations, error: erreurConversations } =
        await supabase
          .from("conversations")
          .select("id, patient_id, patients(nom)")
          .eq("doctor_id", authData.user.id);

      if (erreurConversations) {
        console.warn(
          "Erreur de chargement des conversations :",
          erreurConversations.message
        );
        setDernierMessage(null);
      } else {
        const lignes = conversations ?? [];
        const idsConversations = lignes.map(
          (conversation) => conversation.id
        );

        if (idsConversations.length === 0) {
          setDernierMessage(null);
        } else {
          const { data: messages, error: erreurMessages } = await supabase
            .from("messages")
            .select("conversation_id, texte, created_at, sender_role")
            .in("conversation_id", idsConversations)
            .order("created_at", { ascending: false })
            .limit(1);

          if (erreurMessages) {
            console.warn(
              "Erreur de chargement du dernier message :",
              erreurMessages.message
            );
            setDernierMessage(null);
          } else {
            const message = messages?.[0];

            if (!message) {
              setDernierMessage(null);
            } else {
              const conversation = lignes.find(
                (item) => item.id === message.conversation_id
              );

              const patientLie = conversation?.patients as
                | { nom?: string }
                | { nom?: string }[]
                | null;

              const nomPatient = Array.isArray(patientLie)
                ? patientLie[0]?.nom
                : patientLie?.nom;

              setDernierMessage({
                texte: message.texte,
                created_at: message.created_at,
                sender_role: message.sender_role,
                nomPatient: nomPatient ?? "Patient",
              });
            }
          }
        }
      }
    } catch (error) {
      console.error("Erreur inattendue sur l’accueil médecin :", error);
      Alert.alert(
        "Erreur",
        "Impossible d’actualiser les informations de l’accueil."
      );
    } finally {
      setChargementAccueil(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void chargerAccueil();
      void rechargerPatients();
    }, [chargerAccueil, rechargerPatients])
  );

  useEffect(() => {
    if (!estDrMaboul) return;

    let actif = true;

    type LigneAlerte = {
      id: string;
      patient_email: string | null;
      doctor_email: string;
      bpm: number;
      created_at: string;
    };

    const afficherAlerte = async (ligne: LigneAlerte) => {
      if (dejaAlertes.current.has(ligne.id)) return;
      dejaAlertes.current.add(ligne.id);

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!actif) return;

      const doctorId = authData.user?.id;

      if (authError || !doctorId || !ligne.patient_email) {
        console.warn(
          "Impossible d’identifier le médecin ou le patient de l’alerte."
        );
        return;
      }

      // Cette fiche est celle d’Elton John associée à Dr Maboul.
      const { data: patient, error: erreurPatient } = await supabase
        .from("patients")
        .select("id, patient_user_id, nom")
        .eq("id", "9a07a01a-fd33-428e-b512-019b4c08d63b")
        .eq("doctor_id", doctorId)
        .eq("patient_user_id", "1929bbd3-1c4e-4361-8b0a-d3afc368699d")
        .maybeSingle();

      if (!actif) return;

      if (erreurPatient || !patient?.patient_user_id) {
        console.warn(
          "Impossible de retrouver le dossier patient :",
          erreurPatient?.message
        );
        return;
      }

      const { data: evolutionRows, error: erreurEvolution } = await supabase
        .from("alertes_bpm")
        .select("bpm, created_at")
        .eq("doctor_email", ligne.doctor_email)
        .eq("patient_email", ligne.patient_email)
        .order("created_at", { ascending: false })
        .limit(6);

      if (!actif) return;

      if (erreurEvolution) {
        console.warn(
          "Erreur historique BPM :",
          erreurEvolution.message
        );
      }

      setAlerte({
        patientUserId: patient.patient_user_id,
        doctorId,
        nomPatient: patient.nom || "Elton John",
        evolution: (evolutionRows ?? []).reverse() as PointBpm[],
      });
    };

    const chargerDerniereAlerte = async () => {
      const { data, error } = await supabase
        .from("alertes_bpm")
        .select("id, patient_email, doctor_email, bpm, created_at")
        .eq("doctor_email", "drmaboul@cardia.com")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.warn("Erreur dernière alerte :", error.message);
        return;
      }

      if (actif && data && Number(data.bpm) <= 30) {
        await afficherAlerte(data as LigneAlerte);
      }
    };

    const canal = supabase
      .channel("alertes-bpm-maboul")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "alertes_bpm",
          filter: "doctor_email=eq.drmaboul@cardia.com",
        },
        (payload) => {
          const ligne = payload.new as LigneAlerte;

          if (Number(ligne.bpm) <= 30) {
            void afficherAlerte(ligne);
          }
        }
      )
      .subscribe();

    void chargerDerniereAlerte();

    return () => {
      actif = false;
      void supabase.removeChannel(canal);
    };
  }, [estDrMaboul]);

  const deconnecter = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      Alert.alert("Erreur", "La déconnexion est impossible pour le moment.");
      return;
    }

    router.replace("/");
  };

  const ouvrirPage = (chemin: string) => {
    router.push(chemin as never);
  };

  const dernierPatient = trouverDernierPatient(patients);
  const patientProchainRdv = trouverPatientProchainRdv(patients);
  const nbEnAlerte = patients.filter((patient) => patient.statut === "alerte").length;
  const nbASurveiller = patients.filter(
    (patient) => patient.statut === "surveiller"
  ).length;
  const nbStables = patients.filter((patient) => patient.statut === "stable").length;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.label}>ESPACE MÉDECIN</Text>
            <Text style={styles.title}>Bonjour, {nomMedecin}</Text>
          </View>

          <TouchableOpacity onPress={() => void deconnecter()}>
            <Text style={styles.logout}>Déconnexion</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.alertCard}
          activeOpacity={0.8}
          onPress={() => ouvrirPage("/medecin/patients")}
        >
          <Text style={styles.alertTitle}>Résumé des patients</Text>

          {chargementPatients ? (
            <ActivityIndicator color="#188B8B" />
          ) : (
            <>
              <Text style={styles.alertText}>
                {patients.length} patient(s) suivi(s)
              </Text>

              <View style={styles.resumeStatuts}>
                <View style={[styles.statutBadge, styles.badgeAlerte]}>
                  <Text style={[styles.statutNombre, { color: "#C0392B" }]}>
                    {nbEnAlerte}
                  </Text>
                  <Text style={[styles.statutLibelle, { color: "#C0392B" }]}>
                    En alerte
                  </Text>
                </View>

                <View style={[styles.statutBadge, styles.badgeSurveiller]}>
                  <Text style={[styles.statutNombre, { color: "#B9770E" }]}>
                    {nbASurveiller}
                  </Text>
                  <Text style={[styles.statutLibelle, { color: "#B9770E" }]}>
                    À surveiller
                  </Text>
                </View>

                <View style={[styles.statutBadge, styles.badgeStable]}>
                  <Text style={[styles.statutNombre, { color: "#188B8B" }]}>
                    {nbStables}
                  </Text>
                  <Text style={[styles.statutLibelle, { color: "#188B8B" }]}>
                    Stables
                  </Text>
                </View>
              </View>
            </>
          )}

          <Text style={styles.cardLink}>Voir les patients ›</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Tableau de bord</Text>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            {chargementPatients ? (
              <ActivityIndicator color="#188B8B" />
            ) : (
              <Text style={styles.statNumber}>{patients.length}</Text>
            )}
            <Text style={styles.statLabel}>Patients suivis</Text>
          </View>

          <View style={styles.statCard}>
            {chargementAccueil ? (
              <ActivityIndicator color="#188B8B" />
            ) : (
              <Text style={styles.statNumber}>
                {nombreRendezVousAujourdhui}
              </Text>
            )}
            <Text style={styles.statLabel}>Rendez-vous aujourd’hui</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Accès rapide</Text>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.75}
          onPress={() => ouvrirPage("/medecin/planning")}
        >
          <Text style={styles.cardTitle}>📅 Planning</Text>
          {chargementAccueil ? (
            <Text style={styles.cardText}>Chargement du planning…</Text>
          ) : prochainRendezVous ? (
            <>
              <Text style={styles.cardHighlight}>
                Prochain rendez-vous · {prochainRendezVous.patient_name}
              </Text>
              <Text style={styles.cardText}>
                {afficherDate(prochainRendezVous.date)} à{" "}
                {prochainRendezVous.heure}
              </Text>
              <Text style={styles.cardText}>{prochainRendezVous.motif}</Text>
            </>
          ) : (
            <Text style={styles.cardText}>Aucun rendez-vous à venir.</Text>
          )}
          <Text style={styles.cardLink}>Ouvrir le planning ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.75}
          onPress={() => ouvrirPage("/medecin/patients")}
        >
          <Text style={styles.cardTitle}>🧑‍⚕️ Patients</Text>
          {chargementPatients ? (
            <Text style={styles.cardText}>Chargement des patients…</Text>
          ) : dernierPatient ? (
            <>
              <Text style={styles.cardHighlight}>{dernierPatient.nom}</Text>
              <Text style={styles.cardText}>
                {dernierPatient.derniere_consultation
                  ? `Dernière consultation : ${afficherDate(
                    dernierPatient.derniere_consultation
                  )}`
                  : dernierPatient.pathologie || "Patient suivi"}
              </Text>
            </>
          ) : (
            <Text style={styles.cardText}>Aucun patient dans votre liste.</Text>
          )}
          <Text style={styles.cardLink}>Voir les patients ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.75}
          onPress={() => ouvrirPage("/medecin/dossiers")}
        >
          <Text style={styles.cardTitle}>📁 Dossiers patients</Text>
          {chargementPatients ? (
            <Text style={styles.cardText}>Chargement des dossiers…</Text>
          ) : patientProchainRdv ? (
            <>
              <Text style={styles.cardHighlight}>
                À revoir · {patientProchainRdv.nom}
              </Text>
              <Text style={styles.cardText}>
                Prochain rendez-vous :{" "}
                {afficherDate(patientProchainRdv.prochain_rdv)}
              </Text>
              <Text style={styles.cardText}>
                {patientProchainRdv.pathologie || "Dossier patient"}
              </Text>
            </>
          ) : dernierPatient ? (
            <>
              <Text style={styles.cardHighlight}>{dernierPatient.nom}</Text>
              <Text style={styles.cardText}>
                {dernierPatient.derniere_consultation
                  ? `Dernière consultation : ${afficherDate(
                    dernierPatient.derniere_consultation
                  )}`
                  : "Consultez les dossiers de vos patients."}
              </Text>
            </>
          ) : (
            <Text style={styles.cardText}>Aucun dossier à afficher.</Text>
          )}
          <Text style={styles.cardLink}>Ouvrir les dossiers ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.75}
          onPress={() => ouvrirPage("/medecin/messagerie")}
        >
          <Text style={styles.cardTitle}>💬 Messagerie</Text>
          {chargementAccueil ? (
            <Text style={styles.cardText}>Chargement des messages…</Text>
          ) : dernierMessage ? (
            <>
              <Text style={styles.cardHighlight}>
                {dernierMessage.nomPatient}
                {dernierMessage.sender_role === "patient"
                  ? " vous a écrit"
                  : " · dernier échange"}
              </Text>
              <Text style={styles.cardText} numberOfLines={2}>
                {dernierMessage.texte}
              </Text>
              <Text style={styles.cardDate}>
                {afficherDateHeure(dernierMessage.created_at)}
              </Text>
            </>
          ) : (
            <Text style={styles.cardText}>Aucun message pour le moment.</Text>
          )}
          <Text style={styles.cardLink}>Ouvrir la messagerie ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.75}
          onPress={() => ouvrirPage("/medecin/profil")}
        >
          <Text style={styles.cardTitle}>👤 Mon profil</Text>
          <Text style={styles.cardHighlight}>{nomMedecin}</Text>
          <Text style={styles.cardText}>
            {emailMedecin || "Adresse courriel non disponible"}
          </Text>
          <Text style={styles.cardLink}>Voir mon profil ›</Text>
        </TouchableOpacity>
      </ScrollView>

      <AlerteRythmeBas
        visible={alerte !== null}
        nomPatient={alerte?.nomPatient ?? ""}
        evolution={alerte?.evolution ?? []}
        emailMedecin={emailMedecin}
        patientUserId={alerte?.patientUserId}
        doctorId={alerte?.doctorId}
        onFermer={() => setAlerte(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F4F8FB",
  },
  container: {
    flexGrow: 1,
    padding: 22,
    backgroundColor: "#F4F8FB",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  headerText: {
    flex: 1,
    paddingRight: 10,
  },
  label: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    color: "#17324D",
    fontSize: 23,
    fontWeight: "700",
    marginTop: 5,
  },
  logout: {
    color: "#D9534F",
    fontWeight: "600",
  },
  alertCard: {
    backgroundColor: "#FFF3E5",
    borderRadius: 14,
    padding: 18,
    marginBottom: 24,
  },
  alertTitle: {
    color: "#8A4B08",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 7,
  },
  alertText: {
    color: "#795B3A",
    lineHeight: 20,
  },
  sectionTitle: {
    color: "#17324D",
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 22,
  },
  statCard: {
    flex: 1,
    minHeight: 100,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 17,
  },
  statNumber: {
    color: "#188B8B",
    fontSize: 27,
    fontWeight: "700",
  },
  statLabel: {
    color: "#687786",
    marginTop: 5,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 18,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  cardTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  cardHighlight: {
    color: "#188B8B",
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 5,
  },
  cardText: {
    color: "#687786",
    lineHeight: 21,
  },
  cardDate: {
    color: "#8A9AA8",
    fontSize: 12,
    marginTop: 5,
  },
  cardLink: {
    color: "#188B8B",
    fontWeight: "700",
    marginTop: 12,
  },
  resumeStatuts: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  statutBadge: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  badgeAlerte: {
    backgroundColor: "#FDECEA",
  },
  badgeSurveiller: {
    backgroundColor: "#FEF5E7",
  },
  badgeStable: {
    backgroundColor: "#E7F4F4",
  },
  statutNombre: {
    fontSize: 18,
    fontWeight: "700",
  },
  statutLibelle: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 2,
  },
});