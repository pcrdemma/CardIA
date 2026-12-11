import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Calendar } from "react-native-calendars";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { supabase } from "../../lib/supabase";
import { lireConsentementAlertes } from "../../lib/consentement";

type Periode = "Matin" | "Après-midi";

type Creneau = {
  heure: string;
  periode: Periode;
};

type Medecin = {
  id: string;
  nom: string;
  specialite: string;
  email: string;
};

type RendezVous = {
  id: string;
  type: string;
  doctor_email: string;
  doctor_name: string;
  patient_email: string;
  patient_name: string;
  motif: string;
  lieu: string | null;
  date: string;
  heure: string;
  presence_confirmee: boolean;
};

type ConversationApercu = {
  id: string;
  nom: string;
  specialite: string;
  texte: string;
  heure: string;
  dateCreation: number;
  nonLu: boolean;
};

type EtatMessagerie = {
  dernieresLectures?: Record<string, number>;
};

const MEDECINS: Medecin[] = [
  {
    id: "drgrey",
    nom: "Dr Grey",
    specialite: "Dermatologue",
    email: "drgrey@cardia.com",
  },
  {
    id: "drmaboul",
    nom: "Dr Maboul",
    specialite: "Cardiologue",
    email: "drmaboul@cardia.com",
  },
  {
    id: "drhouse",
    nom: "Dr House",
    specialite: "Généraliste",
    email: "drhouse@cardia.com",
  },
];

const LIEUX = ["Cabinet principal", "Centre médical"];

const HEURES_MATIN = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
];

const HEURES_APRES_MIDI = [
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
];

const MIN_BPM_SIMULE = 35;
const MAX_BPM_SIMULE = 220;

function obtenirEtatBpm(bpm: number) {
  if (bpm < 50) {
    return { label: "Très bas — simulation", couleur: "#FF1744" };
  }

  if (bpm < 60) {
    return { label: "Bas — simulation", couleur: "#FF9100" };
  }

  if (bpm <= 100) {
    return { label: "Plage habituelle — simulation", couleur: "#00C853" };
  }

  if (bpm < 150) {
    return { label: "Élevé — simulation", couleur: "#FF9100" };
  }

  return { label: "Très élevé — simulation", couleur: "#FF1744" };
}

function creerArcBpm(debutBpm: number, finBpm: number): string {
  const centreX = 150;
  const centreY = 148;
  const rayon = 112;

  const progressionDebut =
    (debutBpm - MIN_BPM_SIMULE) /
    (MAX_BPM_SIMULE - MIN_BPM_SIMULE);
  const progressionFin =
    (finBpm - MIN_BPM_SIMULE) /
    (MAX_BPM_SIMULE - MIN_BPM_SIMULE);

  const angleDebut = Math.PI - progressionDebut * Math.PI;
  const angleFin = Math.PI - progressionFin * Math.PI;

  const x1 = centreX + rayon * Math.cos(angleDebut);
  const y1 = centreY - rayon * Math.sin(angleDebut);
  const x2 = centreX + rayon * Math.cos(angleFin);
  const y2 = centreY - rayon * Math.sin(angleFin);

  return `M ${x1} ${y1} A ${rayon} ${rayon} 0 0 1 ${x2} ${y2}`;
}

function JaugeBpm({ bpm }: { bpm: number }) {
  const largeur = 300;
  const hauteur = 178;
  const centreX = largeur / 2;
  const centreY = 148;
  const rayon = 112;
  const longueurAiguille = 88;

  const progression = Math.max(
    0,
    Math.min(
      1,
      (bpm - MIN_BPM_SIMULE) / (MAX_BPM_SIMULE - MIN_BPM_SIMULE)
    )
  );

  const angleRadians = ((180 - progression * 180) * Math.PI) / 180;
  const aiguilleX = centreX + longueurAiguille * Math.cos(angleRadians);
  const aiguilleY = centreY - longueurAiguille * Math.sin(angleRadians);
  const etat = obtenirEtatBpm(bpm);

  const segments = [
    { debut: 35, fin: 50, couleur: "#FF1744" },
    { debut: 50, fin: 60, couleur: "#FF9100" },
    { debut: 60, fin: 100, couleur: "#00C853" },
    { debut: 100, fin: 150, couleur: "#FF9100" },
    { debut: 150, fin: 220, couleur: "#FF1744" },
  ];

  return (
    <View style={styles.gaugeContainer}>
      <Svg width="100%" height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`}>
        <Path
          d={`M ${centreX - rayon} ${centreY} A ${rayon} ${rayon} 0 0 1 ${
            centreX + rayon
          } ${centreY}`}
          fill="none"
          stroke="#E9EEF2"
          strokeWidth={18}
          strokeLinecap="round"
        />

        {segments.map((segment) => (
          <Path
            key={`${segment.debut}-${segment.fin}`}
            d={creerArcBpm(segment.debut, segment.fin)}
            fill="none"
            stroke={segment.couleur}
            strokeWidth={18}
            strokeLinecap="round"
          />
        ))}

        {[0, 0.25, 0.5, 0.75, 1].map((repere) => {
          const angle = Math.PI - repere * Math.PI;

          return (
            <Line
              key={repere}
              x1={centreX + (rayon - 15) * Math.cos(angle)}
              y1={centreY - (rayon - 15) * Math.sin(angle)}
              x2={centreX + (rayon + 1) * Math.cos(angle)}
              y2={centreY - (rayon + 1) * Math.sin(angle)}
              stroke="#FFFFFF"
              strokeWidth={3}
              strokeLinecap="round"
            />
          );
        })}

        <Line
          x1={centreX}
          y1={centreY}
          x2={aiguilleX}
          y2={aiguilleY}
          stroke="#17324D"
          strokeWidth={5}
          strokeLinecap="round"
        />

        <Circle
          cx={centreX}
          cy={centreY}
          r={12}
          fill="#FFFFFF"
          stroke="#17324D"
          strokeWidth={5}
        />
        <Circle cx={centreX} cy={centreY} r={4} fill={etat.couleur} />
      </Svg>

      <View style={styles.gaugeLabels}>
        <Text style={styles.gaugeLabel}>35</Text>
        <Text style={styles.gaugeLabel}>100</Text>
        <Text style={styles.gaugeLabel}>220 BPM</Text>
      </View>
    </View>
  );
}

function melanger<T>(liste: T[]): T[] {
  const resultat = [...liste];

  for (let i = resultat.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [resultat[i], resultat[j]] = [resultat[j], resultat[i]];
  }

  return resultat;
}

function choisirHeuresAleatoires(heures: string[]): string[] {
  const nombreDisponibles = Math.floor(Math.random() * 4) + 2;

  return melanger(heures)
    .slice(0, nombreDisponibles)
    .sort((a, b) => a.localeCompare(b));
}

function genererCreneauxDisponibles(): Creneau[] {
  const matin = choisirHeuresAleatoires(HEURES_MATIN).map(
    (heure): Creneau => ({ heure, periode: "Matin" })
  );

  const apresMidi = choisirHeuresAleatoires(HEURES_APRES_MIDI).map(
    (heure): Creneau => ({ heure, periode: "Après-midi" })
  );

  return [...matin, ...apresMidi];
}

function dateLocale(date: string): string {
  const [annee, mois, jour] = date.split("-").map(Number);

  if (!annee || !mois || !jour) return date;

  return new Date(annee, mois - 1, jour).toLocaleDateString("fr-FR", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function dateAujourdhui(): string {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

function trierRendezVous(liste: RendezVous[]): RendezVous[] {
  return [...liste].sort((a, b) =>
    `${a.date}T${a.heure}`.localeCompare(`${b.date}T${b.heure}`)
  );
}

function dateHeureRendezVous(rdv: RendezVous): Date {
  const [annee, mois, jour] = rdv.date.split("-").map(Number);
  const [heure, minute] = rdv.heure.split(":").map(Number);

  return new Date(annee, mois - 1, jour, heure, minute);
}

function obtenirMedecin(
  nom: string,
  email?: string | null
): Medecin | undefined {
  const emailNormalise = email?.trim().toLowerCase();

  if (emailNormalise) {
    const parEmail = MEDECINS.find(
      (medecin) => medecin.email === emailNormalise
    );
    if (parEmail) return parEmail;
  }

  const nomNormalise = nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  return MEDECINS.find((medecin) =>
    nomNormalise.includes(medecin.nom.toLowerCase().replace("dr ", ""))
  );
}

export default function IndexPatientScreen() {
  const router = useRouter();

  const [modalVisible, setModalVisible] = useState(false);
  const [step, setStep] = useState(1);
  const [nomPatient, setNomPatient] = useState("Patient");
  const [emailPatient, setEmailPatient] = useState<string | null>(null);

  // BPM simulé : départ à 75 et diminution d'un point chaque seconde.
  const [bpm, setBpm] = useState(75);
  const alerteEnvoyee = useRef(false);

  const [typeRdv, setTypeRdv] = useState<string | null>(null);
  const [medecin, setMedecin] = useState<Medecin | null>(null);
  const [lieu, setLieu] = useState<string | null>(null);
  const [dateRdv, setDateRdv] = useState<string | null>(null);
  const [heureRdv, setHeureRdv] = useState<string | null>(null);
  const [plageRdv, setPlageRdv] = useState<string | null>(null);

  const [creneauxDisponibles, setCreneauxDisponibles] = useState<Creneau[]>([]);
  const [rendezVous, setRendezVous] = useState<RendezVous[]>([]);
  const [dernierMessage, setDernierMessage] =
    useState<ConversationApercu | null>(null);
  const [enregistrement, setEnregistrement] = useState(false);

  // Le BPM descend de 75 à 28, une unité par seconde.
  useEffect(() => {
    const intervalId = setInterval(() => {
      setBpm((valeurActuelle) => Math.max(28, valeurActuelle - 1));
    }, 1000);

    return () => clearInterval(intervalId);
  }, []);

  // Enregistre une seule alerte lorsque le BPM atteint 30 ou moins.
  useEffect(() => {
    if (bpm > 30 || alerteEnvoyee.current) return;

    // Le ref évite les doublons lors des rendus suivants.
    alerteEnvoyee.current = true;

    const envoyerAlerte = async () => {
      const {
        data: { user },
        error: erreurUtilisateur,
      } = await supabase.auth.getUser();

      if (erreurUtilisateur || !user) {
        console.error(
          "Impossible d'identifier le patient pour envoyer l'alerte."
        );
        return;
      }
      
      try {
        if ((await lireConsentementAlertes()) !== "accorde") return;
      } catch {
        return;
      }
      
      const { error } = await supabase.from("alertes_bpm").insert({
        patient_user_id: user.id,
        patient_email: user.email,
        doctor_email: "drmaboul@cardia.com",
        bpm,
        message: `Alerte de démonstration : BPM simulé à ${bpm}.`,
      });

      if (error) {
        console.error(
          "Erreur lors de l'envoi de l'alerte :",
          error.message
        );
      }
    };

    void envoyerAlerte();
  }, [bpm]);

  const chargerDonnees = useCallback(async () => {
    try {
      const {
        data: { user },
        error: erreurUtilisateur,
      } = await supabase.auth.getUser();

      if (erreurUtilisateur) throw erreurUtilisateur;

      if (!user?.email) {
        setEmailPatient(null);
        setNomPatient("Patient");
        setRendezVous([]);
        setDernierMessage(null);
        return;
      }

      const email = user.email.trim().toLowerCase();
      setEmailPatient(email);

      const { data: profil, error: erreurProfil } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (erreurProfil) {
        console.error("Erreur de chargement du profil :", erreurProfil.message);
      }

      setNomPatient(profil?.full_name?.trim() || "Patient");

      const { data: donneesRdv, error: erreurRdv } = await supabase
        .from("rendez_vous")
        .select(
          "id, doctor_email, doctor_name, patient_email, patient_name, type, date, heure, motif, lieu, presence_confirmee"
        )
        .eq("patient_email", email)
        .order("date", { ascending: true })
        .order("heure", { ascending: true });

      if (erreurRdv) {
        console.error(
          "Erreur de chargement des rendez-vous :",
          erreurRdv.message
        );
        setRendezVous([]);
      } else {
        setRendezVous(trierRendezVous((donneesRdv ?? []) as RendezVous[]));
      }

      // L’état de lecture est enregistré par messagerie.tsx dans AsyncStorage.
      let dernieresLectures: Record<string, number> = {};

      try {
        const etatBrut = await AsyncStorage.getItem(
          `messageriePatientEtat_${user.id}`
        );

        if (etatBrut) {
          const etat = JSON.parse(etatBrut) as EtatMessagerie;
          dernieresLectures = etat.dernieresLectures ?? {};
        }
      } catch (error) {
        console.error("Erreur de lecture de l’état de messagerie :", error);
      }

      // Les dossiers patient relient le compte aux conversations de chaque médecin.
      const { data: dossiers, error: dossiersError } = await supabase
        .from("patients")
        .select("id, doctor_id")
        .eq("patient_user_id", user.id);

      if (dossiersError) {
        console.error(
          "Erreur de chargement des dossiers patient :",
          dossiersError.message
        );
        setDernierMessage(null);
        return;
      }

      const dossiersDemo = dossiers ?? [];

      if (dossiersDemo.length === 0) {
        setDernierMessage(null);
        return;
      }

      const dossierIds = dossiersDemo.map((dossier) => dossier.id);

      const { data: conversations, error: conversationsError } =
        await supabase
          .from("conversations")
          .select("id, doctor_id, patient_id")
          .in("patient_id", dossierIds);

      if (conversationsError) {
        console.error(
          "Erreur de chargement des conversations :",
          conversationsError.message
        );
        setDernierMessage(null);
        return;
      }

      const conversationsDemo = conversations ?? [];

      if (conversationsDemo.length === 0) {
        setDernierMessage(null);
        return;
      }

      const doctorIds = [
        ...new Set(conversationsDemo.map((item) => item.doctor_id)),
      ];

      const { data: profilsMedecins, error: profilsError } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("id", doctorIds)
        .eq("role", "medecin");

      if (profilsError) {
        console.error(
          "Erreur de chargement des médecins :",
          profilsError.message
        );
        setDernierMessage(null);
        return;
      }

      const medecinsAutorises = new Map<string, Medecin>();

      for (const profilMedecin of profilsMedecins ?? []) {
        if (!profilMedecin.full_name) continue;

        const medecinTrouve = obtenirMedecin(profilMedecin.full_name);

        if (medecinTrouve) {
          medecinsAutorises.set(profilMedecin.id, medecinTrouve);
        }
      }

      const conversationsAutorisees = conversationsDemo.filter((conversation) =>
        medecinsAutorises.has(conversation.doctor_id)
      );

      if (conversationsAutorisees.length === 0) {
        setDernierMessage(null);
        return;
      }

      const conversationIds = conversationsAutorisees.map((item) => item.id);

      const { data: messages, error: messagesError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_role, texte, created_at")
        .in("conversation_id", conversationIds)
        .eq("sender_role", "doctor")
        .order("created_at", { ascending: false });

      if (messagesError) {
        console.error(
          "Erreur de chargement des messages :",
          messagesError.message
        );
        setDernierMessage(null);
        return;
      }

      // On ne conserve que le message médecin le plus récent de chaque conversation.
      const messageParConversation = new Map<
        string,
        { texte: string; created_at: string }
      >();

      for (const message of messages ?? []) {
        if (!messageParConversation.has(message.conversation_id)) {
          messageParConversation.set(message.conversation_id, {
            texte: message.texte,
            created_at: message.created_at,
          });
        }
      }

      const apercus = conversationsAutorisees.flatMap((conversation) => {
        const message = messageParConversation.get(conversation.id);
        const docteur = medecinsAutorises.get(conversation.doctor_id);

        if (!message || !docteur) return [];

        const dateCreation = new Date(message.created_at).getTime();

        if (!Number.isFinite(dateCreation)) return [];

        return [
          {
            id: conversation.id,
            nom: docteur.nom,
            specialite: docteur.specialite,
            texte: message.texte,
            heure: new Date(message.created_at).toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            dateCreation,
            nonLu: dateCreation > (dernieresLectures[conversation.id] ?? 0),
          },
        ];
      });

      const messagesNonLus = apercus
        .filter((message) => message.nonLu)
        .sort((a, b) => b.dateCreation - a.dateCreation);

      const tousLesMessages = apercus.sort(
        (a, b) => b.dateCreation - a.dateCreation
      );

      // Priorité au dernier message non lu ; sinon, aperçu du dernier message reçu.
      setDernierMessage(messagesNonLus[0] ?? tousLesMessages[0] ?? null);
    } catch (error) {
      console.error("Erreur de chargement de la page patient :", error);
      setDernierMessage(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let actif = true;

      const charger = async () => {
        await chargerDonnees();

        if (!actif) return;
      };

      void charger();

      return () => {
        actif = false;
      };
    }, [chargerDonnees])
  );

  const rendezVousAVenir = rendezVous.filter(
    (rdv) => dateHeureRendezVous(rdv).getTime() >= Date.now()
  );

  const prochainRendezVous = rendezVousAVenir[0];

  const reinitialiserSelection = () => {
    setTypeRdv(null);
    setMedecin(null);
    setLieu(null);
    setDateRdv(null);
    setHeureRdv(null);
    setPlageRdv(null);
    setCreneauxDisponibles([]);
  };

  const ouvrirPopup = () => {
    setStep(1);
    reinitialiserSelection();
    setModalVisible(true);
  };

  const fermerPopup = () => {
    setModalVisible(false);
    setStep(1);
    reinitialiserSelection();
  };

  const confirmerRendezVous = async () => {
    if (!emailPatient) {
      Alert.alert(
        "Connexion nécessaire",
        "Connectez-vous à votre compte patient pour prendre un rendez-vous."
      );
      return;
    }

    if (!typeRdv || !medecin || !dateRdv || !heureRdv || !plageRdv) {
      Alert.alert(
        "Information manquante",
        "Vérifiez les détails du rendez-vous."
      );
      return;
    }

    setEnregistrement(true);

    try {
      const { error } = await supabase.from("rendez_vous").insert({
        doctor_email: medecin.email,
        patient_email: emailPatient,
        patient_name: nomPatient,
        doctor_name: `${medecin.nom} — ${medecin.specialite}`,
        type: typeRdv,
        date: dateRdv,
        heure: heureRdv,
        motif: "Consultation",
        lieu: typeRdv === "cabinet" ? lieu : "Téléconsultation",
        presence_confirmee: false,
      });

      if (error) throw error;

      await chargerDonnees();
      fermerPopup();

      Alert.alert(
        "Rendez-vous confirmé",
        "Votre rendez-vous est enregistré et apparaîtra dans le planning du médecin."
      );
    } catch (error) {
      console.error("Erreur d’enregistrement du rendez-vous :", error);

      Alert.alert(
        "Erreur",
        "Impossible d'enregistrer le rendez-vous. Vérifiez les colonnes et les règles d'accès de la table rendez_vous dans Supabase."
      );
    } finally {
      setEnregistrement(false);
    }
  };

  const boutonDesactive = (desactive: boolean) => [
    styles.confirmButton,
    desactive && styles.confirmButtonDisabled,
  ];

  const afficherCreneaux = (periode: Periode) =>
    creneauxDisponibles.filter((creneau) => creneau.periode === periode);

  const etatBpm = obtenirEtatBpm(bpm);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.label}>ESPACE PATIENT</Text>
            <Text style={styles.title}>Bonjour, {nomPatient}</Text>
          </View>

          <TouchableOpacity onPress={() => router.replace("/")}>
            <Text style={styles.logout}>Déconnexion</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.heartCard}>
          <Text style={styles.cardLabel}>Rythme cardiaque</Text>

          <View style={styles.bpmRow}>
            <Text style={styles.heartRate}>
              {bpm} <Text style={styles.bpm}>BPM</Text>
            </Text>

            <View
              style={[
                styles.bpmStatusBadge,
                { backgroundColor: etatBpm.couleur },
              ]}
            >
              <Text style={styles.bpmStatusText}>{etatBpm.label}</Text>
            </View>
          </View>

          <JaugeBpm bpm={bpm} />

          <Text style={styles.simulationNotice}>
            Démonstration uniquement : valeur simulée, non mesurée.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Mon espace santé</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>📅 Mes rendez-vous</Text>

          {prochainRendezVous ? (
            <View style={styles.appointment}>
              <Text style={styles.appointmentTitle}>
                {prochainRendezVous.type === "cabinet"
                  ? "Consultation au cabinet"
                  : "Téléconsultation"}
              </Text>

              <Text style={styles.cardText}>
                📅 {dateLocale(prochainRendezVous.date)}
              </Text>
              <Text style={styles.cardText}>
                🕒 À partir de {prochainRendezVous.heure}
              </Text>
              <Text style={styles.cardText}>
                👨⚕️ {prochainRendezVous.doctor_name}
              </Text>

              {prochainRendezVous.type === "cabinet" &&
                prochainRendezVous.lieu && (
                  <Text style={styles.cardText}>
                    📍 {prochainRendezVous.lieu}
                  </Text>
                )}

              {rendezVousAVenir.length > 1 && (
                <Text style={styles.moreAppointments}>
                  Vous avez aussi d’autres rendez-vous à venir.
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.cardText}>Aucun rendez-vous à venir.</Text>
          )}

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.push("/patient/rendez-vous")}
          >
            <Text style={styles.secondaryButtonText}>
              Voir tous mes rendez-vous
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.button} onPress={ouvrirPopup}>
            <Text style={styles.buttonText}>Prendre rendez-vous</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.85}
          onPress={() => router.push("/patient/messagerie")}
        >
          <Text style={styles.cardTitle}>💬 Messagerie</Text>

          {dernierMessage ? (
            <View style={styles.messagePreview}>
              <View style={styles.messagePreviewHeader}>
                <View style={styles.messageDoctor}>
                  <Text style={styles.messageDoctorName}>
                    {dernierMessage.nom}
                  </Text>
                  <Text style={styles.messageSpecialty}>
                    {dernierMessage.specialite}
                  </Text>
                </View>

                {dernierMessage.nonLu && (
                  <View
                    style={styles.messageUnreadDot}
                    accessibilityLabel="Message non lu"
                  />
                )}
              </View>

              <Text style={styles.messagePreviewText} numberOfLines={2}>
                {dernierMessage.texte}
              </Text>
              <Text style={styles.messageTime}>{dernierMessage.heure}</Text>

              {dernierMessage.nonLu && (
                <Text style={styles.unreadLabel}>Nouveau message non lu</Text>
              )}
            </View>
          ) : (
            <Text style={styles.cardText}>
              Aucun message reçu pour le moment.
            </Text>
          )}

          <Text style={styles.openMessages}>Ouvrir la messagerie ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.85}
          onPress={() => router.push("/patient/documents")}
        >
          <Text style={styles.cardTitle}>📄 Mes documents</Text>
          <Text style={styles.cardText}>
            Ordonnances et documents médicaux apparaîtront ici.
          </Text>
          <Text style={styles.openMessages}>Ouvrir mes documents ›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.85}
          onPress={() => router.push("/patient/profil")}
        >
          <Text style={styles.cardTitle}>👤 Mon profil</Text>
          <Text style={styles.cardText}>
            Consultez et modifiez vos informations personnelles.
          </Text>
          <Text style={styles.openMessages}>Ouvrir mon profil ›</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={fermerPopup}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              {step > 1 ? (
                <Pressable onPress={() => setStep(step - 1)}>
                  <Text style={styles.backText}>‹ Retour</Text>
                </Pressable>
              ) : (
                <View />
              )}

              <Pressable onPress={fermerPopup} accessibilityLabel="Fermer">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.stepText}>Étape {step} sur 5</Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {step === 1 && (
                <>
                  <Text style={styles.modalTitle}>Type de consultation</Text>
                  <Text style={styles.modalDescription}>
                    Choisissez le type de rendez-vous souhaité.
                  </Text>

                  {[
                    { value: "cabinet", label: "🏥 Au cabinet" },
                    {
                      value: "teleconsultation",
                      label: "📱 En téléconsultation",
                    },
                  ].map((option) => (
                    <Pressable
                      key={option.value}
                      style={[
                        styles.optionButton,
                        typeRdv === option.value && styles.optionSelected,
                      ]}
                      onPress={() => {
                        setTypeRdv(option.value);
                        setLieu(null);
                      }}
                    >
                      <Text style={styles.optionText}>{option.label}</Text>
                    </Pressable>
                  ))}

                  <TouchableOpacity
                    disabled={!typeRdv}
                    style={boutonDesactive(!typeRdv)}
                    onPress={() => setStep(2)}
                  >
                    <Text style={styles.confirmButtonText}>Continuer</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 2 && (
                <>
                  <Text style={styles.modalTitle}>Médecin et lieu</Text>
                  <Text style={styles.modalDescription}>
                    Choisissez le médecin et, pour une consultation au cabinet,
                    le lieu souhaité.
                  </Text>

                  <Text style={styles.fieldTitle}>Médecin</Text>

                  {MEDECINS.map((item) => (
                    <Pressable
                      key={item.id}
                      style={[
                        styles.optionButton,
                        medecin?.id === item.id && styles.optionSelected,
                      ]}
                      onPress={() => setMedecin(item)}
                    >
                      <Text style={styles.doctorOptionName}>{item.nom}</Text>
                      <Text style={styles.doctorOptionSpecialty}>
                        {item.specialite}
                      </Text>
                    </Pressable>
                  ))}

                  {typeRdv === "cabinet" && (
                    <>
                      <Text style={styles.fieldTitle}>
                        Lieu de consultation
                      </Text>

                      {LIEUX.map((nomLieu) => (
                        <Pressable
                          key={nomLieu}
                          style={[
                            styles.optionButton,
                            lieu === nomLieu && styles.optionSelected,
                          ]}
                          onPress={() => setLieu(nomLieu)}
                        >
                          <Text style={styles.optionText}>📍 {nomLieu}</Text>
                        </Pressable>
                      ))}
                    </>
                  )}

                  <TouchableOpacity
                    disabled={!medecin || (typeRdv === "cabinet" && !lieu)}
                    style={boutonDesactive(
                      !medecin || (typeRdv === "cabinet" && !lieu)
                    )}
                    onPress={() => setStep(3)}
                  >
                    <Text style={styles.confirmButtonText}>Continuer</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 3 && (
                <>
                  <Text style={styles.modalTitle}>Choisir une date</Text>
                  <Text style={styles.modalDescription}>
                    Sélectionnez une date pour votre rendez-vous.
                  </Text>

                  <Calendar
                    minDate={dateAujourdhui()}
                    firstDay={1}
                    markedDates={
                      dateRdv
                        ? {
                            [dateRdv]: {
                              selected: true,
                              selectedColor: "#147D8C",
                            },
                          }
                        : {}
                    }
                    onDayPress={(day) => {
                      setDateRdv(day.dateString);
                      setHeureRdv(null);
                      setPlageRdv(null);
                      setCreneauxDisponibles(genererCreneauxDisponibles());
                    }}
                    theme={{
                      todayTextColor: "#147D8C",
                      arrowColor: "#147D8C",
                      textDayFontSize: 14,
                      textMonthFontWeight: "700",
                    }}
                  />

                  <TouchableOpacity
                    disabled={!dateRdv}
                    style={boutonDesactive(!dateRdv)}
                    onPress={() => {
                      if (dateRdv) setStep(4);
                    }}
                  >
                    <Text style={styles.confirmButtonText}>Continuer</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 4 && (
                <>
                  <Text style={styles.modalTitle}>Choisir un horaire</Text>
                  <Text style={styles.modalDescription}>
                    {dateRdv
                      ? `Créneaux disponibles le ${dateLocale(dateRdv)}`
                      : "Choisissez un créneau."}
                  </Text>

                  <Text style={styles.fieldTitle}>Matin — 09:00 à 12:00</Text>

                  <View style={styles.slotsContainer}>
                    {afficherCreneaux("Matin").map((creneau) => (
                      <Pressable
                        key={creneau.heure}
                        style={[
                          styles.slotButton,
                          heureRdv === creneau.heure && styles.optionSelected,
                        ]}
                        onPress={() => {
                          setHeureRdv(creneau.heure);
                          setPlageRdv(`Matin — ${creneau.heure}`);
                        }}
                      >
                        <Text style={styles.optionText}>{creneau.heure}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.fieldTitle}>
                    Après-midi — 14:00 à 17:00
                  </Text>

                  <View style={styles.slotsContainer}>
                    {afficherCreneaux("Après-midi").map((creneau) => (
                      <Pressable
                        key={creneau.heure}
                        style={[
                          styles.slotButton,
                          heureRdv === creneau.heure && styles.optionSelected,
                        ]}
                        onPress={() => {
                          setHeureRdv(creneau.heure);
                          setPlageRdv(`Après-midi — ${creneau.heure}`);
                        }}
                      >
                        <Text style={styles.optionText}>{creneau.heure}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {creneauxDisponibles.length === 0 && (
                    <Text style={styles.cardText}>
                      Aucun créneau disponible pour cette date.
                    </Text>
                  )}

                  <TouchableOpacity
                    disabled={!heureRdv}
                    style={boutonDesactive(!heureRdv)}
                    onPress={() => {
                      if (heureRdv) setStep(5);
                    }}
                  >
                    <Text style={styles.confirmButtonText}>
                      Voir le récapitulatif
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 5 && (
                <>
                  <Text style={styles.modalTitle}>Récapitulatif</Text>

                  <View style={styles.summary}>
                    <Text style={styles.summaryText}>
                      Consultation :{" "}
                      {typeRdv === "cabinet"
                        ? "Au cabinet"
                        : "Téléconsultation"}
                    </Text>
                    <Text style={styles.summaryText}>
                      Médecin : {medecin?.nom}
                    </Text>
                    <Text style={styles.summaryText}>
                      Spécialité : {medecin?.specialite}
                    </Text>

                    {typeRdv === "cabinet" && (
                      <Text style={styles.summaryText}>Lieu : {lieu}</Text>
                    )}

                    <Text style={styles.summaryText}>
                      Date : {dateRdv ? dateLocale(dateRdv) : ""}
                    </Text>
                    <Text style={styles.summaryText}>Horaire : {plageRdv}</Text>
                  </View>

                  <TouchableOpacity
                    disabled={enregistrement}
                    style={[
                      styles.confirmButton,
                      enregistrement && styles.confirmButtonDisabled,
                    ]}
                    onPress={() => void confirmerRendezVous()}
                  >
                    <Text style={styles.confirmButtonText}>
                      {enregistrement
                        ? "Enregistrement…"
                        : "Confirmer le rendez-vous"}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  heartCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  cardLabel: {
    color: "#687786",
    fontSize: 14,
    fontWeight: "600",
  },
  bpmRow: {
    marginTop: 8,
    marginBottom: 8,
  },
  heartRate: {
    color: "#17324D",
    fontSize: 38,
    fontWeight: "700",
  },
  bpm: {
    color: "#687786",
    fontSize: 15,
    fontWeight: "500",
  },
  bpmStatusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 7,
  },
  bpmStatusText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  gaugeContainer: {
    width: "100%",
    marginTop: 4,
    alignItems: "center",
  },
  gaugeLabels: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    marginTop: -2,
  },
  gaugeLabel: {
    color: "#82909C",
    fontSize: 11,
    fontWeight: "600",
  },
  simulationNotice: {
    color: "#82909C",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 13,
  },
  sectionTitle: {
    color: "#17324D",
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 12,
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
  cardText: {
    color: "#687786",
    lineHeight: 21,
  },
  appointment: {
    gap: 4,
    paddingVertical: 8,
  },
  appointmentTitle: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 3,
  },
  moreAppointments: {
    color: "#147D8C",
    fontSize: 13,
    marginTop: 8,
  },
  secondaryButton: {
    padding: 12,
    alignItems: "center",
    marginTop: 6,
  },
  secondaryButtonText: {
    color: "#147D8C",
    fontWeight: "600",
  },
  button: {
    backgroundColor: "#188B8B",
    padding: 12,
    borderRadius: 9,
    marginTop: 8,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  messagePreview: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#E6EDF2",
  },
  messagePreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  messageDoctor: {
    flex: 1,
  },
  messageDoctorName: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "700",
  },
  messageSpecialty: {
    color: "#188B8B",
    fontSize: 12,
    marginTop: 2,
  },
  messagePreviewText: {
    color: "#687786",
    fontSize: 13,
    marginTop: 6,
  },
  messageTime: {
    color: "#8A9AA8",
    fontSize: 11,
    marginTop: 4,
    textAlign: "right",
  },
  messageUnreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#168BFF",
    marginLeft: 10,
  },
  unreadLabel: {
    color: "#147D8C",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 5,
  },
  openMessages: {
    color: "#147D8C",
    fontWeight: "600",
    marginTop: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(23, 50, 77, 0.48)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "90%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  backText: {
    color: "#147D8C",
    fontSize: 16,
    fontWeight: "600",
  },
  closeText: {
    color: "#68798A",
    fontSize: 20,
  },
  stepText: {
    color: "#68798A",
    fontSize: 13,
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#18324A",
    marginBottom: 8,
  },
  modalDescription: {
    fontSize: 15,
    color: "#68798A",
    marginBottom: 20,
    lineHeight: 21,
  },
  fieldTitle: {
    color: "#18324A",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: 4,
  },
  optionButton: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#DCE5EA",
    borderRadius: 12,
    marginBottom: 12,
  },
  optionSelected: {
    borderColor: "#147D8C",
    backgroundColor: "#EAF6F7",
  },
  optionText: {
    fontSize: 16,
    color: "#18324A",
  },
  doctorOptionName: {
    color: "#18324A",
    fontSize: 16,
    fontWeight: "700",
  },
  doctorOptionSpecialty: {
    color: "#147D8C",
    fontSize: 13,
    marginTop: 5,
  },
  slotsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  slotButton: {
    width: "47%",
    padding: 14,
    borderWidth: 1,
    borderColor: "#DCE5EA",
    borderRadius: 12,
    alignItems: "center",
  },
  confirmButton: {
    backgroundColor: "#147D8C",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
    marginBottom: 8,
  },
  confirmButtonDisabled: {
    opacity: 0.45,
  },
  confirmButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  summary: {
    backgroundColor: "#F4F8FA",
    padding: 16,
    borderRadius: 12,
    marginVertical: 16,
    gap: 10,
  },
  summaryText: {
    color: "#18324A",
    fontSize: 15,
  },
});