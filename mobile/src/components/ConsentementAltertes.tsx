import { useState } from "react";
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
import { enregistrerConsentementAlertes } from "../lib/consentement";

type Props = {
  onTermine: () => void;
};

export default function ConsentementAlertes({ onTermine }: Props) {
  const [enregistrement, setEnregistrement] = useState(false);

  const repondre = async (accorde: boolean) => {
    setEnregistrement(true);

    try {
      await enregistrerConsentementAlertes(accorde);
      onTermine();
    } catch (error) {
      console.error("Erreur d’enregistrement du consentement :", error);
      Alert.alert(
        "Erreur",
        "Impossible d’enregistrer votre choix. Vérifiez votre connexion et réessayez."
      );
    } finally {
      setEnregistrement(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>VOTRE VIE PRIVÉE</Text>
        <Text style={styles.title}>Partage de vos alertes cardiaques</Text>
        <Text style={styles.intro}>
          CardIA peut prévenir un cardiologue si votre rythme cardiaque
          devient anormal. Pour cela, nous avons besoin de votre accord.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ce qui serait envoyé</Text>
          <Text style={styles.item}>• Votre identité (nom et adresse e-mail)</Text>
          <Text style={styles.item}>• Votre rythme cardiaque (BPM)</Text>
          <Text style={styles.item}>• La date et l’heure de l’alerte</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>À qui, et pourquoi</Text>
          <Text style={styles.paragraph}>
            Ces informations sont envoyées à un cardiologue de CardIA, et
            uniquement pour vous prévenir ou le prévenir en cas d’anomalie.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ce qui n’est pas partagé</Text>
          <Text style={styles.paragraph}>
            Votre dossier médical n’est jamais partagé automatiquement. Un
            médecin devra vous en demander l’accès, et vous pourrez accepter
            ou refuser chaque demande.
          </Text>
        </View>

        <Text style={styles.note}>
          Vous pouvez changer d’avis à tout moment dans l’onglet Profil. Si
          vous refusez, vous gardez l’accès à l’application (rendez-vous,
          messagerie…) mais aucune alerte n’est envoyée.
        </Text>

        <TouchableOpacity
          style={[styles.primaryButton, enregistrement && styles.disabled]}
          onPress={() => void repondre(true)}
          disabled={enregistrement}
        >
          {enregistrement ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryText}>
              J’accepte le partage de mes alertes
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryButton, enregistrement && styles.disabled]}
          onPress={() => void repondre(false)}
          disabled={enregistrement}
        >
          <Text style={styles.secondaryText}>Je refuse</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F4F8FB" },
  content: { paddingHorizontal: 22, paddingTop: 24, paddingBottom: 40 },
  label: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  title: { color: "#17324D", fontSize: 26, fontWeight: "700" },
  intro: {
    color: "#506273",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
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
  cardTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 10,
  },
  item: { color: "#506273", fontSize: 14, lineHeight: 22 },
  paragraph: { color: "#506273", fontSize: 14, lineHeight: 21 },
  note: {
    color: "#687786",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 22,
  },
  primaryButton: {
    minHeight: 52,
    backgroundColor: "#188B8B",
    borderRadius: 13,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  secondaryButton: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: "#188B8B",
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: "#188B8B", fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.6 },
});