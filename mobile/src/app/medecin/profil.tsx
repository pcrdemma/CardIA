import { useEffect, useState } from "react";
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
import { useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";

type ProfilMedecin = {
  nom: string;
  email: string;
  role: string;
  specialite: string;
};

function obtenirNomParDefaut(email: string): string {
  const adresse = email.toLowerCase();

  if (adresse === "drgrey@cardia.com") return "Dr Grey";
  if (adresse === "drmaboul@cardia.com") return "Dr Maboul";
  if (adresse === "drhouse@cardia.com") return "Dr House";

  return "Médecin";
}

function obtenirSpecialite(email: string): string {
  const adresse = email.toLowerCase();

  if (adresse === "drgrey@cardia.com") return "Dermatologie";
  if (adresse === "drmaboul@cardia.com") return "Cardiologie";
  if (adresse === "drhouse@cardia.com") return "Médecine générale";

  return "Non renseignée";
}

function obtenirInitiales(nom: string): string {
  const initiales = nom
    .replace(/^Dr\.?\s*/i, "")
    .trim()
    .split(/\s+/)
    .map((mot) => mot[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return initiales || "DR";
}

export default function ProfilMedecinScreen() {
  const router = useRouter();
  const [profil, setProfil] = useState<ProfilMedecin | null>(null);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    let actif = true;

    async function chargerProfil() {
      setChargement(true);

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        if (actif) {
          setProfil(null);
          setChargement(false);
        }
        return;
      }

      const email = authData.user.email?.trim().toLowerCase() ?? "";
      let nom = obtenirNomParDefaut(email);
      let role = "Médecin";

      const { data: profilBase, error: erreurProfil } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", authData.user.id)
        .maybeSingle();

      if (erreurProfil) {
        console.warn(
          "Impossible de charger le profil Supabase :",
          erreurProfil.message
        );
      } else if (profilBase) {
        if (profilBase.full_name?.trim()) {
          nom = profilBase.full_name.trim();
        }

        if (profilBase.role?.trim()) {
          role = profilBase.role.trim();
        }
      }

      if (actif) {
        setProfil({
          nom,
          email: email || "Adresse courriel non disponible",
          role,
          specialite: obtenirSpecialite(email),
        });
        setChargement(false);
      }
    }

    void chargerProfil();

    return () => {
      actif = false;
    };
  }, []);

  async function deconnecter() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      Alert.alert(
        "Déconnexion impossible",
        "Réessaie dans quelques instants."
      );
      return;
    }

    router.replace("/");
  }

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

  if (!profil) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.errorTitle}>Compte médecin introuvable</Text>
          <Text style={styles.infoText}>
            Connecte-toi avec un compte médecin pour consulter cette page.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.primaryButtonText}>Retour à la connexion</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.eyebrow}>ESPACE MÉDECIN</Text>
        <Text style={styles.pageTitle}>Mon profil</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {obtenirInitiales(profil.nom)}
            </Text>
          </View>

          <Text style={styles.name}>{profil.nom}</Text>
          <Text style={styles.specialty}>{profil.specialite}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{profil.role}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Informations du compte</Text>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Nom</Text>
            <Text style={styles.infoValue}>{profil.nom}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Adresse courriel</Text>
            <Text style={styles.infoValue}>{profil.email}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Spécialité</Text>
            <Text style={styles.infoValue}>{profil.specialite}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Rôle</Text>
            <Text style={styles.infoValue}>{profil.role}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => void deconnecter()}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutButtonText}>Se déconnecter</Text>
        </TouchableOpacity>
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
  noteCard: {
    backgroundColor: "#EAF5F7",
    borderRadius: 14,
    padding: 16,
    marginTop: 20,
  },
  noteTitle: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 6,
  },
  noteText: {
    color: "#526778",
    fontSize: 13,
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: "#188B8B",
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginTop: 18,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  errorTitle: {
    color: "#17324D",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  infoText: {
    color: "#687786",
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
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
});