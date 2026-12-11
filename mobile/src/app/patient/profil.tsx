import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import CountryPicker, {
  Country,
  CountryCode,
} from "react-native-country-picker-modal";
import { supabase } from "../../lib/supabase";
import CarteConsentement from "../../components/CarteConsentement";

type Profil = {
  full_name: string | null;
  phone_country_code: string | null;
  phone_number: string | null;
};

function obtenirInitiales(nom: string): string {
  const initiales = nom
    .trim()
    .split(/\s+/)
    .map((mot) => mot[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return initiales || "PA";
}

export default function ProfilScreen() {
  const router = useRouter();
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);

  const [email, setEmail] = useState("");

  // Informations enregistrées et affichées sur l’écran
  const [nom, setNom] = useState("");
  const [indicatif, setIndicatif] = useState("+33");
  const [telephone, setTelephone] = useState("");

  // Valeurs temporaires du popup d’informations
  const [nomTemp, setNomTemp] = useState("");
  const [indicatifTemp, setIndicatifTemp] = useState("+33");
  const [telephoneTemp, setTelephoneTemp] = useState("");
  const [paysTemp, setPaysTemp] = useState<CountryCode>("FR");

  const [popupInfosVisible, setPopupInfosVisible] = useState(false);
  const [popupMotDePasseVisible, setPopupMotDePasseVisible] =
    useState(false);

  const [nouveauMotDePasse, setNouveauMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [modificationMotDePasse, setModificationMotDePasse] =
    useState(false);

  useEffect(() => {
    chargerProfil();
  }, []);

  const chargerProfil = async () => {
    setChargement(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setChargement(false);
      Alert.alert("Session expirée", "Reconnecte-toi à ton compte.");
      return;
    }

    setEmail(authData.user.email?.trim().toLowerCase() ?? "");

    const { data, error } = await supabase
      .from("profiles")
      .select("full_name, phone_country_code, phone_number")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (error) {
      setChargement(false);
      Alert.alert("Erreur", `Impossible de charger le profil : ${error.message}`);
      return;
    }

    const profil = data as Profil | null;

    setNom(profil?.full_name ?? "");
    setIndicatif(profil?.phone_country_code ?? "+33");
    setTelephone(profil?.phone_number ?? "");
    setChargement(false);
  };

  const ouvrirPopupInfos = () => {
    setNomTemp(nom);
    setIndicatifTemp(indicatif);
    setTelephoneTemp(telephone);

    // Le sélecteur s’ouvre par défaut sur la France.
    // L’indicatif enregistré est conservé jusqu’au choix d’un autre pays.
    setPaysTemp("FR");
    setPopupInfosVisible(true);
  };

  const choisirPays = (country: Country) => {
    setPaysTemp(country.cca2);
    setIndicatifTemp(`+${country.callingCode?.[0] ?? "33"}`);
  };

  const enregistrerInformations = async () => {
    setEnregistrement(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setEnregistrement(false);
      Alert.alert("Session expirée", "Reconnecte-toi avant d’enregistrer.");
      return;
    }

    const informations = {
      id: authData.user.id,
      full_name: nomTemp.trim(),
      phone_country_code: indicatifTemp,
      phone_number: telephoneTemp.trim(),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("profiles")
      .upsert(informations, { onConflict: "id" });

    setEnregistrement(false);

    if (error) {
      Alert.alert(
        "Erreur",
        `Impossible d’enregistrer les informations : ${error.message}`
      );
      return;
    }

    // Affiche les nouvelles valeurs seulement après confirmation de Supabase.
    setNom(informations.full_name);
    setIndicatif(informations.phone_country_code);
    setTelephone(informations.phone_number);
    setPopupInfosVisible(false);

    Alert.alert("Enregistré", "Tes informations ont été mises à jour.");
  };

  const modifierMotDePasse = async () => {
    if (nouveauMotDePasse.length < 8) {
      Alert.alert(
        "Mot de passe trop court",
        "Choisis un mot de passe d’au moins 8 caractères."
      );
      return;
    }

    if (nouveauMotDePasse !== confirmation) {
      Alert.alert("Erreur", "Les deux mots de passe ne correspondent pas.");
      return;
    }

    setModificationMotDePasse(true);

    const { error } = await supabase.auth.updateUser({
      password: nouveauMotDePasse,
    });

    setModificationMotDePasse(false);

    if (error) {
      Alert.alert("Erreur", `Le mot de passe n’a pas été modifié : ${error.message}`);
      return;
    }

    setNouveauMotDePasse("");
    setConfirmation("");
    setPopupMotDePasseVisible(false);
    Alert.alert("Succès", "Ton mot de passe a été modifié.");
  };

  const deconnecter = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      Alert.alert(
        "Déconnexion impossible",
        "Réessaie dans quelques instants."
      );
      return;
    }

    router.replace("/");
  };

  if (chargement) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#188B8B" />
          <Text style={styles.loadingText}>Chargement du profil…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const telephoneComplet = telephone
    ? `${indicatif} ${telephone}`
    : "Non renseigné";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>ESPACE PATIENT</Text>
        <Text style={styles.pageTitle}>Mon profil</Text>

        {/* Carte principale */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{obtenirInitiales(nom)}</Text>
          </View>

          <Text style={styles.name}>{nom || "Nom non renseigné"}</Text>
          <Text style={styles.specialty}>{telephoneComplet}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>Patient</Text>
          </View>
        </View>

        {/* Informations du compte */}
        <Text style={styles.sectionTitle}>Informations du compte</Text>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Prénom et Nom</Text>
            <Text style={styles.infoValue}>{nom || "Non renseigné"}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Adresse courriel</Text>
            <Text style={styles.infoValue}>
              {email || "Adresse courriel non disponible"}
            </Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Téléphone</Text>
            <Text style={styles.infoValue}>{telephoneComplet}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={ouvrirPopupInfos}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryButtonText}>
            Modifier mes informations
          </Text>
        </TouchableOpacity>

        <View style={styles.consentWrapper}>
          <CarteConsentement />
        </View>

        {/* Mot de passe */}
        <Text style={styles.sectionTitle}>Sécurité</Text>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Mot de passe</Text>
            <Text style={styles.infoValue}>••••••••</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setPopupMotDePasseVisible(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.secondaryButtonText}>
            Changer le mot de passe
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => void deconnecter()}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutButtonText}>Se déconnecter</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Popup des informations */}
      <Modal
        visible={popupInfosVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPopupInfosVisible(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.popup}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.popupTitle}>Mes informations</Text>

              <Text style={styles.label}>Prénom et Nom</Text>
              <TextInput
                style={styles.input}
                value={nomTemp}
                onChangeText={setNomTemp}
                placeholder="Entre ton nom"
                autoCapitalize="words"
              />

              <Text style={styles.label}>Indicatif et numéro</Text>
              <View style={styles.phoneRow}>
                <View style={styles.countryPicker}>
                  <CountryPicker
                    countryCode={paysTemp}
                    withFilter
                    withFlag
                    withCallingCode
                    withCallingCodeButton
                    onSelect={choisirPays}
                  />
                </View>

                <TextInput
                  style={[styles.input, styles.phoneInput]}
                  value={telephoneTemp}
                  onChangeText={setTelephoneTemp}
                  placeholder="Numéro de téléphone"
                  keyboardType="phone-pad"
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.button,
                  enregistrement && styles.buttonDisabled,
                ]}
                onPress={enregistrerInformations}
                disabled={enregistrement}
              >
                <Text style={styles.buttonText}>
                  {enregistrement ? "Enregistrement…" : "Enregistrer"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setPopupInfosVisible(false)}
                disabled={enregistrement}
              >
                <Text style={styles.cancelButtonText}>Annuler</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Popup du mot de passe */}
      <Modal
        visible={popupMotDePasseVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPopupMotDePasseVisible(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.popup}>
            <Text style={styles.popupTitle}>Changer le mot de passe</Text>

            <Text style={styles.label}>Nouveau mot de passe</Text>
            <TextInput
              style={styles.input}
              value={nouveauMotDePasse}
              onChangeText={setNouveauMotDePasse}
              placeholder="8 caractères minimum"
              secureTextEntry
              autoCapitalize="none"
            />

            <Text style={styles.label}>Confirmer le mot de passe</Text>
            <TextInput
              style={styles.input}
              value={confirmation}
              onChangeText={setConfirmation}
              placeholder="Répète le nouveau mot de passe"
              secureTextEntry
              autoCapitalize="none"
            />

            <TouchableOpacity
              style={[
                styles.button,
                modificationMotDePasse && styles.buttonDisabled,
              ]}
              onPress={modifierMotDePasse}
              disabled={modificationMotDePasse}
            >
              <Text style={styles.buttonText}>
                {modificationMotDePasse ? "Modification…" : "Enregistrer"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setPopupMotDePasseVisible(false)}
              disabled={modificationMotDePasse}
            >
              <Text style={styles.cancelButtonText}>Annuler</Text>
            </TouchableOpacity>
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
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#F4F8FB",
  },
  loadingText: {
    marginTop: 12,
    color: "#687786",
    fontSize: 15,
  },
  eyebrow: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
  },
  pageTitle: {
    color: "#17324D",
    fontSize: 26,
    fontWeight: "700",
    marginTop: 5,
    marginBottom: 20,
  },

  // Carte principale
  profileCard: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 24,
    marginBottom: 26,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DFF1F0",
    marginBottom: 14,
  },
  avatarText: {
    color: "#147D8C",
    fontSize: 25,
    fontWeight: "700",
  },
  name: {
    color: "#17324D",
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  specialty: {
    color: "#687786",
    fontSize: 15,
    marginTop: 5,
  },
  roleBadge: {
    backgroundColor: "#E8F5F4",
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 13,
  },
  roleText: {
    color: "#147D8C",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "capitalize",
  },

  // Sections
  sectionTitle: {
    color: "#17324D",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  infoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  infoRow: {
    paddingVertical: 15,
  },
  infoLabel: {
    color: "#82909B",
    fontSize: 12,
    marginBottom: 5,
  },
  infoValue: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "600",
  },
  separator: {
    height: 1,
    backgroundColor: "#EEF2F5",
  },
  consentWrapper: {
    marginTop: 20,
    marginBottom: 6,
  },

  // Boutons de la page
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#188B8B",
    borderRadius: 12,
    padding: 15,
    marginTop: 16,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#188B8B",
    padding: 15,
    marginTop: 16,
  },
  secondaryButtonText: {
    color: "#188B8B",
    fontSize: 15,
    fontWeight: "700",
  },
  logoutButton: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E7B9B7",
    padding: 15,
    marginTop: 24,
    marginBottom: 20,
  },
  logoutButtonText: {
    color: "#C94E49",
    fontSize: 15,
    fontWeight: "700",
  },

  // Popups
  button: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 11,
    backgroundColor: "#188B8B",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
    backgroundColor: "rgba(23, 50, 77, 0.48)",
  },
  popup: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "85%",
    alignSelf: "center",
    padding: 21,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
  },
  popupTitle: {
    color: "#17324D",
    fontSize: 21,
    fontWeight: "700",
    marginBottom: 19,
  },
  label: {
    color: "#40576A",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 7,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 13,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#DCE6EC",
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    color: "#17324D",
    fontSize: 14,
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  countryPicker: {
    minHeight: 48,
    justifyContent: "center",
    marginRight: 8,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: "#DCE6EC",
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
  },
  phoneInput: {
    flex: 1,
    marginBottom: 0,
  },
  cancelButton: {
    minHeight: 43,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 7,
  },
  cancelButtonText: {
    color: "#687786",
    fontSize: 14,
    fontWeight: "600",
  },
});