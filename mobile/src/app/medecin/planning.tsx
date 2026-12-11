import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";

type RendezVous = {
  id: string;
  patient_name: string;
  doctor_name: string;
  type: string;
  date: string;
  heure: string;
  motif: string;
  lieu: string | null;
  presence_confirmee: boolean;
};

function afficherDate(date: string) {
  const [annee, mois, jour] = date.split("-").map(Number);

  return new Date(annee, mois - 1, jour).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function PlanningScreen() {
  const [rendezVous, setRendezVous] = useState<RendezVous[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerRendezVous = useCallback(async () => {
    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user?.email) {
        setRendezVous([]);
        setErreur("Impossible de trouver le compte du médecin connecté.");
        return;
      }

      const emailMedecin = userData.user.email.toLowerCase();

      const { data, error: rendezVousError } = await supabase
        .from("rendez_vous")
        .select(
          "id, patient_name, doctor_name, type, date, heure, motif, lieu, presence_confirmee"
        )
        .eq("doctor_email", emailMedecin)
        .order("date", { ascending: true })
        .order("heure", { ascending: true });

      if (rendezVousError) {
        console.error(
          "Erreur de chargement des rendez-vous :",
          rendezVousError
        );
        setRendezVous([]);
        setErreur("Impossible de charger les rendez-vous.");
        return;
      }

      setErreur(null);
      setRendezVous((data ?? []) as RendezVous[]);
    } catch (error) {
      console.error("Erreur inattendue :", error);
      setRendezVous([]);
      setErreur("Une erreur est survenue lors du chargement.");
    } finally {
      setChargement(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setChargement(true);
      void chargerRendezVous();

      // Recharge le planning si un rendez-vous est ajouté ou modifié.
      const canal = supabase
        .channel("planning-rendez-vous-medecin")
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Planning</Text>
        <Text style={styles.subtitle}>
          Les rendez-vous de vos patients.
        </Text>

        {chargement ? (
          <ActivityIndicator color="#147D8C" />
        ) : erreur ? (
          <View style={styles.card}>
            <Text style={styles.errorText}>{erreur}</Text>
          </View>
        ) : rendezVous.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyText}>
              Aucun rendez-vous prévu pour ce médecin.
            </Text>
          </View>
        ) : (
          rendezVous.map((rdv, index) => (
            <View key={rdv.id} style={styles.card}>
              <Text style={styles.badge}>
                {index === 0 ? "Prochain rendez-vous" : "Rendez-vous à venir"}
              </Text>

              <Text style={styles.patient}>{rdv.patient_name}</Text>
              <Text style={styles.doctor}>{rdv.doctor_name}</Text>

              <Text style={styles.detail}>📅 {afficherDate(rdv.date)}</Text>
              <Text style={styles.detail}>🕐 {rdv.heure}</Text>
              <Text style={styles.detail}>🩺 {rdv.motif}</Text>
              <Text style={styles.detail}>
                {rdv.type === "cabinet" ? "📍" : "📱"}{" "}
                {rdv.lieu ??
                  (rdv.type === "cabinet"
                    ? "Consultation au cabinet"
                    : "Téléconsultation")}
              </Text>

              <Text style={styles.presence}>
                {rdv.presence_confirmee
                  ? "✓ Présence confirmée par le patient"
                  : "Présence non confirmée"}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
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
  },
  title: {
    fontSize: 27,
    fontWeight: "700",
    color: "#17324D",
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: "#687786",
    marginTop: 7,
    marginBottom: 20,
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
    color: "#147D8C",
    backgroundColor: "#EAF6F7",
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 12,
    overflow: "hidden",
  },
  patient: {
    color: "#17324D",
    fontSize: 18,
    fontWeight: "700",
  },
  doctor: {
    color: "#687786",
    fontSize: 14,
    marginTop: 4,
    marginBottom: 12,
  },
  detail: {
    color: "#506273",
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 7,
  },
  presence: {
    color: "#A96F16",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 5,
  },
  emptyText: {
    color: "#687786",
    fontSize: 14,
  },
  errorText: {
    color: "#B42318",
    fontSize: 14,
  },
});