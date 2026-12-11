import { useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DossierCardiologique from "./DossierCardiologique";
import { supabase } from "../lib/supabase";

export type PointBpm = { bpm: number; created_at: string };

type Props = {
  visible: boolean;
  nomPatient: string;
  evolution: PointBpm[];
  emailMedecin: string;
  patientUserId?: string;
  onFermer: () => void;
  onAccesAutorise?: () => void;
};

export default function AlerteRythmeBas({
  visible,
  nomPatient,
  evolution,
  emailMedecin,
  patientUserId,
  onFermer,
}: Props) {
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [verification, setVerification] = useState(false);
  const [dossierOuvert, setDossierOuvert] = useState(false);

  const verifierAcces = async () => {
    if (!motDePasse) {
      setErreur("Entre ton mot de passe.");
      return;
    }
    setVerification(true);
    setErreur("");

    const { error } = await supabase.auth.signInWithPassword({
      email: emailMedecin,
      password: motDePasse,
    });

    setVerification(false);

    if (error) {
      setErreur("Mot de passe incorrect.");
      return;
    }

    setMotDePasse("");
    setDossierOuvert(true);
  };

  const fermer = () => {
    setMotDePasse("");
    setErreur("");
    setDossierOuvert(false);
    onFermer();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={fermer}>
      <View style={styles.fond}>
        <View style={styles.boite}>
          <View style={styles.entete}>
            <Text style={styles.titre}>🚨 Alerte rythme cardiaque très bas</Text>
          </View>

          <ScrollView contentContainerStyle={styles.contenu}>
            <Text style={styles.patient}>Patient : {nomPatient}</Text>

            <Text style={styles.sousTitre}>Évolution du rythme cardiaque</Text>
            {evolution.length === 0 ? (
              <Text style={styles.texte}>Aucune donnée.</Text>
            ) : (
              evolution.map((p, i) => (
                <Text key={i} style={styles.texte}>
                  {new Date(p.created_at).toLocaleTimeString("fr-FR")} : {p.bpm} BPM
                </Text>
              ))
            )}

            {!dossierOuvert ? (
              <>
                <Text style={styles.sousTitre}>Accès au dossier</Text>
                <Text style={styles.texte}>
                  Entre ton mot de passe pour accéder au dossier cardiologique.
                </Text>
                <TextInput
                  style={styles.champ}
                  value={motDePasse}
                  onChangeText={setMotDePasse}
                  secureTextEntry
                  placeholder="Mot de passe"
                  autoCapitalize="none"
                  editable={!verification}
                />
                {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
                <TouchableOpacity
                  style={[styles.bouton, verification && { opacity: 0.6 }]}
                  onPress={() => void verifierAcces()}
                  disabled={verification}
                >
                  <Text style={styles.boutonTexte}>
                    {verification ? "Vérification…" : "Accéder au dossier"}
                  </Text>
                </TouchableOpacity>
              </>
            ) : patientUserId ? (
              <DossierCardiologique patientUserId={patientUserId} />
            ) : null}
          </ScrollView>

          <TouchableOpacity style={styles.boutonFermer} onPress={fermer}>
            <Text style={styles.boutonTexte}>Fermer</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 20 },
  boite: { backgroundColor: "#fff", borderRadius: 16, maxHeight: "85%", overflow: "hidden" },
  entete: { backgroundColor: "#D32F2F", padding: 16 },
  titre: { color: "#fff", fontSize: 18, fontWeight: "800", textAlign: "center" },
  contenu: { padding: 16, gap: 10 },
  patient: { fontSize: 16, fontWeight: "700", color: "#222" },
  sousTitre: { fontSize: 15, fontWeight: "700", color: "#D32F2F", marginTop: 8 },
  texte: { fontSize: 14, color: "#333" },
  champ: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, fontSize: 15 },
  erreur: { color: "#D32F2F", fontWeight: "600" },
  bouton: { backgroundColor: "#D32F2F", padding: 14, borderRadius: 10, alignItems: "center", marginTop: 8 },
  boutonFermer: { backgroundColor: "#555", padding: 14, alignItems: "center" },
  boutonTexte: { color: "#fff", fontWeight: "700", fontSize: 15 },
});