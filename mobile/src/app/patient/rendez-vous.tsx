import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { Calendar } from "react-native-calendars";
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
import { supabase } from "../../lib/supabase";

type Periode = "Matin" | "Après-midi";

type Creneau = {
  heure: string;
  periode: Periode;
};

type RendezVous = {
  id: string;
  doctor_email: string;
  patient_email: string;
  patient_name: string;
  doctor_name: string;
  type: string;
  date: string;
  heure: string;
  motif: string;
  lieu: string | null;
  presence_confirmee: boolean;
  reminderNotificationId?: string;
};

type Medecin = {
  nom: string;
  email: string;
};

const MEDECINS: Medecin[] = [
  { nom: "Dr Grey — Dermatologue", email: "drgrey@cardia.com" },
  { nom: "Dr Maboul — Cardiologue", email: "drmaboul@cardia.com" },
  { nom: "Dr House — Généraliste", email: "drhouse@cardia.com" },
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

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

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

function trierRendezVous(liste: RendezVous[]): RendezVous[] {
  return [...liste].sort((a, b) =>
    `${a.date}T${a.heure}`.localeCompare(`${b.date}T${b.heure}`)
  );
}

function afficherDate(date: string): string {
  const [annee, mois, jour] = date.split("-").map(Number);

  if (!annee || !mois || !jour) return date;

  return new Date(annee, mois - 1, jour).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function dateAujourdhui(): string {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

function dateHeureRendezVous(rdv: RendezVous): Date {
  const [annee, mois, jour] = rdv.date.split("-").map(Number);
  const [heure, minute] = rdv.heure.split(":").map(Number);

  return new Date(annee, mois - 1, jour, heure, minute);
}

async function demanderPermissionNotifications(): Promise<boolean> {
  const permission = await Notifications.getPermissionsAsync();

  if (permission.granted) return true;

  const nouvellePermission = await Notifications.requestPermissionsAsync();
  return nouvellePermission.granted;
}

async function programmerRappel(
  rdv: RendezVous
): Promise<string | undefined> {
  const dateRappel = new Date(
    dateHeureRendezVous(rdv).getTime() - 24 * 60 * 60 * 1000
  );

  if (dateRappel.getTime() <= Date.now()) return undefined;

  const autorise = await demanderPermissionNotifications();
  if (!autorise) return undefined;

  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Rappel de rendez-vous",
      body: `Votre rendez-vous avec ${rdv.doctor_name} est prévu demain à ${rdv.heure}.`,
      data: { rendezVousId: rdv.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: dateRappel,
    },
  });
}

export default function RendezVousPatient() {
  const router = useRouter();

  const [rendezVous, setRendezVous] = useState<RendezVous[]>([]);
  const [emailPatient, setEmailPatient] = useState<string | null>(null);
  const [nomPatient, setNomPatient] = useState("Patient");
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [step, setStep] = useState(1);

  const [typeRdv, setTypeRdv] = useState<string | null>(null);
  const [medecin, setMedecin] = useState<Medecin | null>(null);
  const [lieu, setLieu] = useState<string | null>(null);
  const [dateRdv, setDateRdv] = useState<string | null>(null);
  const [heureRdv, setHeureRdv] = useState<string | null>(null);
  const [plageRdv, setPlageRdv] = useState<string | null>(null);
  const [creneauxDisponibles, setCreneauxDisponibles] = useState<Creneau[]>([]);
  const [rdvEnModification, setRdvEnModification] = useState<RendezVous | null>(null);

  const chargerRendezVous = useCallback(async () => {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user?.email) {
        setEmailPatient(null);
        setRendezVous([]);
        Alert.alert(
          "Connexion nécessaire",
          "Connectez-vous à votre compte patient pour voir vos rendez-vous."
        );
        return;
      }

      const email = authData.user.email.trim().toLowerCase();
      setEmailPatient(email);

      const { data: profil } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", authData.user.id)
        .maybeSingle();

      setNomPatient(profil?.full_name?.trim() || "Elton John");

      const { data, error } = await supabase
        .from("rendez_vous")
        .select(
          "id, doctor_email, patient_email, patient_name, doctor_name, type, date, heure, motif, lieu, presence_confirmee"
        )
        .eq("patient_email", email)
        .order("date", { ascending: true })
        .order("heure", { ascending: true });

      if (error) throw error;

      const liste = (data ?? []) as RendezVous[];

      // Programme un rappel pour les rendez-vous futurs sans confirmation.
      for (let i = 0; i < liste.length; i++) {
        const rdv = liste[i];

        if (
          !rdv.presence_confirmee &&
          dateHeureRendezVous(rdv).getTime() > Date.now()
        ) {
          try {
            liste[i] = {
              ...rdv,
              reminderNotificationId: await programmerRappel(rdv),
            };
          } catch (error) {
            console.warn("Impossible de programmer le rappel :", error);
          }
        }
      }

      setRendezVous(trierRendezVous(liste));
    } catch (error) {
      console.error("Erreur de chargement des rendez-vous :", error);
      Alert.alert(
        "Erreur",
        "Impossible de charger les rendez-vous depuis Supabase. Vérifiez la table et ses règles d’accès."
      );
      setRendezVous([]);
    } finally {
      setChargement(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setChargement(true);
      void chargerRendezVous();

      const canal = supabase
        .channel("rendez-vous-patient")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "rendez_vous",
          },
          () => {
            void chargerRendezVous();
          }
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(canal);
      };
    }, [chargerRendezVous])
  );

  const enregistrerListe = (liste: RendezVous[]) => {
    setRendezVous(trierRendezVous(liste));
  };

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
    reinitialiserSelection();
    setRdvEnModification(null);  
    setStep(1);
    setModalVisible(true);
  };
 
  
  const fermerPopup = () => {
    setModalVisible(false);
    setStep(1);
    setRdvEnModification(null);
    reinitialiserSelection();
  };

  // Ouvre le popup directement au choix de la date, pour déplacer un rdv.
  const ouvrirModification = (rdv: RendezVous) => {
    reinitialiserSelection();
    setRdvEnModification(rdv);
    setTypeRdv(rdv.type);
    setMedecin(
      MEDECINS.find((m) => m.email === rdv.doctor_email) ?? {
        nom: rdv.doctor_name,
        email: rdv.doctor_email,
      }
    );
    setLieu(rdv.lieu);
    setStep(3);
    setModalVisible(true);
  };

  const modifierRendezVous = async () => {
    if (!rdvEnModification || !emailPatient || !dateRdv || !heureRdv) {
      Alert.alert("Information manquante", "Choisissez une date et un horaire.");
      return;
    }

    setEnregistrement(true);

    try {
      // La nouvelle date doit être de nouveau confirmée par le patient.
      const { data, error } = await supabase
        .from("rendez_vous")
        .update({
          date: dateRdv,
          heure: heureRdv,
          presence_confirmee: false,
        })
        .eq("id", rdvEnModification.id)
        .eq("patient_email", emailPatient)
        .select(
          "id, doctor_email, patient_email, patient_name, doctor_name, type, date, heure, motif, lieu, presence_confirmee"
        )
        .single();

      if (error) throw error;

      const rdvModifie = data as RendezVous;

      try {
        if (rdvEnModification.reminderNotificationId) {
          await Notifications.cancelScheduledNotificationAsync(
            rdvEnModification.reminderNotificationId
          );
        }
        rdvModifie.reminderNotificationId = await programmerRappel(rdvModifie);
      } catch (error) {
        console.warn("Impossible de reprogrammer le rappel :", error);
      }

      enregistrerListe(
        rendezVous.map((item) => (item.id === rdvModifie.id ? rdvModifie : item))
      );
      fermerPopup();

      Alert.alert(
        "Rendez-vous modifié",
        "Votre nouvel horaire est enregistré. Pensez à confirmer votre présence."
      );

      void chargerRendezVous();
    } catch (error) {
      console.error("Erreur de modification du rendez-vous :", error);
      Alert.alert("Erreur", "Impossible de modifier le rendez-vous.");
    } finally {
      setEnregistrement(false);
    }
  };

  const confirmerRendezVous = async () => {
    if (!emailPatient || !medecin || !typeRdv || !dateRdv || !heureRdv) {
      Alert.alert(
        "Information manquante",
        "Vérifiez les détails du rendez-vous."
      );
      return;
    }

    setEnregistrement(true);

    const nouveauRendezVous = {
      doctor_email: medecin.email,
      patient_email: emailPatient,
      patient_name: nomPatient,
      doctor_name: medecin.nom,
      type: typeRdv,
      date: dateRdv,
      heure: heureRdv,
      motif: "Consultation",
      lieu: typeRdv === "cabinet" ? lieu : "Téléconsultation",
      presence_confirmee: false,
    };

    try {
      const { data, error } = await supabase
        .from("rendez_vous")
        .insert(nouveauRendezVous)
        .select(
          "id, doctor_email, patient_email, patient_name, doctor_name, type, date, heure, motif, lieu, presence_confirmee"
        )
        .single();

      if (error) throw error;

      const rdvEnregistre = data as RendezVous;

      try {
        rdvEnregistre.reminderNotificationId =
          await programmerRappel(rdvEnregistre);
      } catch (error) {
        console.warn("Impossible de programmer le rappel :", error);
      }

      enregistrerListe([...rendezVous, rdvEnregistre]);
      fermerPopup();

      Alert.alert(
        "Rendez-vous confirmé",
        "Votre rendez-vous a été enregistré. Il apparaîtra dans le planning du médecin."
      );

      void chargerRendezVous();
    } catch (error) {
      console.error("Erreur d’enregistrement du rendez-vous :", error);
      Alert.alert(
        "Erreur",
        "Impossible d’enregistrer le rendez-vous. Vérifiez les règles d’accès Supabase."
      );
    } finally {
      setEnregistrement(false);
    }
  };

  const confirmerPresence = (rdv: RendezVous) => {
    Alert.alert(
      "Confirmer votre présence",
      "Confirmez-vous votre présence à ce rendez-vous ?",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Confirmer",
          onPress: async () => {
            try {
              const { error } = await supabase
                .from("rendez_vous")
                .update({ presence_confirmee: true })
                .eq("id", rdv.id)
                .eq("patient_email", emailPatient);

              if (error) throw error;

              if (rdv.reminderNotificationId) {
                await Notifications.cancelScheduledNotificationAsync(
                  rdv.reminderNotificationId
                );
              }

              enregistrerListe(
                rendezVous.map((item) =>
                  item.id === rdv.id
                    ? { ...item, presence_confirmee: true }
                    : item
                )
              );
            } catch (error) {
              console.error("Erreur de confirmation :", error);
              Alert.alert(
                "Erreur",
                "Impossible de confirmer votre présence."
              );
            }
          },
        },
      ]
    );
  };

  const supprimerRendezVous = (rdv: RendezVous) => {
    Alert.alert(
      "Supprimer le rendez-vous",
      "Voulez-vous vraiment supprimer ce rendez-vous ?",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            try {
              const { error } = await supabase
                .from("rendez_vous")
                .delete()
                .eq("id", rdv.id)
                .eq("patient_email", emailPatient);

              if (error) throw error;

              if (rdv.reminderNotificationId) {
                await Notifications.cancelScheduledNotificationAsync(
                  rdv.reminderNotificationId
                );
              }

              enregistrerListe(
                rendezVous.filter((item) => item.id !== rdv.id)
              );
            } catch (error) {
              console.error("Erreur de suppression :", error);
              Alert.alert(
                "Erreur",
                "Impossible de supprimer le rendez-vous."
              );
            }
          },
        },
      ]
    );
  };

  const rendezVousAVenir = rendezVous.filter(
    (rdv) => dateHeureRendezVous(rdv).getTime() >= Date.now()
  );

  const afficherCreneaux = (periode: Periode) =>
    creneauxDisponibles.filter((creneau) => creneau.periode === periode);

  const boutonEtapeDesactive = (desactive: boolean) => [
    styles.stepButton,
    desactive && styles.stepButtonDisabled,
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ Retour</Text>
        </Pressable>

        <Text style={styles.title}>Mes rendez-vous</Text>
        <Text style={styles.subtitle}>
          Retrouvez vos rendez-vous médicaux et gérez votre présence.
        </Text>

        <Pressable style={styles.bookButton} onPress={ouvrirPopup}>
          <Text style={styles.bookButtonText}>Prendre rendez-vous</Text>
        </Pressable>

        {chargement ? (
          <View style={styles.card}>
            <Text style={styles.emptyText}>Chargement des rendez-vous…</Text>
          </View>
        ) : rendezVousAVenir.length > 0 ? (
          rendezVousAVenir.map((rdv, index) => (
            <View key={rdv.id} style={styles.card}>
              <Text style={styles.badge}>
                {index === 0 ? "Prochain rendez-vous" : "À venir"}
              </Text>

              <Text style={styles.doctor}>{rdv.doctor_name}</Text>

              <View style={styles.separator} />

              <Text style={styles.detail}>📅 {afficherDate(rdv.date)}</Text>
              <Text style={styles.detail}>🕐 {rdv.heure}</Text>

              <Text style={styles.detail}>
                {rdv.type === "cabinet"
                  ? "📍 Consultation au cabinet"
                  : "📱 Téléconsultation"}
              </Text>

              {rdv.lieu && rdv.type === "cabinet" ? (
                <Text style={styles.detail}>Lieu : {rdv.lieu}</Text>
              ) : null}

              <Text style={styles.detail}>Motif : {rdv.motif}</Text>

              <Text
                style={[
                  styles.presenceStatus,
                  rdv.presence_confirmee && styles.presenceConfirmed,
                ]}
              >
                {rdv.presence_confirmee
                  ? "✓ Présence confirmée"
                  : "Présence non confirmée"}
              </Text>

              {!rdv.presence_confirmee && (
                <Pressable
                  style={styles.confirmPresenceButton}
                  onPress={() => confirmerPresence(rdv)}
                >
                  <Text style={styles.confirmPresenceButtonText}>
                    Confirmer ma présence
                  </Text>
                </Pressable>
              )}

              <Pressable
                style={styles.editButton}
                onPress={() => ouvrirModification(rdv)}
              >
                 <Text style={styles.editButtonText}>
                  Modifier la date et l’heure
                  </Text>
              </Pressable>

              <Pressable
                style={styles.deleteButton}
                onPress={() => supprimerRendezVous(rdv)}
              >
                <Text style={styles.deleteButtonText}>
                  Supprimer le rendez-vous
                </Text>
              </Pressable>
            </View>
          ))
        ) : (
          <View style={styles.card}>
            <Text style={styles.emptyTitle}>Aucun rendez-vous à venir</Text>
            <Text style={styles.emptyText}>
              Vos rendez-vous confirmés apparaîtront ici.
            </Text>
          </View>
        )}

        <Pressable
          style={styles.homeButton}
          onPress={() => router.push("/patient")}
        >
          <Text style={styles.homeButtonText}>
            Retour à l’accueil patient
          </Text>
        </Pressable>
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
              {step > (rdvEnModification ? 3 : 1) ? (              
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
                    style={boutonEtapeDesactive(!typeRdv)}
                    onPress={() => setStep(2)}
                  >
                    <Text style={styles.stepButtonText}>Continuer</Text>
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
                      key={item.email}
                      style={[
                        styles.optionButton,
                        medecin?.email === item.email && styles.optionSelected,
                      ]}
                      onPress={() => setMedecin(item)}
                    >
                      <Text style={styles.optionText}>{item.nom}</Text>
                    </Pressable>
                  ))}

                  {typeRdv === "cabinet" && (
                    <>
                      <Text style={styles.fieldTitle}>Lieu de consultation</Text>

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
                    style={boutonEtapeDesactive(
                      !medecin || (typeRdv === "cabinet" && !lieu)
                    )}
                    onPress={() => setStep(3)}
                  >
                    <Text style={styles.stepButtonText}>Continuer</Text>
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
                    style={boutonEtapeDesactive(!dateRdv)}
                    onPress={() => {
                      if (dateRdv) setStep(4);
                    }}
                  >
                    <Text style={styles.stepButtonText}>Continuer</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 4 && (
                <>
                  <Text style={styles.modalTitle}>Choisir un horaire</Text>

                  <Text style={styles.modalDescription}>
                    {dateRdv
                      ? `Créneaux disponibles le ${afficherDate(dateRdv)}`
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
                          setPlageRdv(
                            `Matin — ${creneau.heure}`
                          );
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
                          setPlageRdv(
                            `Après-midi — ${creneau.heure}`
                          );
                        }}
                      >
                        <Text style={styles.optionText}>{creneau.heure}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {creneauxDisponibles.length === 0 && (
                    <Text style={styles.emptyText}>
                      Aucun créneau disponible pour cette date.
                    </Text>
                  )}

                  <TouchableOpacity
                    disabled={!heureRdv}
                    style={boutonEtapeDesactive(!heureRdv)}
                    onPress={() => {
                      if (heureRdv) setStep(5);
                    }}
                  >
                    <Text style={styles.stepButtonText}>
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
                    {typeRdv === "cabinet" && (
                      <Text style={styles.summaryText}>Lieu : {lieu}</Text>
                    )}
                    <Text style={styles.summaryText}>
                      Date : {dateRdv ? afficherDate(dateRdv) : ""}
                    </Text>
                    <Text style={styles.summaryText}>
                      Horaire : {plageRdv}
                    </Text>
                  </View>

                  <TouchableOpacity
                    disabled={enregistrement}
                    style={[
                      styles.stepButton,
                      enregistrement && styles.stepButtonDisabled,
                    ]}
                    onPress={() => void (rdvEnModification ? modifierRendezVous()  : confirmerRendezVous()) }
                  >
                    <Text style={styles.stepButtonText}>
                      {enregistrement
                        ? "Enregistrement…"
                        : rdvEnModification
                          ? "Confirmer la modification"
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
  content: {
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 36,
  },
  backButton: {
    alignSelf: "flex-start",
    marginBottom: 18,
    paddingVertical: 4,
  },
  backText: {
    color: "#147D8C",
    fontSize: 15,
    fontWeight: "600",
  },
  title: {
    color: "#17324D",
    fontSize: 27,
    fontWeight: "700",
  },
  subtitle: {
    color: "#687786",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 7,
    marginBottom: 20,
  },
  bookButton: {
    minHeight: 52,
    backgroundColor: "#188B8B",
    borderRadius: 13,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  bookButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  badge: {
    alignSelf: "flex-start",
    overflow: "hidden",
    color: "#147D8C",
    backgroundColor: "#EAF6F7",
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 12,
  },
  doctor: {
    color: "#17324D",
    fontSize: 18,
    fontWeight: "700",
  },
  separator: {
    height: 1,
    backgroundColor: "#E8EEF2",
    marginVertical: 15,
  },
  detail: {
    color: "#506273",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 9,
  },
  presenceStatus: {
    color: "#A96F16",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 5,
    marginBottom: 12,
  },
  presenceConfirmed: {
    color: "#21835A",
  },
  confirmPresenceButton: {
    minHeight: 46,
    backgroundColor: "#188B8B",
    borderRadius: 11,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },
  confirmPresenceButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  editButton: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#147D8C",
    backgroundColor: "#FFFFFF",
    borderRadius: 11,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },
  editButtonText: {
    color: "#147D8C",
    fontSize: 14,
    fontWeight: "700",
  },
  deleteButton: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#E8B8B6",
    backgroundColor: "#FFF9F8",
    borderRadius: 11,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButtonText: {
    color: "#C94F4A",
    fontSize: 13,
    fontWeight: "600",
  },
  emptyTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
  },
  emptyText: {
    color: "#687786",
    fontSize: 14,
    lineHeight: 21,
  },
  homeButton: {
    padding: 14,
    alignItems: "center",
    marginTop: 3,
  },
  homeButtonText: {
    color: "#147D8C",
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(23, 50, 77, 0.48)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  modalContent: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "90%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  closeText: {
    color: "#687786",
    fontSize: 20,
    padding: 4,
  },
  stepText: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalTitle: {
    color: "#17324D",
    fontSize: 21,
    fontWeight: "700",
    marginBottom: 7,
  },
  modalDescription: {
    color: "#687786",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 17,
  },
  fieldTitle: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 5,
    marginBottom: 9,
  },
  optionButton: {
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E0E8ED",
    borderRadius: 12,
    marginBottom: 10,
  },
  optionSelected: {
    borderColor: "#188B8B",
    backgroundColor: "#EAF6F7",
  },
  optionText: {
    color: "#17324D",
    fontSize: 14,
  },
  slotsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 9,
    marginBottom: 14,
  },
  slotButton: {
    width: "48%",
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E0E8ED",
    borderRadius: 11,
    alignItems: "center",
  },
  stepButton: {
    minHeight: 48,
    backgroundColor: "#188B8B",
    paddingHorizontal: 16,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 8,
  },
  stepButtonDisabled: {
    opacity: 0.45,
  },
  stepButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  summary: {
    backgroundColor: "#F1F7F8",
    padding: 15,
    borderRadius: 12,
    marginVertical: 14,
    gap: 10,
  },
  summaryText: {
    color: "#40576A",
    fontSize: 14,
    lineHeight: 20,
  },
});