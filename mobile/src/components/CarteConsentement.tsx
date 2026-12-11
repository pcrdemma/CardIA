import { useEffect, useState } from "react";
import { Alert, StyleSheet, Switch, Text, View } from "react-native";
import {
  enregistrerConsentementAlertes,
  lireConsentementAlertes,
} from "../lib/consentement";

export default function CarteConsentement() {
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [accorde, setAccorde] = useState(false);

  useEffect(() => {
    const charger = async () => {
      try {
        const etat = await lireConsentementAlertes();
        setAccorde(etat === "accorde");
      } catch (error) {
        console.error("Erreur de lecture du consentement :", error);
      } finally {
        setChargement(false);
      }
    };

    void charger();
  }, []);

  const changer = async (nouvelleValeur: boolean) => {
    const ancienneValeur = accorde;
    setAccorde(nouvelleValeur);
    setEnregistrement(true);

    try {
      await enregistrerConsentementAlertes(nouvelleValeur);
    } catch (error) {
      console.error("Erreur d’enregistrement du consentement :", error);
      setAccorde(ancienneValeur);
      Alert.alert("Erreur", "Impossible d’enregistrer votre choix.");
    } finally {
      setEnregistrement(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Partage de mes alertes</Text>

      <View style={styles.row}>
        <Text style={styles.text}>
          {accorde
            ? "Un cardiologue de CardIA est prévenu si mon rythme cardiaque est anormal (nom, BPM, heure)."
            : "Aucune alerte n’est envoyée à un cardiologue."}
        </Text>

        <Switch
          value={accorde}
          onValueChange={(valeur) => void changer(valeur)}
          disabled={chargement || enregistrement}
          trackColor={{ false: "#C9D5DD", true: "#188B8B" }}
          thumbColor="#FFFFFF"
        />
      </View>

      <Text style={styles.hint}>
        Vous pouvez modifier ce choix à tout moment. Votre dossier médical
        n’est jamais partagé sans votre accord.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  text: { flex: 1, color: "#506273", fontSize: 14, lineHeight: 21 },
  hint: {
    color: "#82909C",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
});