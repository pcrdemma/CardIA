import { useCallback, useEffect, useMemo, useState } from "react";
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
import { supabase } from "../../lib/supabase";
import {
  Patient,
  Statut,
  NouveauPatient,
  usePatients,
} from "../../data/patientsStore";

type TypeDocument =
  | "analyse"
  | "resultat"
  | "ordonnance"
  | "compteRendu"
  | "imagerie";

type DocumentDossier = {
  id: string;
  patient_id: string;
  type: TypeDocument;
  titre: string;
  note: string;
  created_at: string;
};

const TYPES: Record<
  TypeDocument,
  { label: string; emoji: string; couleur: string; fond: string }
> = {
  analyse: { label: "Analyse", emoji: "🧪", couleur: "#147D8C", fond: "#E7F4F4" },
  resultat: { label: "Résultat", emoji: "📈", couleur: "#2E6FBA", fond: "#EAF2FB" },
  ordonnance: { label: "Ordonnance", emoji: "💊", couleur: "#B9770E", fond: "#FEF5E7" },
  compteRendu: { label: "Compte rendu", emoji: "📝", couleur: "#6C4AB6", fond: "#F1ECFA" },
  imagerie: { label: "Imagerie", emoji: "🩻", couleur: "#C0392B", fond: "#FDECEA" },
};

const STATUT_COULEUR: Record<
  Statut,
  { label: string; couleur: string; fond: string }
> = {
  alerte: { label: "Alerte", couleur: "#C0392B", fond: "#FDECEA" },
  surveiller: { label: "À surveiller", couleur: "#B9770E", fond: "#FEF5E7" },
  stable: { label: "Stable", couleur: "#188B8B", fond: "#E7F4F4" },
};

type Filtre = "tous" | TypeDocument;

const FILTRES: { id: Filtre; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "analyse", label: "Analyses" },
  { id: "resultat", label: "Résultats" },
  { id: "ordonnance", label: "Ordonnances" },
  { id: "compteRendu", label: "Comptes rendus" },
  { id: "imagerie", label: "Imagerie" },
];

function obtenirInitiales(nom: string) {
  return nom
    .split(" ")
    .map((mot) => mot[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formaterDate(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DossierScreen() {
  const { patients, chargement, ajouterPatient, supprimerPatient } =
    usePatients();

  const [documents, setDocuments] = useState<DocumentDossier[]>([]);
  const [documentsCharges, setDocumentsCharges] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [patientId, setPatientId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [documentOuvertId, setDocumentOuvertId] = useState<string | null>(null);

  // Formulaire document
  const [formDocOuvert, setFormDocOuvert] = useState(false);
  const [nouveauType, setNouveauType] = useState<TypeDocument>("analyse");
  const [nouveauTitre, setNouveauTitre] = useState("");
  const [nouvelleNote, setNouvelleNote] = useState("");

  // Formulaire patient
  const [formPatientOuvert, setFormPatientOuvert] = useState(false);
  const [fNom, setFNom] = useState("");
  const [fAge, setFAge] = useState("");
  const [fSexe, setFSexe] = useState<"F" | "H">("F");
  const [fPathologie, setFPathologie] = useState("");
  const [fStatut, setFStatut] = useState<Statut>("stable");

  const chargerDocuments = useCallback(async () => {
    const { data, error } = await supabase
      .from("documents")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erreur chargement documents :", error);
      setErreur(error.message);
    } else {
      setErreur(null);
      setDocuments((data ?? []) as DocumentDossier[]);
    }
    setDocumentsCharges(true);
  }, []);

  useEffect(() => {
    chargerDocuments();

    const canal = supabase
      .channel(`documents-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "documents" },
        () => chargerDocuments()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [chargerDocuments]);

  const patient = patients.find((p) => p.id === patientId);

  const patientsFiltres = useMemo(() => {
    const terme = recherche.trim().toLowerCase();
    return patients.filter((p) =>
      `${p.nom} ${p.pathologie}`.toLowerCase().includes(terme)
    );
  }, [patients, recherche]);

  const documentsPatient = useMemo(() => {
    if (!patient) return [];
    return documents.filter(
      (d) =>
        d.patient_id === patient.id && (filtre === "tous" || d.type === filtre)
    );
  }, [documents, patient, filtre]);

  const totalPatient = patient
    ? documents.filter((d) => d.patient_id === patient.id).length
    : 0;

  const compterDocuments = (id: string) =>
    documents.filter((d) => d.patient_id === id).length;

  const ouvrirDossier = (id: string) => {
    setPatientId(id);
    setFiltre("tous");
    setDocumentOuvertId(null);
    setFormDocOuvert(false);
  };

  const fermerDossier = () => {
    setPatientId(null);
    setFormDocOuvert(false);
    setDocumentOuvertId(null);
  };

  const reinitialiserFormDoc = () => {
    setNouveauType("analyse");
    setNouveauTitre("");
    setNouvelleNote("");
    setFormDocOuvert(false);
  };

  const reinitialiserFormPatient = () => {
    setFNom("");
    setFAge("");
    setFSexe("F");
    setFPathologie("");
    setFStatut("stable");
    setFormPatientOuvert(false);
  };

  const formPatientValide =
    fNom.trim().length > 0 &&
    fPathologie.trim().length > 0 &&
    Number.isInteger(Number(fAge)) &&
    Number(fAge) > 0 &&
    Number(fAge) < 130;

  const validerFormPatient = async () => {
    if (!formPatientValide) return;

    const donnees: NouveauPatient = {
      nom: fNom.trim(),
      age: Number(fAge),
      sexe: fSexe,
      pathologie: fPathologie.trim(),
      statut: fStatut,
    };

    const ok = await ajouterPatient(donnees);
    if (ok) {
      reinitialiserFormPatient();
    } else {
      Alert.alert("Erreur", "Impossible d'ajouter le patient.");
    }
  };

  const ajouterDocument = async () => {
    const titre = nouveauTitre.trim();
    if (!titre || !patient) return;

    const { error } = await supabase.from("documents").insert({
      patient_id: patient.id,
      type: nouveauType,
      titre,
      note: nouvelleNote.trim(),
    });

    if (error) {
      console.error("Erreur ajout document :", error);
      Alert.alert("Erreur", "Impossible d'ajouter le document.");
      return;
    }

    reinitialiserFormDoc();
    await chargerDocuments();
  };

  const supprimerDocument = (document: DocumentDossier) => {
    if (!patient) return;

    Alert.alert(
      "Supprimer le document",
      `« ${document.titre} » sera retiré du dossier de ${patient.nom}.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("documents")
              .delete()
              .eq("id", document.id);

            if (error) {
              console.error("Erreur suppression document :", error);
              Alert.alert("Erreur", "Impossible de supprimer le document.");
              return;
            }
            setDocumentOuvertId(null);
            await chargerDocuments();
          },
        },
      ]
    );
  };

  const confirmerSuppressionPatient = (p: Patient) => {
    Alert.alert(
      "Supprimer le patient",
      `${p.nom} et tous ses documents seront supprimés définitivement.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            const ok = await supprimerPatient(p.id);
            if (!ok) {
              Alert.alert("Erreur", "Impossible de supprimer le patient.");
              return;
            }
            if (patientId === p.id) fermerDossier();
            await chargerDocuments();
          },
        },
      ]
    );
  };

  if (chargement || !documentsCharges) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.emptyMessage}>Chargement des dossiers…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ───────────── VUE DOSSIER D'UN PATIENT ─────────────
  if (patient) {
    const statut = STATUT_COULEUR[patient.statut];

    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <TouchableOpacity onPress={fermerDossier}>
              <Text style={styles.backText}>‹ Tous les dossiers</Text>
            </TouchableOpacity>

            <View style={styles.headerPatient}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {obtenirInitiales(patient.nom)}
                </Text>
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.title}>{patient.nom}</Text>
                <Text style={styles.subtitle}>
                  {patient.age} ans · {patient.pathologie}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: statut.fond }]}>
                <Text style={[styles.badgeText, { color: statut.couleur }]}>
                  {statut.label}
                </Text>
              </View>
            </View>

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
                      style={[
                        styles.filterText,
                        actif && styles.filterTextActive,
                      ]}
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

            <Text style={styles.counter}>
              {totalPatient} document{totalPatient > 1 ? "s" : ""} dans ce
              dossier
            </Text>

            {formDocOuvert ? (
              <View style={styles.formCard}>
                <Text style={styles.sectionTitle}>Nouveau document</Text>

                <Text style={styles.formLabel}>Type</Text>
                <View style={styles.choiceRow}>
                  {(Object.keys(TYPES) as TypeDocument[]).map((type) => {
                    const config = TYPES[type];
                    const actif = nouveauType === type;
                    return (
                      <TouchableOpacity
                        key={type}
                        style={[
                          styles.choiceChip,
                          actif && {
                            backgroundColor: config.fond,
                            borderColor: config.couleur,
                          },
                        ]}
                        onPress={() => setNouveauType(type)}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            actif && { color: config.couleur },
                          ]}
                        >
                          {config.emoji} {config.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.formLabel}>Titre</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="Ex : Bilan sanguin du 12 décembre"
                  placeholderTextColor="#8A9AA8"
                  value={nouveauTitre}
                  onChangeText={setNouveauTitre}
                  maxLength={80}
                />

                <Text style={styles.formLabel}>Note / contenu</Text>
                <TextInput
                  style={[styles.formInput, styles.formInputMulti]}
                  placeholder="Résultats, posologie, observations…"
                  placeholderTextColor="#8A9AA8"
                  value={nouvelleNote}
                  onChangeText={setNouvelleNote}
                  multiline
                  maxLength={600}
                />

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.actionSecondary}
                    onPress={reinitialiserFormDoc}
                  >
                    <Text style={styles.actionSecondaryText}>Annuler</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.actionPrimary,
                      styles.actionPrimaryRight,
                      !nouveauTitre.trim() && styles.actionDisabled,
                    ]}
                    onPress={ajouterDocument}
                    disabled={!nouveauTitre.trim()}
                  >
                    <Text style={styles.actionPrimaryText}>Ajouter</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addButton}
                onPress={() => setFormDocOuvert(true)}
              >
                <Text style={styles.addButtonText}>＋ Ajouter un document</Text>
              </TouchableOpacity>
            )}

            {documentsPatient.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Aucun document dans cette catégorie.
              </Text>
            ) : (
              documentsPatient.map((document) => {
                const config = TYPES[document.type];
                const ouvert = documentOuvertId === document.id;

                return (
                  <View key={document.id} style={styles.card}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() =>
                        setDocumentOuvertId(ouvert ? null : document.id)
                      }
                    >
                      <View style={styles.cardTop}>
                        <View
                          style={[
                            styles.docIcon,
                            { backgroundColor: config.fond },
                          ]}
                        >
                          <Text style={styles.docEmoji}>{config.emoji}</Text>
                        </View>
                        <View style={styles.cardInfo}>
                          <Text style={styles.docTitle}>{document.titre}</Text>
                          <Text style={styles.docMeta}>
                            {config.label} · {formaterDate(document.created_at)}
                          </Text>
                        </View>
                        <Text style={styles.chevron}>{ouvert ? "˄" : "˅"}</Text>
                      </View>
                    </TouchableOpacity>

                    {ouvert && (
                      <View style={styles.details}>
                        <Text style={styles.detailText}>
                          {document.note || "Aucune note."}
                        </Text>
                        <TouchableOpacity
                          style={styles.deleteButton}
                          onPress={() => supprimerDocument(document)}
                        >
                          <Text style={styles.deleteButtonText}>
                            🗑️ Supprimer ce document
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}

            <TouchableOpacity
              style={styles.dangerButton}
              onPress={() => confirmerSuppressionPatient(patient)}
            >
              <Text style={styles.dangerButtonText}>
                🗑️ Supprimer ce patient et son dossier
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ───────────── VUE LISTE DES DOSSIERS ─────────────
  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>ESPACE MÉDECIN</Text>
          <Text style={styles.title}>Dossiers</Text>
          <Text style={styles.subtitle}>
            Dr. Sophie Martin · {patients.length} patient
            {patients.length > 1 ? "s" : ""}
          </Text>

          <TextInput
            style={styles.searchInput}
            placeholder="Rechercher un patient"
            placeholderTextColor="#8A9AA8"
            value={recherche}
            onChangeText={setRecherche}
            autoCapitalize="none"
          />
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

          {formPatientOuvert ? (
            <View style={styles.formCard}>
              <Text style={styles.sectionTitle}>Nouveau patient</Text>

              <Text style={styles.formLabel}>Nom complet</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Ex : Claire Dubois"
                placeholderTextColor="#8A9AA8"
                value={fNom}
                onChangeText={setFNom}
                maxLength={60}
              />

              <Text style={styles.formLabel}>Âge</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Ex : 58"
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
                      style={[styles.choiceChip, actif && styles.choiceChipActive]}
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

              <Text style={styles.formLabel}>Motif du suivi cardiologique</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Ex : Hypertension artérielle"
                placeholderTextColor="#8A9AA8"
                value={fPathologie}
                onChangeText={setFPathologie}
                maxLength={80}
              />

              <Text style={styles.formLabel}>Statut</Text>
              <View style={styles.choiceRow}>
                {(Object.keys(STATUT_COULEUR) as Statut[]).map((valeur) => {
                  const actif = fStatut === valeur;
                  const config = STATUT_COULEUR[valeur];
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
                  onPress={reinitialiserFormPatient}
                >
                  <Text style={styles.actionSecondaryText}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.actionPrimary,
                    styles.actionPrimaryRight,
                    !formPatientValide && styles.actionDisabled,
                  ]}
                  onPress={validerFormPatient}
                  disabled={!formPatientValide}
                >
                  <Text style={styles.actionPrimaryText}>Ajouter</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => setFormPatientOuvert(true)}
            >
              <Text style={styles.addButtonText}>＋ Ajouter un patient</Text>
            </TouchableOpacity>
          )}

          {patientsFiltres.length === 0 ? (
            <Text style={styles.emptyMessage}>Aucun patient trouvé.</Text>
          ) : (
            patientsFiltres.map((p) => {
              const statut = STATUT_COULEUR[p.statut];
              const nb = compterDocuments(p.id);

              return (
                <View key={p.id} style={styles.card}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => ouvrirDossier(p.id)}
                  >
                    <View style={styles.cardTop}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(p.nom)}
                        </Text>
                      </View>
                      <View style={styles.cardInfo}>
                        <Text style={styles.docTitle}>{p.nom}</Text>
                        <Text style={styles.docMeta}>{p.pathologie}</Text>
                        <Text style={styles.docCount}>
                          📁 {nb} document{nb > 1 ? "s" : ""}
                        </Text>
                      </View>
                      <View
                        style={[styles.badge, { backgroundColor: statut.fond }]}
                      >
                        <Text
                          style={[styles.badgeText, { color: statut.couleur }]}
                        >
                          {statut.label}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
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
  safeArea: { flex: 1, backgroundColor: "#F4F8FB" },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    padding: 22,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5EDF2",
  },
  headerPatient: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
  },
  backText: { color: "#188B8B", fontSize: 14, fontWeight: "700" },
  eyebrow: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  title: {
    color: "#17324D",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 4,
  },
  subtitle: {
    color: "#718391",
    fontSize: 13,
    marginTop: 4,
    marginBottom: 4,
  },
  searchInput: {
    height: 46,
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
    paddingHorizontal: 14,
    color: "#17324D",
    fontSize: 14,
    marginTop: 12,
  },
  filtersRow: { paddingTop: 12 },
  filterChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "#F4F8FB",
    borderWidth: 1,
    borderColor: "#E6EDF2",
    marginRight: 8,
  },
  filterChipActive: { backgroundColor: "#188B8B", borderColor: "#188B8B" },
  filterText: { color: "#17324D", fontSize: 13, fontWeight: "600" },
  filterTextActive: { color: "#FFFFFF" },
  listContent: { padding: 16 },
  counter: {
    color: "#718391",
    fontSize: 13,
    marginBottom: 12,
  },
  errorBox: {
    backgroundColor: "#FDECEA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: "#C0392B", fontSize: 13 },
  addButton: {
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#188B8B",
    alignItems: "center",
    marginBottom: 14,
  },
  addButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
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
  formInputMulti: { minHeight: 90, textAlignVertical: "top" },
  choiceRow: { flexDirection: "row", flexWrap: "wrap" },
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
  choiceChipActive: { backgroundColor: "#E7F4F4", borderColor: "#188B8B" },
  choiceText: { color: "#718391", fontSize: 13, fontWeight: "600" },
  choiceTextActive: { color: "#147D8C" },
  card: {
    padding: 14,
    marginBottom: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  cardInfo: { flex: 1 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#E7F4F4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: { fontSize: 16, fontWeight: "700", color: "#147D8C" },
  badge: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  docIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  docEmoji: { fontSize: 20 },
  docTitle: { color: "#17324D", fontSize: 15, fontWeight: "700" },
  docMeta: { color: "#718391", fontSize: 12, marginTop: 3 },
  docCount: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  chevron: { color: "#8A9AA8", fontSize: 16, marginLeft: 8 },
  details: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5EDF2",
  },
  detailText: { color: "#718391", fontSize: 13, lineHeight: 19 },
  deleteButton: {
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FDECEA",
    alignItems: "center",
  },
  deleteButtonText: { color: "#C0392B", fontSize: 13, fontWeight: "700" },
  dangerButton: {
    marginTop: 8,
    marginBottom: 24,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#FDECEA",
    alignItems: "center",
  },
  dangerButtonText: { color: "#C0392B", fontSize: 14, fontWeight: "700" },
  actionsRow: { flexDirection: "row", marginTop: 16 },
  actionPrimary: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#188B8B",
    alignItems: "center",
  },
  actionPrimaryRight: { marginLeft: 8 },
  actionPrimaryText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actionSecondary: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#E7F4F4",
    alignItems: "center",
  },
  actionSecondaryText: { color: "#147D8C", fontSize: 13, fontWeight: "700" },
  actionDisabled: { backgroundColor: "#A9C9C9" },
  emptyMessage: { color: "#718391", fontSize: 14, paddingVertical: 12 },
});