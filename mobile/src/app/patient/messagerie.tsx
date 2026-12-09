import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";

type Medecin = {
  id: string;
  nom: string;
};

type DossierPatient = {
  id: string;
  doctor_id: string;
};

type Message = {
  id: string;
  texte: string;
  heure: string;
  envoyeParMoi: boolean;
  dateCreation: number;
};

type Conversation = Medecin & {
  conversationId: string;
  patientDossierId: string;
  messages: Message[];
};

type ConversationDb = {
  id: string;
  doctor_id: string;
  patient_id: string;
};

type MessageDb = {
  id: string;
  conversation_id: string;
  sender_role: string;
  texte: string;
  created_at: string;
};

type EtatLocal = {
  supprimees: string[];
  dernieresLectures: Record<string, number>;
};

function obtenirInitiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .map((mot) => mot[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function afficherHeure(dateTexte: string): string {
  const date = new Date(dateTexte);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function nomEstMedecinAttendu(nom: string): boolean {
  const nomNormalise = nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  return (
    nomNormalise.includes("house") ||
    nomNormalise.includes("grey") ||
    nomNormalise.includes("maboul")
  );
}

function obtenirSpecialite(nom: string): string {
  const nomNormalise = nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (nomNormalise.includes("grey")) return "Dermatologue";
  if (nomNormalise.includes("maboul")) return "Cardiologue";
  if (nomNormalise.includes("house")) return "Généraliste";

  return "Médecin";
}

function convertirMessage(message: MessageDb): Message {
  return {
    id: message.id,
    texte: message.texte,
    heure: afficherHeure(message.created_at),
    envoyeParMoi: message.sender_role === "patient",
    dateCreation: new Date(message.created_at).getTime(),
  };
}

function dernierMessageMedecin(
  conversation: Conversation
): Message | undefined {
  return [...conversation.messages]
    .reverse()
    .find((message) => !message.envoyeParMoi);
}

export default function MessagerieScreen() {
  const [patientUserId, setPatientUserId] = useState<string | null>(null);
  const [dossiersPatient, setDossiersPatient] = useState<DossierPatient[]>([]);
  const [medecins, setMedecins] = useState<Medecin[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsSupprimees, setConversationsSupprimees] = useState<
    Conversation[]
  >([]);
  const [dernieresLectures, setDernieresLectures] = useState<
    Record<string, number>
  >({});
  const [medecinSelectionneId, setMedecinSelectionneId] = useState<
    string | null
  >(null);
  const [recherche, setRecherche] = useState("");
  const [texte, setTexte] = useState("");
  const [chargement, setChargement] = useState(true);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const cleEtatLocal = useCallback(
    (userId: string) => `messageriePatientEtat_${userId}`,
    []
  );

  const enregistrerEtatLocal = useCallback(
    async (
      userId: string,
      supprimees: string[],
      lectures: Record<string, number>
    ) => {
      const etat: EtatLocal = {
        supprimees,
        dernieresLectures: lectures,
      };

      await AsyncStorage.setItem(
        cleEtatLocal(userId),
        JSON.stringify(etat)
      );
    },
    [cleEtatLocal]
  );

  const chargerDonnees = useCallback(async () => {
    setChargement(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      const utilisateur = authData.user;

      if (!utilisateur) {
        throw new Error("Connecte-toi à ton compte patient.");
      }

      setPatientUserId(utilisateur.id);

      let etatLocal: EtatLocal = {
        supprimees: [],
        dernieresLectures: {},
      };

      try {
        const sauvegarde = await AsyncStorage.getItem(
          cleEtatLocal(utilisateur.id)
        );

        if (sauvegarde) {
          const contenu: unknown = JSON.parse(sauvegarde);

          if (contenu && typeof contenu === "object") {
            const objet = contenu as Partial<EtatLocal>;

            etatLocal = {
              supprimees: Array.isArray(objet.supprimees)
                ? objet.supprimees.filter(
                  (id): id is string => typeof id === "string"
                )
                : [],
              dernieresLectures:
                objet.dernieresLectures &&
                  typeof objet.dernieresLectures === "object"
                  ? objet.dernieresLectures
                  : {},
            };
          }
        }
      } catch (error) {
        console.error("Erreur de lecture de l’état local :", error);
      }

      setDernieresLectures(etatLocal.dernieresLectures);

      const { data: dossiersDb, error: dossiersError } = await supabase
        .from("patients")
        .select("id, doctor_id")
        .eq("patient_user_id", utilisateur.id);

      if (dossiersError) {
        throw dossiersError;
      }

      const dossiers: DossierPatient[] = (dossiersDb ?? []).filter(
        (dossier) =>
          typeof dossier.id === "string" &&
          typeof dossier.doctor_id === "string"
      );

      setDossiersPatient(dossiers);

      if (dossiers.length === 0) {
        setMedecins([]);
        setConversations([]);
        setConversationsSupprimees([]);
        return;
      }

      const { data: profilsDb, error: profilsError } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("role", "medecin")
        .order("full_name", { ascending: true });

      if (profilsError) {
        throw profilsError;
      }

      const medecinsTrouves: Medecin[] = (profilsDb ?? [])
        .filter(
          (profil) =>
            typeof profil.id === "string" &&
            typeof profil.full_name === "string" &&
            profil.full_name.trim().length > 0 &&
            nomEstMedecinAttendu(profil.full_name)
        )
        .map((profil) => ({
          id: profil.id as string,
          nom: (profil.full_name as string).trim(),
        }))
        .filter((medecin) =>
          dossiers.some((dossier) => dossier.doctor_id === medecin.id)
        );

      setMedecins(medecinsTrouves);

      const dossierIds = dossiers.map((dossier) => dossier.id);

      const { data: conversationsDb, error: conversationsError } =
        await supabase
          .from("conversations")
          .select("id, doctor_id, patient_id")
          .in("patient_id", dossierIds);

      if (conversationsError) {
        throw conversationsError;
      }

      const lignes = (conversationsDb ?? []) as ConversationDb[];
      const conversationIds = lignes.map((ligne) => ligne.id);
      let messagesDb: MessageDb[] = [];

      if (conversationIds.length > 0) {
        const { data: messagesResultat, error: messagesError } =
          await supabase
            .from("messages")
            .select("id, conversation_id, sender_role, texte, created_at")
            .in("conversation_id", conversationIds)
            .order("created_at", { ascending: true });

        if (messagesError) {
          throw messagesError;
        }

        messagesDb = (messagesResultat ?? []) as MessageDb[];
      }

      const toutesLesConversations: Conversation[] = lignes.flatMap((ligne) => {
        const medecin = medecinsTrouves.find(
          (item) => item.id === ligne.doctor_id
        );

        if (!medecin) {
          return [];
        }

        return [
          {
            ...medecin,
            conversationId: ligne.id,
            patientDossierId: ligne.patient_id,
            messages: messagesDb
              .filter((message) => message.conversation_id === ligne.id)
              .map(convertirMessage),
          },
        ];
      });

      const idsSupprimes = new Set(etatLocal.supprimees);

      setConversationsSupprimees(
        toutesLesConversations.filter((conversation) =>
          idsSupprimes.has(conversation.conversationId)
        )
      );

      setConversations(
        toutesLesConversations.filter(
          (conversation) => !idsSupprimes.has(conversation.conversationId)
        )
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Une erreur est survenue.";

      console.error("Erreur de chargement de la messagerie :", error);
      Alert.alert("Erreur de messagerie", message);
    } finally {
      setChargement(false);
    }
  }, [cleEtatLocal]);

  useEffect(() => {
    void chargerDonnees();
  }, [chargerDonnees]);

  const medecinSelectionne = conversations.find(
    (conversation) => conversation.id === medecinSelectionneId
  );

  const terme = recherche.trim().toLowerCase();

  const medecinsFiltres = useMemo(
    () =>
      medecins.filter((medecin) =>
        medecin.nom.toLowerCase().includes(terme)
      ),
    [medecins, terme]
  );

  const conversationsFiltrees = useMemo(
    () =>
      conversations.filter((conversation) =>
        conversation.nom.toLowerCase().includes(terme)
      ),
    [conversations, terme]
  );

  const conversationsSupprimeesFiltrees = useMemo(
    () =>
      conversationsSupprimees.filter((conversation) =>
        conversation.nom.toLowerCase().includes(terme)
      ),
    [conversationsSupprimees, terme]
  );

  async function sauvegarderEtat(
    conversationsActives: Conversation[],
    conversationsCorbeille: Conversation[],
    lectures: Record<string, number>
  ) {
    if (!patientUserId) return;

    const idsSupprimes = conversationsCorbeille.map(
      (conversation) => conversation.conversationId
    );

    try {
      await enregistrerEtatLocal(patientUserId, idsSupprimes, lectures);
    } catch (error) {
      console.error("Erreur de sauvegarde de l’état local :", error);
      Alert.alert(
        "Sauvegarde impossible",
        "La conversation reste dans Supabase, mais son état local n’a pas pu être enregistré."
      );
    }

    setConversations(conversationsActives);
    setConversationsSupprimees(conversationsCorbeille);
    setDernieresLectures(lectures);
  }

  async function marquerCommeLue(conversation: Conversation) {
    if (!patientUserId) return;

    const messageMedecin = dernierMessageMedecin(conversation);

    if (!messageMedecin) return;

    const lectures = {
      ...dernieresLectures,
      [conversation.conversationId]: messageMedecin.dateCreation,
    };

    setDernieresLectures(lectures);

    try {
      await enregistrerEtatLocal(
        patientUserId,
        conversationsSupprimees.map((item) => item.conversationId),
        lectures
      );
    } catch (error) {
      console.error("Erreur d’enregistrement de la lecture :", error);
    }
  }

  async function ouvrirConversation(medecin: Medecin) {
    const dossier = dossiersPatient.find(
      (item) => item.doctor_id === medecin.id
    );

    if (!dossier) {
      Alert.alert(
        "Dossier introuvable",
        `Aucun dossier patient n’est associé à ${medecin.nom}.`
      );
      return;
    }

    try {
      const { data: conversationExistante, error: rechercheError } =
        await supabase
          .from("conversations")
          .select("id, doctor_id, patient_id")
          .eq("doctor_id", medecin.id)
          .eq("patient_id", dossier.id)
          .maybeSingle();

      if (rechercheError) {
        throw rechercheError;
      }

      let conversationId: string;

      if (conversationExistante?.id) {
        conversationId = conversationExistante.id;
      } else {
        const { data: nouvelleConversation, error: creationError } =
          await supabase
            .from("conversations")
            .insert({
              doctor_id: medecin.id,
              patient_id: dossier.id,
            })
            .select("id")
            .single();

        if (creationError) {
          throw creationError;
        }

        if (!nouvelleConversation?.id) {
          throw new Error(
            "Supabase n’a pas retourné l’identifiant de la conversation."
          );
        }

        conversationId = nouvelleConversation.id;
      }

      const { data: messagesDb, error: messagesError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_role, texte, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (messagesError) {
        throw messagesError;
      }

      const conversation: Conversation = {
        ...medecin,
        conversationId,
        patientDossierId: dossier.id,
        messages: ((messagesDb ?? []) as MessageDb[]).map(convertirMessage),
      };

      const estDansCorbeille = conversationsSupprimees.some(
        (item) => item.conversationId === conversationId
      );

      if (estDansCorbeille) {
        const corbeilleMiseAJour = conversationsSupprimees.map((item) =>
          item.conversationId === conversationId ? conversation : item
        );

        await sauvegarderEtat(
          conversations,
          corbeilleMiseAJour,
          dernieresLectures
        );

        Alert.alert(
          "Conversation supprimée",
          "Restaure d’abord cette conversation depuis la corbeille pour l’ouvrir."
        );
        return;
      }

      const conversationsMisesAJour = [
        ...conversations.filter(
          (item) => item.conversationId !== conversationId
        ),
        conversation,
      ];

      setConversations(conversationsMisesAJour);
      setMedecinSelectionneId(medecin.id);
      setRecherche("");
      await marquerCommeLue(conversation);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Une erreur est survenue.";

      console.error("Erreur d’ouverture de la conversation :", error);
      Alert.alert("Impossible d’ouvrir les messages", message);
    }
  }

  async function ouvrirConversationExistante(conversation: Conversation) {
    setMedecinSelectionneId(conversation.id);
    setRecherche("");
    await marquerCommeLue(conversation);
  }

  function supprimerConversation(conversation: Conversation) {
    Alert.alert(
      "Mettre dans la corbeille",
      `La conversation avec ${conversation.nom} pourra être restaurée plus tard.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            const actives = conversations.filter(
              (item) => item.conversationId !== conversation.conversationId
            );

            const corbeille = [
              ...conversationsSupprimees.filter(
                (item) => item.conversationId !== conversation.conversationId
              ),
              conversation,
            ];

            void sauvegarderEtat(actives, corbeille, dernieresLectures);

            if (medecinSelectionneId === conversation.id) {
              setMedecinSelectionneId(null);
            }
          },
        },
      ]
    );
  }

  function restaurerConversation(conversation: Conversation) {
    const actives = [
      ...conversations.filter(
        (item) => item.conversationId !== conversation.conversationId
      ),
      conversation,
    ];

    const corbeille = conversationsSupprimees.filter(
      (item) => item.conversationId !== conversation.conversationId
    );

    void sauvegarderEtat(actives, corbeille, dernieresLectures);
  }

  async function envoyerMessage() {
    const texteNettoye = texte.trim();

    if (!texteNettoye || !medecinSelectionne || envoiEnCours) {
      return;
    }

    setEnvoiEnCours(true);

    try {
      const { data, error } = await supabase
        .from("messages")
        .insert({
          conversation_id: medecinSelectionne.conversationId,
          sender_role: "patient",
          texte: texteNettoye,
        })
        .select("id, conversation_id, sender_role, texte, created_at")
        .single();

      if (error) {
        throw error;
      }

      const nouveauMessage = convertirMessage(data as MessageDb);

      setConversations((liste) =>
        liste.map((conversation) =>
          conversation.conversationId === medecinSelectionne.conversationId
            ? {
              ...conversation,
              messages: [...conversation.messages, nouveauMessage],
            }
            : conversation
        )
      );

      setTexte("");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Une erreur est survenue.";

      console.error("Erreur d’envoi du message :", error);
      Alert.alert("Message non envoyé", message);
    } finally {
      setEnvoiEnCours(false);
    }
  }

  if (chargement) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <ActivityIndicator color="#188B8B" />
          <Text style={styles.emptyMessage}>Chargement des messages…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!patientUserId) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.emptyMessage}>
            Connecte-toi à ton compte patient pour utiliser la messagerie.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      {medecinSelectionne ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => setMedecinSelectionneId(null)}
              style={styles.backButton}
            >
              <Text style={styles.backText}>‹ Messages</Text>
            </TouchableOpacity>

            <View style={styles.doctorInfo}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {obtenirInitiales(medecinSelectionne.nom)}
                </Text>
              </View>

              <View>
                <Text style={styles.doctorName}>
                  {medecinSelectionne.nom}
                </Text>
                <Text style={styles.specialty}>
                  {obtenirSpecialite(medecinSelectionne.nom)}
                </Text>
              </View>
            </View>
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
          >
            {medecinSelectionne.messages.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Envoyez un premier message à ce médecin.
              </Text>
            ) : (
              medecinSelectionne.messages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    styles.messageRow,
                    message.envoyeParMoi
                      ? styles.myMessageRow
                      : styles.doctorMessageRow,
                  ]}
                >
                  <View
                    style={[
                      styles.messageBubble,
                      message.envoyeParMoi
                        ? styles.myMessageBubble
                        : styles.doctorMessageBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        message.envoyeParMoi && styles.myMessageText,
                      ]}
                    >
                      {message.texte}
                    </Text>

                    <Text
                      style={[
                        styles.messageTime,
                        message.envoyeParMoi && styles.myMessageTime,
                      ]}
                    >
                      {message.heure}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Écrire un message..."
              placeholderTextColor="#8A9AA8"
              value={texte}
              onChangeText={setTexte}
              multiline
              maxLength={1000}
            />

            <TouchableOpacity
              style={[
                styles.sendButton,
                (!texte.trim() || envoiEnCours) && styles.sendButtonDisabled,
              ]}
              onPress={() => void envoyerMessage()}
              disabled={!texte.trim() || envoiEnCours}
              accessibilityLabel="Envoyer le message"
            >
              {envoiEnCours ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.sendButtonText}>➤</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.flex}>
          <View style={styles.listHeader}>
            <Text style={styles.eyebrow}>ESPACE PATIENT</Text>
            <Text style={styles.title}>Messagerie</Text>

            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher un médecin"
              placeholderTextColor="#8A9AA8"
              value={recherche}
              onChangeText={setRecherche}
              autoCapitalize="none"
            />
          </View>

          <ScrollView contentContainerStyle={styles.listContent}>

            <Text style={styles.sectionTitle}>Mes conversations</Text>

            {conversationsFiltrees.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Aucune conversation pour le moment. Choisis un médecin pour
                commencer.
              </Text>
            ) : (
              conversationsFiltrees.map((conversation) => {
                const dernierMessage =
                  conversation.messages[conversation.messages.length - 1];
                const messageMedecin =
                  dernierMessageMedecin(conversation);

                const nonLue =
                  !!messageMedecin &&
                  messageMedecin.dateCreation >
                  (dernieresLectures[conversation.conversationId] ?? 0);

                return (
                  <View
                    key={conversation.conversationId}
                    style={styles.doctorCard}
                  >
                    <TouchableOpacity
                      style={styles.conversationTouchable}
                      onPress={() =>
                        void ouvrirConversationExistante(conversation)
                      }
                      activeOpacity={0.75}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(conversation.nom)}
                        </Text>
                      </View>

                      <View style={styles.conversationInfo}>
                        <Text style={styles.doctorName}>
                          {conversation.nom}
                        </Text>
                        <Text style={styles.specialty}>
                          {obtenirSpecialite(conversation.nom)}
                        </Text>
                        <Text style={styles.preview} numberOfLines={1}>
                          {dernierMessage
                            ? `${dernierMessage.envoyeParMoi ? "Vous : " : ""}${dernierMessage.texte}`
                            : "Aucun message"}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {nonLue && (
                      <View
                        style={styles.unreadDot}
                        accessibilityLabel="Nouveau message du médecin"
                      />
                    )}

                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => supprimerConversation(conversation)}
                      accessibilityLabel={`Mettre dans la corbeille la conversation avec ${conversation.nom}`}
                    >
                      <Text style={styles.deleteText}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}

            <Text style={styles.sectionTitle}>Conversations supprimées</Text>

            {conversationsSupprimeesFiltrees.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Aucune conversation dans la corbeille.
              </Text>
            ) : (
              conversationsSupprimeesFiltrees.map((conversation) => (
                <View
                  key={`deleted-${conversation.conversationId}`}
                  style={styles.doctorCard}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {obtenirInitiales(conversation.nom)}
                    </Text>
                  </View>

                  <View style={styles.conversationInfo}>
                    <Text style={styles.doctorName}>{conversation.nom}</Text>
                    <Text style={styles.specialty}>
                      {obtenirSpecialite(conversation.nom)}
                    </Text>
                    <Text style={styles.preview}>
                      {conversation.messages.length} message(s)
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.restoreButton}
                    onPress={() => restaurerConversation(conversation)}
                    accessibilityLabel={`Restaurer la conversation avec ${conversation.nom}`}
                  >
                    <Text style={styles.restoreButtonText}>Restaurer</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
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
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  listHeader: {
    padding: 22,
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
    marginBottom: 16,
  },
  searchInput: {
    height: 46,
    backgroundColor: "#F4F8FB",
    borderRadius: 12,
    paddingHorizontal: 14,
    color: "#17324D",
    fontSize: 14,
  },
  listContent: {
    padding: 16,
  },
  sectionTitle: {
    color: "#17324D",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 8,
    marginBottom: 10,
  },
  doctorCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  conversationTouchable: {
    flex: 1,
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
  conversationInfo: {
    flex: 1,
  },
  doctorInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  doctorName: {
    color: "#17324D",
    fontSize: 14,
    fontWeight: "700",
  },
  specialty: {
    color: "#188B8B",
    fontSize: 13,
    marginTop: 3,
  },
  preview: {
    color: "#718391",
    fontSize: 12,
    marginTop: 5,
  },
  chevron: {
    color: "#8A9AA8",
    fontSize: 25,
    marginLeft: 8,
  },
  unreadDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#168BFF",
    marginHorizontal: 10,
  },
  deleteButton: {
    padding: 8,
    marginLeft: 2,
  },
  deleteText: {
    fontSize: 17,
  },
  restoreButton: {
    backgroundColor: "#E7F4F4",
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 9,
    marginLeft: 8,
  },
  restoreButtonText: {
    color: "#147D8C",
    fontSize: 12,
    fontWeight: "700",
  },
  header: {
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5EDF2",
  },
  backButton: {
    alignSelf: "flex-start",
    marginBottom: 14,
  },
  backText: {
    color: "#188B8B",
    fontSize: 15,
    fontWeight: "600",
  },
  messagesContent: {
    padding: 18,
    flexGrow: 1,
  },
  messageRow: {
    width: "100%",
    marginBottom: 12,
  },
  myMessageRow: {
    alignItems: "flex-end",
  },
  doctorMessageRow: {
    alignItems: "flex-start",
  },
  messageBubble: {
    maxWidth: "82%",
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 8,
    borderRadius: 17,
  },
  myMessageBubble: {
    backgroundColor: "#188B8B",
    borderBottomRightRadius: 5,
  },
  doctorMessageBubble: {
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    borderColor: "#E6EDF2",
  },
  messageText: {
    color: "#17324D",
    fontSize: 15,
    lineHeight: 21,
  },
  myMessageText: {
    color: "#FFFFFF",
  },
  messageTime: {
    color: "#8796A2",
    fontSize: 10,
    marginTop: 5,
    alignSelf: "flex-end",
  },
  myMessageTime: {
    color: "#D5EEEE",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 10,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5EDF2",
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 44,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#F4F8FB",
    borderRadius: 22,
    color: "#17324D",
    fontSize: 15,
  },
  sendButton: {
    width: 44,
    height: 44,
    marginLeft: 9,
    borderRadius: 22,
    backgroundColor: "#188B8B",
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    backgroundColor: "#A9C9C9",
  },
  sendButtonText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },
  emptyMessage: {
    color: "#718391",
    fontSize: 14,
    paddingVertical: 12,
    lineHeight: 21,
  },
});