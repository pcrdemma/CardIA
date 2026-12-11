import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Patient,
  Statut,
  NouveauPatient,
  usePatients,
} from "../../data/patientsStore";

const STATUT_CONFIG: Record<
  Statut,
  { label: string; couleur: string; fond: string }
> = {
  alerte: { label: "Alerte", couleur: "#C0392B", fond: "#FDECEA" },
  surveiller: { label: "À surveiller", couleur: "#B9770E", fond: "#FEF5E7" },
  stable: { label: "Stable", couleur: "#188B8B", fond: "#E7F4F4" },
};

type Filtre = "tous" | Statut;

const FILTRES: { id: Filtre; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "alerte", label: "Alerte" },
  { id: "surveiller", label: "À surveiller" },
  { id: "stable", label: "Stable" },
];

function obtenirInitiales(nom: string) {
  return nom
    .split(" ")
    .map((mot) => mot[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function PatientsScreen() {
  const router = useRouter();
  const { patients, chargement, erreur, ajouterPatient, supprimerPatient } =
    usePatients();

  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [patientOuvertId, setPatientOuvertId] = useState<string | null>(null);

  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [fNom, setFNom] = useState("");
  const [fAge, setFAge] = useState("");
  const [fSexe, setFSexe] = useState<"F" | "H">("F");
  const [fPathologie, setFPathologie] = useState("");
  const [fStatut, setFStatut] = useState<Statut>("stable");

  const nbAlertes = patients.filter((p) => p.statut === "alerte").length;
  const nbSurveiller = patients.filter(
    (p) => p.statut === "surveiller"
  ).length;

  const patientsFiltres = useMemo(() => {
    const terme = recherche.trim().toLowerCase();

    return patients.filter((patient) => {
      const correspondRecherche =
        terme.length === 0 ||
        `${patient.nom} ${patient.pathologie}`.toLowerCase().includes(terme);

      const correspondFiltre =
        filtre === "tous" || patient.statut === filtre;

      return correspondRecherche && correspondFiltre;
    });
  }, [patients, recherche, filtre]);

  const formulaireValide =
    fNom.trim().length > 0 &&
    fPathologie.trim().length > 0 &&
    Number.isInteger(Number(fAge)) &&
    Number(fAge) > 0 &&
    Number(fAge) < 130;

  const reinitialiserFormulaire = () => {
    setFNom("");
    setFAge("");
    setFSexe("F");
    setFPathologie("");
    setFStatut("stable");
    setFormulaireOuvert(false);
  };

  const validerFormulaire = async () => {
    if (!formulaireValide) return;

    const donnees: NouveauPatient = {
      nom: fNom.trim(),
      age: Number(fAge),
      sexe: fSexe,
      pathologie: fPathologie.trim(),
      statut: fStatut,
    };

    const ok = await ajouterPatient(donnees);

    if (ok) {
      reinitialiserFormulaire();
    } else {
      Alert.alert("Erreur", "Impossible d'ajouter le patient.");
    }
  };

  const confirmerSuppression = (patient: Patient) => {
    Alert.alert(
      "Supprimer le patient",
      `${patient.nom} et tous ses documents seront supprimés définitivement.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            const ok = await supprimerPatient(patient.id);

            if (!ok) {
              Alert.alert("Erreur", "Impossible de supprimer le patient.");
            } else {
              setPatientOuvertId(null);
            }
          },
        },
      ]
    );
  };

  if (chargement) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.emptyMessage}>Chargement des patients…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.listHeader}>
          <Text style={styles.eyebrow}>ESPACE MÉDECIN</Text>
          <Text style={styles.title}>Patients</Text>
          <Text style={styles.subtitle}>Patients associés à votre compte</Text>

          <View style={styles.summaryRow}>
            <View style={styles.summaryBox}>
              <Text style={styles.summaryValue}>{patients.length}</Text>
              <Text style={styles.summaryLabel}>Patients</Text>
            </View>

            <View style={[styles.summaryBox, styles.summaryAlert]}>
              <Text style={[styles.summaryValue, { color: "#C0392B" }]}>
                {nbAlertes}
              </Text>
              <Text style={styles.summaryLabel}>En alerte</Text>
            </View>

            <View style={[styles.summaryBox, styles.summaryWatch]}>
              <Text style={[styles.summaryValue, { color: "#B9770E" }]}>
                {nbSurveiller}
              </Text>
              <Text style={styles.summaryLabel}>À surveiller</Text>
            </View>
          </View>

          <TextInput
            style={styles.searchInput}
            placeholder="Rechercher un patient ou un motif"
            placeholderTextColor="#8A9AA8"
            value={recherche}
            onChangeText={setRecherche}
            autoCapitalize="none"
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}
          >
            {FILTRES.map((item) => {
              const actif = filtre === item.id;

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.filterChip, actif && styles.filterChipActive]}
                  onPress={() => setFiltre(item.id)}
                >
                  <Text
                    style={[styles.filterText, actif && styles.filterTextActive]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        >
          {erreur && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>Erreur Supabase : {erreur}</Text>
            </View>
          )}

          {formulaireOuvert ? (
            <View style={styles.formCard}>
              <Text style={styles.sectionTitle}>Nouveau patient</Text>

              <Text style={styles.formLabel}>Nom complet</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Saisir le nom"
                placeholderTextColor="#8A9AA8"
                value={fNom}
                onChangeText={setFNom}
                maxLength={60}
              />

              <Text style={styles.formLabel}>Âge</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Saisir l’âge"
                placeholderTextColor="#8A9AA8"
                value={fAge}
                onChangeText={setFAge}
                keyboardType="number-pad"
                maxLength={3}
              />

              <Text style={styles.formLabel}>Sexe</Text>
              <View style={styles.choiceRow}>
                {(["F", "H"] as const).map((valeur) => {
                  const actif = fSexe === valeur;

                  return (
                    <TouchableOpacity
                      key={valeur}
                      style={[
                        styles.choiceChip,
                        actif && styles.choiceChipActive,
                      ]}
                      onPress={() => setFSexe(valeur)}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          actif && styles.choiceTextActive,
                        ]}
                      >
                        {valeur === "F" ? "Femme" : "Homme"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.formLabel}>Motif du suivi</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Saisir le motif du suivi"
                placeholderTextColor="#8A9AA8"
                value={fPathologie}
                onChangeText={setFPathologie}
                maxLength={80}
              />

              <Text style={styles.formLabel}>Statut</Text>
              <View style={styles.choiceRow}>
                {(Object.keys(STATUT_CONFIG) as Statut[]).map((valeur) => {
                  const actif = fStatut === valeur;
                  const config = STATUT_CONFIG[valeur];

                  return (
                    <TouchableOpacity
                      key={valeur}
                      style={[
                        styles.choiceChip,
                        actif && {
                          backgroundColor: config.fond,
                          borderColor: config.couleur,
                        },
                      ]}
                      onPress={() => setFStatut(valeur)}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          actif && { color: config.couleur },
                        ]}
                      >
                        {config.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.actionSecondary}
                  onPress={reinitialiserFormulaire}
                >
                  <Text style={styles.actionSecondaryText}>Annuler</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionPrimary,
                    styles.actionPrimaryRight,
                    !formulaireValide && styles.actionDisabled,
                  ]}
                  onPress={validerFormulaire}
                  disabled={!formulaireValide}
                >
                  <Text style={styles.actionPrimaryText}>Ajouter</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => setFormulaireOuvert(true)}
            >
              <Text style={styles.addButtonText}>＋ Ajouter un patient</Text>
            </TouchableOpacity>
          )}

          {patientsFiltres.length === 0 ? (
            <Text style={styles.emptyMessage}>Aucun patient trouvé.</Text>
          ) : (
            patientsFiltres.map((patient) => {
              const config = STATUT_CONFIG[patient.statut];
              const ouvert = patientOuvertId === patient.id;

              return (
                <View key={patient.id} style={styles.card}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      setPatientOuvertId(ouvert ? null : patient.id)
                    }
                  >
                    <View style={styles.cardTop}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(patient.nom)}
                        </Text>
                      </View>

                      <View style={styles.cardInfo}>
                        <Text style={styles.patientName}>{patient.nom}</Text>
                        <Text style={styles.patientMeta}>
                          {patient.age} ans ·{" "}
                          {patient.sexe === "F" ? "Femme" : "Homme"}
                        </Text>
                      </View>

                      <View
                        style={[styles.badge, { backgroundColor: config.fond }]}
                      >
                        <Text
                          style={[styles.badgeText, { color: config.couleur }]}
                        >
                          {config.label}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.pathologie}>{patient.pathologie}</Text>

                    <View style={styles.vitalsRow}>
                      <View style={styles.vital}>
                        <Text style={styles.vitalLabel}>FC</Text>
                        <Text style={styles.vitalValue}>
                          {patient.fc != null ? `${patient.fc} bpm` : "—"}
                        </Text>
                      </View>

                      <View style={styles.vital}>
                        <Text style={styles.vitalLabel}>Tension</Text>
                        <Text style={styles.vitalValue}>
                          {patient.tension ?? "—"}
                        </Text>
                      </View>

                      <View style={styles.vital}>
                        <Text style={styles.vitalLabel}>SpO₂</Text>
                        <Text style={styles.vitalValue}>
                          {patient.spo2 != null ? `${patient.spo2} %` : "—"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rdvRow}>
                      <Text style={styles.rdvText}>
                        📅 Prochain RDV :{" "}
                        {patient.prochain_rdv ?? "à planifier"}
                      </Text>
                      <Text style={styles.chevron}>{ouvert ? "˄" : "˅"}</Text>
                    </View>
                  </TouchableOpacity>

                  {ouvert && (
                    <View style={styles.details}>
                      {patient.note ? (
                        <View style={styles.noteBox}>
                          <Text style={styles.noteText}>
                            ⚠️ {patient.note}
                          </Text>
                        </View>
                      ) : null}

                      <Text style={styles.detailTitle}>Antécédents</Text>
                      <Text style={styles.detailText}>
                        {patient.antecedents?.length
                          ? patient.antecedents.join(" · ")
                          : "Non renseignés"}
                      </Text>

                      <Text style={styles.detailTitle}>Traitement en cours</Text>
                      {patient.traitement?.length ? (
                        patient.traitement.map((ligne) => (
                          <Text key={ligne} style={styles.detailText}>
                            • {ligne}
                          </Text>
                        ))
                      ) : (
                        <Text style={styles.detailText}>Non renseigné</Text>
                      )}

                      <Text style={styles.detailTitle}>Allergies</Text>
                      <Text style={styles.detailText}>
                        {patient.allergies ?? "Non renseignées"}
                      </Text>

                      <Text style={styles.detailTitle}>
                        Dernière consultation
                      </Text>
                      <Text style={styles.detailText}>
                        {patient.derniere_consultation ?? "Aucune"}
                      </Text>

                      <View style={styles.actionsRow}>
                        <TouchableOpacity
                          style={styles.actionPrimary}
                          onPress={() => router.push("/medecin/messagerie")}
                        >
                          <Text style={styles.actionPrimaryText}>
                            💬 Message
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.actionSecondary, styles.actionGap]}
                          onPress={() => router.push("/medecin/dossiers")}
                        >
                          <Text style={styles.actionSecondaryText}>
                            📁 Dossier
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.actionDanger}
                          onPress={() => confirmerSuppression(patient)}
                        >
                          <Text style={styles.actionDangerText}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F4F8FB",
  },
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listHeader: {
    padding: 22,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5EDF2",
  },
  eyebrow: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  title: {
    color: "#17324D",
    fontSize: 26,
    fontWeight: "700",
    marginTop: 5,
  },
  subtitle: {
    color: "#718391",
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: "row",
    marginBottom: 14,
  },
  summaryBox: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: "#E7F4F4",
    borderRadius: 12,
    marginRight: 8,
  },
  summaryAlert: {
    backgroundColor: "#FDECEA",
  },
  summaryWatch: {
    backgroundColor: "#FEF5E7",
    marginRight: 0,
  },
  summaryValue: {
    color: "#188B8B",
    fontSize: 22,
    fontWeight: "700",
  },
  summaryLabel: {
    color: "#718391",
    fontSize: 11,
    marginTop: 2,
  },
  searchInput: {
    height: 46,
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
    paddingHorizontal: 14,
    color: "#17324D",
    fontSize: 14,
  },
  filtersRow: {
    paddingTop: 12,
  },
  filterChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "#F4F8FB",
    borderWidth: 1,
    borderColor: "#E6EDF2",
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: "#188B8B",
    borderColor: "#188B8B",
  },
  filterText: {
    color: "#17324D",
    fontSize: 13,
    fontWeight: "600",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    padding: 16,
  },
  errorBox: {
    backgroundColor: "#FDECEA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorText: {
    color: "#C0392B",
    fontSize: 13,
  },
  addButton: {
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#188B8B",
    alignItems: "center",
    marginBottom: 14,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  formCard: {
    padding: 16,
    marginBottom: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  sectionTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  formLabel: {
    color: "#17324D",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 6,
  },
  formInput: {
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#17324D",
    fontSize: 14,
  },
  choiceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  choiceChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "#F4F8FB",
    borderWidth: 1,
    borderColor: "#E6EDF2",
    marginRight: 8,
    marginBottom: 8,
  },
  choiceChipActive: {
    backgroundColor: "#E7F4F4",
    borderColor: "#188B8B",
  },
  choiceText: {
    color: "#718391",
    fontSize: 13,
    fontWeight: "600",
  },
  choiceTextActive: {
    color: "#147D8C",
  },
  card: {
    padding: 14,
    marginBottom: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E7F4F4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#147D8C",
  },
  cardInfo: {
    flex: 1,
  },
  patientName: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
  },
  patientMeta: {
    color: "#718391",
    fontSize: 12,
    marginTop: 3,
  },
  badge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  pathologie: {
    color: "#188B8B",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 12,
  },
  vitalsRow: {
    flexDirection: "row",
    marginTop: 12,
    paddingVertical: 10,
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
  },
  vital: {
    flex: 1,
    alignItems: "center",
  },
  vitalLabel: {
    color: "#8A9AA8",
    fontSize: 11,
    fontWeight: "600",
  },
  vitalValue: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 3,
  },
  rdvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  rdvText: {
    color: "#718391",
    fontSize: 12,
  },
  chevron: {
    color: "#8A9AA8",
    fontSize: 16,
  },
  details: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5EDF2",
  },
  noteBox: {
    backgroundColor: "#FEF5E7",
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  noteText: {
    color: "#B9770E",
    fontSize: 13,
    lineHeight: 18,
  },
  detailTitle: {
    color: "#17324D",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 10,
    marginBottom: 4,
  },
  detailText: {
    color: "#718391",
    fontSize: 13,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: "row",
    marginTop: 16,
  },
  actionPrimary: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#188B8B",
    alignItems: "center",
    marginRight: 8,
  },
  actionPrimaryRight: {
    marginRight: 0,
    marginLeft: 8,
  },
  actionPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  actionSecondary: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#E7F4F4",
    alignItems: "center",
  },
  actionGap: {
    marginRight: 8,
  },
  actionSecondaryText: {
    color: "#147D8C",
    fontSize: 13,
    fontWeight: "700",
  },
  actionDisabled: {
    backgroundColor: "#A9C9C9",
  },
  actionDanger: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#FDECEA",
    alignItems: "center",
  },
  actionDangerText: {
    fontSize: 15,
  },
  emptyMessage: {
    color: "#718391",
    fontSize: 14,
    paddingVertical: 12,
  },
});