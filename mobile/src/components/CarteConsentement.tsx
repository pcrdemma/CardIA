import { useEffect, useState } from "react";
import {
  Alert,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  enregistrerConsentementAlertes,
  lireConsentementAlertes,
} from "../lib/consentement";

export default function CarteConsentement() {
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [accorde, setAccorde] = useState(false);
  const [detailsVisibles, setDetailsVisibles] = useState(false);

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
            ? "Un cardiologue est prévenu si mon rythme cardiaque est anormal."
            : "Aucune alerte cardiaque n’est envoyée à un cardiologue."}
        </Text>

        <Switch
          value={accorde}
          onValueChange={(valeur) => void changer(valeur)}
          disabled={chargement || enregistrement}
          trackColor={{ false: "#C9D5DD", true: "#188B8B" }}
          thumbColor="#FFFFFF"
        />
      </View>

      <TouchableOpacity
        style={styles.voirPlusBouton}
        onPress={() => setDetailsVisibles((visible) => !visible)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsVisibles }}
      >
        <Text style={styles.voirPlusTexte}>
          {detailsVisibles ? "Voir moins" : "Voir plus"}
        </Text>
        <Text style={styles.chevron}>
          {detailsVisibles ? "⌃" : "⌄"}
        </Text>
      </TouchableOpacity>

      {detailsVisibles ? (
        <View style={styles.details}>
          <Text style={styles.detailsTitre}>
            Ce que le médecin peut consulter
          </Text>

          <Text style={styles.detailsIntroduction}>
            Dans l’écran du dossier patient actuel, le médecin autorisé peut
            consulter :
          </Text>

          <Text style={styles.element}>
            • Vos informations personnelles : nom et numéro de téléphone
          </Text>
          <Text style={styles.element}>
            • Votre âge et votre sexe, s’ils sont renseignés
          </Text>
          <Text style={styles.element}>
            • Les informations médicales de votre fiche : pathologie, statut,
            fréquence cardiaque, tension et SpO₂
          </Text>
          <Text style={styles.element}>
            • Vos antécédents, traitements, allergies et notes, s’ils sont
            renseignés
          </Text>
          <Text style={styles.element}>
            • Les dates de dernière consultation et de prochain rendez-vous
          </Text>
          <Text style={styles.element}>
            • Les documents associés à votre fiche : titre, type, note et date
            d’ajout
          </Text>

          <View style={styles.separateur} />

          <Text style={styles.detailsTitre}>À propos des alertes</Text>
          <Text style={styles.detailsTexte}>
            Si vous activez le partage, une alerte peut transmettre votre nom,
            votre adresse courriel, votre rythme cardiaque (BPM), ainsi que la
            date et l’heure de l’alerte.
          </Text>

          <Text style={styles.note}>
            Ce bouton concerne le partage des alertes. Dans l’application, le
            médecin doit aussi confirmer son mot de passe pour ouvrir le
            dossier. Vous pouvez modifier votre choix de partage des alertes à
            tout moment.
          </Text>
        </View>
      ) : (
        <Text style={styles.hint}>
          Vous pouvez modifier votre choix à tout moment. Appuyez sur « Voir
          plus » pour connaître les informations affichées dans le dossier
          médecin.
        </Text>
      )}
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
  text: {
    flex: 1,
    color: "#506273",
    fontSize: 14,
    lineHeight: 21,
  },
  voirPlusBouton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingVertical: 4,
  },
  voirPlusTexte: {
    color: "#147D8C",
    fontSize: 14,
    fontWeight: "700",
  },
  chevron: {
    color: "#147D8C",
    fontSize: 18,
    fontWeight: "700",
    marginLeft: 6,
  },
  details: {
    marginTop: 12,
    padding: 14,
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
  },
  detailsTitre: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 7,
  },
  detailsIntroduction: {
    color: "#506273",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 8,
  },
  element: {
    color: "#506273",
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 5,
  },
  separateur: {
    height: 1,
    backgroundColor: "#E1E9EF",
    marginVertical: 12,
  },
  detailsTexte: {
    color: "#506273",
    fontSize: 13,
    lineHeight: 20,
  },
  note: {
    color: "#687786",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  hint: {
    color: "#82909C",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
});