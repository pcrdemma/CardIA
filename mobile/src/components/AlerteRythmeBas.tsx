import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { createClient } from "@supabase/supabase-js";
import DossierCardiologique from "./DossierCardiologique";

export type PointBpm = {
  bpm: number;
  created_at: string;
};

type Props = {
  visible: boolean;
  nomPatient: string;
  evolution: PointBpm[];
  emailMedecin: string;
  patientUserId?: string;
  doctorId?: string;
  onFermer: () => void;
};

export default function AlerteRythmeBas({
  visible,
  nomPatient,
  evolution,
  emailMedecin,
  patientUserId,
  doctorId,
  onFermer,
}: Props) {
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [verification, setVerification] = useState(false);
  const [dossierOuvert, setDossierOuvert] = useState(false);

  const dernierPoint = evolution[evolution.length - 1];

  const verifierAcces = async () => {
    if (!motDePasse.trim()) {
      setErreur("Entre ton mot de passe.");
      return;
    }

    if (!emailMedecin.trim()) {
      setErreur("Adresse courriel du médecin introuvable.");
      return;
    }

    setVerification(true);
    setErreur("");

    try {
      const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
      const cle =
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
        process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

      if (!url || !cle) {
        setErreur(
          "Configuration Supabase manquante. Vérifie EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY dans mobile/.env."
        );
        return;
      }

      const clientTemporaire = createClient(url, cle, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });

      const { error: erreurConnexion } =
        await clientTemporaire.auth.signInWithPassword({
          email: emailMedecin.trim().toLowerCase(),
          password: motDePasse,
        });

      if (erreurConnexion) {
        setErreur("Mot de passe incorrect.");
        return;
      }

      setMotDePasse("");
      setDossierOuvert(true);
    } catch (error) {
      console.error("Erreur pendant la vérification du mot de passe :", error);
      setErreur("Impossible de vérifier le mot de passe. Réessaie.");
    } finally {
      setVerification(false);
    }
  };

  const fermer = () => {
    setMotDePasse("");
    setErreur("");
    setDossierOuvert(false);
    onFermer();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={fermer}
      statusBarTranslucent
    >
      <View style={styles.fond}>
        <View style={styles.boite}>
          <View style={styles.entete}>
            <View style={styles.enteteTexte}>
              <Text style={styles.surtitre}>SURVEILLANCE CARDIAQUE</Text>
              <Text style={styles.titre}>
                {dossierOuvert ? "Dossier patient" : "Alerte de rythme bas"}
              </Text>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Fermer l’alerte"
              style={styles.boutonCroix}
              onPress={fermer}
              activeOpacity={0.7}
            >
              <Text style={styles.texteCroix}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.contenu}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!dossierOuvert ? (
              <>
                <View style={styles.carteAlerte}>
                  <View style={styles.ligneAlerte}>
                    <View style={styles.indicateur}>
                      <Text style={styles.indicateurTexte}>!</Text>
                    </View>

                    <View style={styles.infoAlerte}>
                      <Text style={styles.libellePatient}>PATIENT</Text>
                      <Text style={styles.patient}>
                        {nomPatient || "Patient"}
                      </Text>
                    </View>

                    {dernierPoint ? (
                      <View style={styles.bpmBadge}>
                        <Text style={styles.bpmNombre}>
                          {dernierPoint.bpm}
                        </Text>
                        <Text style={styles.bpmUnite}>BPM</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.messageAlerte}>
                    Rythme cardiaque inférieur ou égal au seuil d’alerte.
                  </Text>
                </View>

                <View style={styles.section}>
                  <Text style={styles.titreSection}>
                    Évolution du rythme
                  </Text>

                  {evolution.length === 0 ? (
                    <Text style={styles.texteSecondaire}>
                      Aucune donnée disponible.
                    </Text>
                  ) : (
                    <View style={styles.listeBpm}>
                      {[...evolution].reverse().map((point, index) => (
                        <View
                          key={`${point.created_at}-${index}`}
                          style={styles.ligneBpm}
                        >
                          <View style={styles.pointBpm} />
                          <Text style={styles.dateBpm}>
                            {new Date(point.created_at).toLocaleString(
                              "fr-FR",
                              {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </Text>
                          <Text style={styles.valeurBpm}>
                            {point.bpm} BPM
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                <View style={styles.sectionAcces}>
                  <Text style={styles.titreSection}>Accès sécurisé</Text>
                  <Text style={styles.texteSecondaire}>
                    Confirme ton mot de passe pour consulter le dossier et les
                    documents du patient.
                  </Text>

                  <TextInput
                    style={styles.champ}
                    value={motDePasse}
                    onChangeText={(texte) => {
                      setMotDePasse(texte);
                      if (erreur) setErreur("");
                    }}
                    secureTextEntry
                    placeholder="Mot de passe"
                    placeholderTextColor="#98A2B3"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!verification}
                    returnKeyType="done"
                    onSubmitEditing={() => void verifierAcces()}
                  />

                  {erreur ? (
                    <Text accessibilityRole="alert" style={styles.erreur}>
                      {erreur}
                    </Text>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.boutonPrincipal,
                      verification && styles.boutonDesactive,
                    ]}
                    onPress={() => void verifierAcces()}
                    disabled={verification}
                    activeOpacity={0.85}
                  >
                    {verification ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.texteBoutonPrincipal}>
                        Vérifier et ouvrir le dossier
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <View style={styles.bandeauDossier}>
                  <Text style={styles.bandeauTitre}>
                    Accès confirmé · {nomPatient || "Patient"}
                  </Text>
                  <Text style={styles.bandeauTexte}>
                    Les informations du dossier sont affichées ci-dessous.
                  </Text>
                </View>

                {patientUserId && doctorId ? (
                  <DossierCardiologique
                    patientUserId={patientUserId}
                    doctorId={doctorId}
                  />
                ) : (
                  <View style={styles.blocErreur}>
                    <Text style={styles.erreur}>
                      Accès vérifié, mais l’identifiant du patient ou du
                      médecin manque. Vérifie les propriétés transmises à la
                      popup.
                    </Text>
                  </View>
                )}
              </>
            )}
          </ScrollView>

          <View style={styles.pied}>
            <TouchableOpacity
              style={styles.boutonFermer}
              onPress={fermer}
              activeOpacity={0.8}
            >
              <Text style={styles.texteBoutonFermer}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.62)",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 28,
  },
  boite: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    maxHeight: "92%",
    overflow: "hidden",
    elevation: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  entete: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#EAECF0",
    paddingHorizontal: 20,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  enteteTexte: {
    flex: 1,
  },
  surtitre: {
    color: "#667085",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  titre: {
    color: "#101828",
    fontSize: 19,
    fontWeight: "800",
  },
  boutonCroix: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F2F4F7",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  texteCroix: {
    color: "#475467",
    fontSize: 25,
    lineHeight: 28,
    fontWeight: "400",
  },
  scroll: {
    flexShrink: 1,
  },
  contenu: {
    padding: 18,
    paddingBottom: 20,
    gap: 18,
  },
  carteAlerte: {
    backgroundColor: "#FFF7F6",
    borderWidth: 1,
    borderColor: "#FEE4E2",
    borderRadius: 16,
    padding: 15,
  },
  ligneAlerte: {
    flexDirection: "row",
    alignItems: "center",
  },
  indicateur: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FEE4E2",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  indicateurTexte: {
    color: "#B42318",
    fontSize: 21,
    fontWeight: "800",
  },
  infoAlerte: {
    flex: 1,
  },
  libellePatient: {
    color: "#B42318",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
    marginBottom: 3,
  },
  patient: {
    color: "#101828",
    fontSize: 17,
    fontWeight: "700",
  },
  bpmBadge: {
    minWidth: 64,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FEE4E2",
  },
  bpmNombre: {
    color: "#B42318",
    fontSize: 21,
    lineHeight: 23,
    fontWeight: "800",
  },
  bpmUnite: {
    color: "#B42318",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  messageAlerte: {
    color: "#7A271A",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
  },
  section: {
    backgroundColor: "#FFFFFF",
  },
  titreSection: {
    color: "#101828",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 10,
  },
  texteSecondaire: {
    color: "#667085",
    fontSize: 13,
    lineHeight: 19,
  },
  listeBpm: {
    borderWidth: 1,
    borderColor: "#EAECF0",
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  ligneBpm: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F4F7",
  },
  pointBpm: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#D92D20",
    marginRight: 10,
  },
  dateBpm: {
    flex: 1,
    color: "#667085",
    fontSize: 12,
  },
  valeurBpm: {
    color: "#344054",
    fontSize: 13,
    fontWeight: "700",
  },
  sectionAcces: {
    padding: 15,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#EAECF0",
  },
  champ: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#D0D5DD",
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 13,
    marginTop: 14,
    color: "#101828",
    fontSize: 15,
  },
  erreur: {
    color: "#B42318",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 19,
    marginTop: 9,
  },
  boutonPrincipal: {
    minHeight: 48,
    backgroundColor: "#157A76",
    paddingHorizontal: 16,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  boutonDesactive: {
    opacity: 0.65,
  },
  texteBoutonPrincipal: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  bandeauDossier: {
    backgroundColor: "#ECFDF3",
    borderWidth: 1,
    borderColor: "#ABEFC6",
    borderRadius: 13,
    padding: 13,
    marginBottom: 2,
  },
  bandeauTitre: {
    color: "#067647",
    fontSize: 14,
    fontWeight: "700",
  },
  bandeauTexte: {
    color: "#475467",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  blocErreur: {
    backgroundColor: "#FEF3F2",
    borderRadius: 12,
    padding: 12,
  },
  pied: {
    borderTopWidth: 1,
    borderTopColor: "#EAECF0",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  boutonFermer: {
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: "#F2F4F7",
    alignItems: "center",
    justifyContent: "center",
  },
  texteBoutonFermer: {
    color: "#344054",
    fontSize: 14,
    fontWeight: "700",
  },
});