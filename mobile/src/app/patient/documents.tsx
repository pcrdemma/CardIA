import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { decode } from "base64-arraybuffer";
import { supabase } from "../../lib/supabase";

const BUCKET = "documents";

type Medecin = {
  id: string;
  full_name: string | null;
};

type StorageItem = {
  name: string;
  id?: string | null;
  metadata?: {
    mimetype?: string;
    size?: number;
  } | null;
};

export default function DocumentsScreen() {
  const [userId, setUserId] = useState<string | null>(null);
  const [medecins, setMedecins] = useState<Medecin[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [items, setItems] = useState<StorageItem[]>([]);
  const [folderName, setFolderName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadItems = useCallback(
    async (uid: string, folder: string | null) => {
      setLoading(true);

      const path = folder ? `${uid}/${folder}` : uid;
      const { data, error } = await supabase.storage.from(BUCKET).list(path, {
        limit: 100,
        sortBy: { column: "name", order: "asc" },
      });

      if (error) {
        console.error("Erreur de chargement des documents :", error.message);
        Alert.alert("Erreur", error.message);
        setItems([]);
      } else {
        setItems((data ?? []).filter((item) => item.name !== ".keep"));
      }

      setLoading(false);
    },
    []
  );

  const loadMedecins = useCallback(async () => {
    setMedecins([
      {
        id: "da64311e-1503-4264-aa00-1c6fce518b86",
        full_name: "Dr House - Médecin généraliste",
      },
      {
        id: "ec21ae8c-5bbf-4097-9e14-941a704cc69c",
        full_name: "Dr Grey - Dermatologue",
      },
      {
        id: "a1ee1949-ecd0-4467-9260-81e1575eed31",
        full_name: "Dr Maboul - Cardiologue",
      },
    ]);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        setLoading(false);
        Alert.alert(
          "Connexion requise",
          "Connecte-toi pour accéder à tes documents."
        );
        return;
      }

      const uid = data.user.id;
      setUserId(uid);

      await loadMedecins();

      if (!active) return;

      await loadItems(uid, null);
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [loadItems, loadMedecins]);

  function openFolder(folder: string) {
    if (!userId) return;

    const nextFolder = currentFolder
      ? `${currentFolder}/${folder}`
      : folder;

    setCurrentFolder(nextFolder);
    void loadItems(userId, nextFolder);
  }

  function goBack() {
    if (!userId || !currentFolder) return;

    // Depuis le dossier d’un médecin, le bouton Retour revient
    // à la liste des médecins plutôt qu’au dossier technique "medecins".
    if (currentFolder.startsWith("medecins/")) {
      setCurrentFolder(null);
      void loadItems(userId, null);
      return;
    }

    const parts = currentFolder.split("/");
    parts.pop();

    const parentFolder = parts.length > 0 ? parts.join("/") : null;
    setCurrentFolder(parentFolder);
    void loadItems(userId, parentFolder);
  }

  async function ouvrirDossierMedecin(medecin: Medecin) {
    if (!userId) return;

    const folder = `medecins/${medecin.id}`;
    setCurrentFolder(folder);

    // Un fichier .keep permet de conserver le dossier vide dans Storage.
    const keepPath = `${userId}/${folder}/.keep`;
    const { error } = await supabase.storage.from(BUCKET).upload(
      keepPath,
      new Uint8Array(),
      {
        contentType: "application/octet-stream",
        upsert: true,
      }
    );

    if (error) {
      Alert.alert("Erreur", error.message);
      return;
    }

    await loadItems(userId, folder);
  }

  async function createPersonalFolder() {
    if (!userId || !currentFolder?.startsWith("personnel")) {
      Alert.alert(
        "Action non disponible",
        "Ouvre d’abord le dossier Personnel."
      );
      return;
    }

    const safeName = folderName
      .trim()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replace(/\s+/g, "-");

    if (!safeName) {
      Alert.alert("Nom requis", "Saisis un nom pour le sous-dossier.");
      return;
    }

    setBusy(true);

    const path = `${userId}/${currentFolder}/${safeName}/.keep`;
    const { error } = await supabase.storage.from(BUCKET).upload(
      path,
      new Uint8Array(),
      {
        contentType: "application/octet-stream",
        upsert: false,
      }
    );

    setBusy(false);

    if (error) {
      Alert.alert("Erreur", error.message);
      return;
    }

    setFolderName("");
    await loadItems(userId, currentFolder);
  }

  async function uploadDocument() {
    if (!userId || !currentFolder) {
      Alert.alert(
        "Choisis un dossier",
        "Ouvre d’abord le dossier d’un médecin ou le dossier Personnel."
      );
      return;
    }

    const result = await DocumentPicker.getDocumentAsync({
      type: [
        "application/pdf",
        "image/*",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled) return;

    const file = result.assets[0];
    if (!file) return;

    setBusy(true);

    try {
      const base64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const arrayBuffer = decode(base64);
      const safeName = file.name.replace(/[^\p{L}\p{N}._-]/gu, "_");
      const storagePath = `${userId}/${currentFolder}/${Date.now()}-${safeName}`;

      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, arrayBuffer, {
          contentType: file.mimeType ?? "application/octet-stream",
          upsert: false,
        });

      if (error) throw error;

      await loadItems(userId, currentFolder);
      Alert.alert("Terminé", "Le document a été ajouté.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Une erreur est survenue.";

      Alert.alert("Erreur d’envoi", message);
    } finally {
      setBusy(false);
    }
  }

  async function openDocument(fileName: string) {
    if (!userId || !currentFolder) return;

    const path = `${userId}/${currentFolder}/${fileName}`;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 60);

    if (error || !data?.signedUrl) {
      Alert.alert(
        "Erreur",
        error?.message ?? "Impossible d’ouvrir le document."
      );
      return;
    }

    try {
      await Linking.openURL(data.signedUrl);
    } catch {
      Alert.alert("Erreur", "Impossible d’ouvrir ce document sur cet appareil.");
    }
  }

  function confirmDelete(fileName: string) {
    if (!userId || !currentFolder) return;

    Alert.alert("Supprimer le document ?", fileName, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          const path = `${userId}/${currentFolder}/${fileName}`;
          const { error } = await supabase.storage
            .from(BUCKET)
            .remove([path]);

          if (error) {
            Alert.alert("Erreur", error.message);
            return;
          }

          await loadItems(userId, currentFolder);
        },
      },
    ]);
  }

  const atRoot = currentFolder === null;
  const isPersonnel = currentFolder?.startsWith("personnel") ?? false;

  const currentFolderLabel =
    currentFolder
      ?.split("/")
      .filter(Boolean)
      .at(-1)
      ?.replace(/-/g, " ") ?? "";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Text style={styles.headerEmoji}>📄</Text>
          </View>

          <Text style={styles.eyebrow}>ESPACE PATIENT</Text>
          <Text style={styles.title}>Mes documents</Text>
          <Text style={styles.subtitle}>
            Retrouve tes documents médicaux dans un espace privé et organisé.
          </Text>
        </View>

        {!atRoot && (
          <TouchableOpacity
            style={styles.backButton}
            onPress={goBack}
            activeOpacity={0.75}
          >
            <Text style={styles.backArrow}>‹</Text>
            <Text style={styles.backText}>Retour aux dossiers</Text>
          </TouchableOpacity>
        )}

        {atRoot ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Mes dossiers</Text>
            <Text style={styles.sectionSubtitle}>
              Choisis un médecin pour consulter ses documents, ou ouvre ton
              dossier personnel.
            </Text>

            {loading ? (
              <ActivityIndicator
                style={styles.loader}
                size="large"
                color="#188B8B"
              />
            ) : (
              <View style={styles.folderList}>
                {medecins.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>Aucun médecin trouvé</Text>
                    <Text style={styles.emptyText}>
                      Les dossiers des médecins apparaîtront ici lorsqu’ils
                      seront enregistrés dans les profils.
                    </Text>
                  </View>
                ) : (
                  medecins.map((medecin) => (
                    <TouchableOpacity
                      key={medecin.id}
                      style={styles.folderCard}
                      onPress={() => void ouvrirDossierMedecin(medecin)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.folderIconBox}>
                        <Text style={styles.folderIcon}>🩺</Text>
                      </View>

                      <View style={styles.folderInfo}>
                        <Text style={styles.folderName}>
                          {medecin.full_name?.trim() || "Médecin"}
                        </Text>
                        <Text style={styles.folderDescription}>
                          Documents associés à ce médecin
                        </Text>
                      </View>

                      <Text style={styles.arrow}>›</Text>
                    </TouchableOpacity>
                  ))
                )}

                <TouchableOpacity
                  style={styles.folderCard}
                  onPress={() => openFolder("personnel")}
                  activeOpacity={0.8}
                >
                  <View style={styles.folderIconBox}>
                    <Text style={styles.folderIcon}>📁</Text>
                  </View>

                  <View style={styles.folderInfo}>
                    <Text style={styles.folderName}>Personnel</Text>
                    <Text style={styles.folderDescription}>
                      Tes autres documents médicaux
                    </Text>
                  </View>

                  <Text style={styles.arrow}>›</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.folderHeading}>
              <View style={styles.folderHeadingIcon}>
                <Text style={styles.folderHeadingEmoji}>📁</Text>
              </View>

              <View>
                <Text style={styles.sectionTitle}>{currentFolderLabel}</Text>
                <Text style={styles.sectionSubtitle}>
                  {items.length} élément{items.length > 1 ? "s" : ""}
                </Text>
              </View>
            </View>

            {isPersonnel && (
              <View style={styles.createCard}>
                <Text style={styles.createTitle}>Créer un sous-dossier</Text>
                <Text style={styles.createDescription}>
                  Organise tes documents personnels par catégorie.
                </Text>

                <View style={styles.createRow}>
                  <TextInput
                    style={styles.input}
                    placeholder="Nom du dossier"
                    placeholderTextColor="#91A0AD"
                    value={folderName}
                    onChangeText={setFolderName}
                    autoCapitalize="sentences"
                  />

                  <TouchableOpacity
                    style={[styles.smallButton, busy && styles.buttonDisabled]}
                    onPress={() => void createPersonalFolder()}
                    disabled={busy}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.smallButtonText}>Créer</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={[styles.uploadButton, busy && styles.buttonDisabled]}
              onPress={() => void uploadDocument()}
              disabled={busy}
              activeOpacity={0.85}
            >
              <Text style={styles.uploadPlus}>＋</Text>
              <Text style={styles.uploadButtonText}>Ajouter un document</Text>
            </TouchableOpacity>

            <Text style={styles.listTitle}>Contenu du dossier</Text>

            {loading ? (
              <ActivityIndicator
                style={styles.loader}
                size="large"
                color="#188B8B"
              />
            ) : items.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>📂</Text>
                <Text style={styles.emptyTitle}>Ce dossier est vide</Text>
                <Text style={styles.emptyText}>
                  Les documents que tu ajouteras apparaîtront ici.
                </Text>
              </View>
            ) : (
              <View style={styles.fileList}>
                {items.map((item) => {
                  const isFolder = !item.id && !item.metadata;

                  return (
                    <View key={item.id ?? item.name} style={styles.fileCard}>
                      <TouchableOpacity
                        style={styles.fileMain}
                        activeOpacity={0.75}
                        onPress={() =>
                          isFolder
                            ? openFolder(item.name)
                            : void openDocument(item.name)
                        }
                      >
                        <View
                          style={[
                            styles.fileIconBox,
                            isFolder && styles.subfolderIconBox,
                          ]}
                        >
                          <Text style={styles.fileIcon}>
                            {isFolder ? "📁" : "📄"}
                          </Text>
                        </View>

                        <View style={styles.fileInfo}>
                          <Text style={styles.fileName} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={styles.fileType}>
                            {isFolder ? "Dossier" : "Document"}
                          </Text>
                        </View>

                        <Text style={styles.fileArrow}>›</Text>
                      </TouchableOpacity>

                      {!isFolder && (
                        <TouchableOpacity
                          style={styles.deleteButton}
                          onPress={() => confirmDelete(item.name)}
                          accessibilityLabel={`Supprimer ${item.name}`}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.deleteText}>Supprimer</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator size="small" color="#FFFFFF" />
          <Text style={styles.busyText}>Opération en cours…</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F4F8FB",
  },
  screen: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 32,
    backgroundColor: "#F4F8FB",
  },
  header: {
    marginBottom: 20,
  },
  headerIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E3F3F3",
    marginBottom: 15,
  },
  headerEmoji: {
    fontSize: 25,
  },
  eyebrow: {
    color: "#188B8B",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 5,
  },
  title: {
    color: "#17324D",
    fontSize: 27,
    fontWeight: "700",
  },
  subtitle: {
    color: "#687786",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 7,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    color: "#17324D",
    fontSize: 19,
    fontWeight: "700",
  },
  sectionSubtitle: {
    color: "#687786",
    fontSize: 13,
    marginTop: 4,
  },
  folderList: {
    gap: 11,
    marginTop: 14,
  },
  folderCard: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  folderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F0F8F8",
  },
  folderIcon: {
    fontSize: 21,
  },
  folderInfo: {
    flex: 1,
    marginLeft: 12,
  },
  folderName: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
  },
  folderDescription: {
    color: "#80909D",
    fontSize: 12,
    marginTop: 4,
  },
  arrow: {
    color: "#188B8B",
    fontSize: 27,
    marginLeft: 8,
  },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    marginTop: -10,
    marginBottom: 17,
    paddingVertical: 5,
    paddingRight: 10,
  },
  backArrow: {
    color: "#147D8C",
    fontSize: 27,
    marginRight: 5,
  },
  backText: {
    color: "#147D8C",
    fontSize: 14,
    fontWeight: "600",
  },
  folderHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 17,
  },
  folderHeadingIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#E3F3F3",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  folderHeadingEmoji: {
    fontSize: 21,
  },
  createCard: {
    padding: 16,
    marginBottom: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  createTitle: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
  },
  createDescription: {
    color: "#687786",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
    marginBottom: 13,
  },
  createRow: {
    flexDirection: "row",
    gap: 9,
  },
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 13,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DCE5EA",
    borderRadius: 10,
    color: "#17324D",
    fontSize: 14,
  },
  smallButton: {
    minWidth: 76,
    paddingHorizontal: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#188B8B",
    borderRadius: 10,
  },
  smallButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  uploadButton: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#188B8B",
    borderRadius: 12,
    marginBottom: 23,
  },
  uploadPlus: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "400",
    marginRight: 8,
    marginTop: -2,
  },
  uploadButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  listTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 11,
  },
  loader: {
    marginTop: 30,
    marginBottom: 20,
  },
  emptyCard: {
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 28,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  emptyIcon: {
    fontSize: 30,
    marginBottom: 10,
  },
  emptyTitle: {
    color: "#17324D",
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    color: "#687786",
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 5,
  },
  fileList: {
    gap: 9,
  },
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12,
    paddingRight: 13,
    paddingVertical: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  fileMain: {
    flex: 1,
    minHeight: 47,
    flexDirection: "row",
    alignItems: "center",
  },
  fileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF5FA",
  },
  subfolderIconBox: {
    backgroundColor: "#EAF6F7",
  },
  fileIcon: {
    fontSize: 19,
  },
  fileInfo: {
    flex: 1,
    marginLeft: 11,
  },
  fileName: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "600",
  },
  fileType: {
    color: "#8A9AA8",
    fontSize: 11,
    marginTop: 3,
  },
  fileArrow: {
    color: "#93A3AF",
    fontSize: 24,
    marginLeft: 7,
  },
  deleteButton: {
    paddingVertical: 9,
    paddingLeft: 9,
  },
  deleteText: {
    color: "#D9534F",
    fontSize: 12,
    fontWeight: "600",
  },
  busy: {
    position: "absolute",
    bottom: 22,
    left: 22,
    right: 22,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#17324D",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  busyText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
});