import { useEffect, useState } from "react";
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
import AsyncStorage from "@react-native-async-storage/async-storage";

const CLE_CONVERSATIONS = "conversationsMedecinSophieMartin";
const CLE_CONVERSATIONS_SUPPRIMEES = "conversationsMedecinSophieMartinSupprimees";

type Message = {
  id: string;
  texte: string;
  heure: string;
  envoyeParMoi: boolean; // true = envoyé par Dr. Martin
  dateCreation: number;
};

type Patient = {
  id: string;
  nom: string;
  info: string; // ex: "58 ans · Hypertension"
};

type Conversation = Patient & {
  messages: Message[];
};

const PATIENTS: Patient[] = [
  { id: "1", nom: "Jean Dupont", info: "62 ans · Hypertension" },
  { id: "2", nom: "Marie Lefèvre", info: "54 ans · Arythmie" },
  { id: "3", nom: "Lucas Moreau", info: "47 ans · Post-infarctus" },
  { id: "4", nom: "Amina Benali", info: "68 ans · Insuffisance cardiaque" },
  { id: "5", nom: "Paul Girard", info: "59 ans · Suivi pacemaker" },
];

function obtenirInitiales(nom: string) {
  return nom
    .split(" ")
    .map((mot) => mot[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function creerConversationsInitiales(): Conversation[] {
  const maintenant = Date.now();

  return [
    {
      ...PATIENTS[0],
      messages: [
        {
          id: "initial-1",
          texte: "Bonjour, comment vous sentez-vous aujourd’hui ?",
          heure: "09:30",
          envoyeParMoi: true,
          dateCreation: maintenant - 3 * 60 * 60 * 1000,
        },
        {
          id: "initial-2",
          texte: "Bonjour Docteure, j’aimerais vous poser une question.",
          heure: "09:32",
          envoyeParMoi: false,
          dateCreation: maintenant - 2 * 60 * 60 * 1000,
        },
      ],
    },
    {
      ...PATIENTS[1],
      messages: [
        {
          id: "initial-3",
          texte: "Vos derniers résultats d’ECG sont rassurants.",
          heure: "Hier",
          envoyeParMoi: true,
          dateCreation: maintenant - 24 * 60 * 60 * 1000,
        },
      ],
    },
    {
      ...PATIENTS[3],
      messages: [
        {
          id: "initial-4",
          texte: "J’ai pris du poids cette semaine, dois-je m’inquiéter ?",
          heure: "08:45",
          envoyeParMoi: false,
          dateCreation: maintenant - 5 * 60 * 60 * 1000,
        },
      ],
    },
  ];
}

// Une réponse est attendue si le dernier message vient du patient
function doitRepondre(conversation: Conversation) {
  const dernier = conversation.messages[conversation.messages.length - 1];
  return !!dernier && !dernier.envoyeParMoi;
}

export default function MessagerieScreen() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsSupprimees, setConversationsSupprimees] = useState<
    Conversation[]
  >([]);
  const [donneesChargees, setDonneesChargees] = useState(false);
  const [patientSelectionneId, setPatientSelectionneId] = useState<
    string | null
  >(null);
  const [recherche, setRecherche] = useState("");
  const [texte, setTexte] = useState("");

  useEffect(() => {
    const chargerConversations = async () => {
      try {
        const [sauvegarde, sauvegardeCorbeille] = await Promise.all([
          AsyncStorage.getItem(CLE_CONVERSATIONS),
          AsyncStorage.getItem(CLE_CONVERSATIONS_SUPPRIMEES),
        ]);

        if (sauvegarde) {
          const donnees: unknown = JSON.parse(sauvegarde);
          setConversations(
            Array.isArray(donnees)
              ? (donnees as Conversation[])
              : creerConversationsInitiales()
          );
        } else {
          setConversations(creerConversationsInitiales());
        }

        if (sauvegardeCorbeille) {
          const donneesCorbeille: unknown = JSON.parse(sauvegardeCorbeille);
          setConversationsSupprimees(
            Array.isArray(donneesCorbeille)
              ? (donneesCorbeille as Conversation[])
              : []
          );
        } else {
          setConversationsSupprimees([]);
        }
      } catch (error) {
        console.error("Erreur de chargement des conversations :", error);
        setConversations(creerConversationsInitiales());
        setConversationsSupprimees([]);
      } finally {
        setDonneesChargees(true);
      }
    };

    chargerConversations();
  }, []);

  useEffect(() => {
    if (!donneesChargees) return;

    Promise.all([
      AsyncStorage.setItem(CLE_CONVERSATIONS, JSON.stringify(conversations)),
      AsyncStorage.setItem(
        CLE_CONVERSATIONS_SUPPRIMEES,
        JSON.stringify(conversationsSupprimees)
      ),
    ]).catch((error) => {
      console.error("Erreur de sauvegarde des conversations :", error);
    });
  }, [conversations, conversationsSupprimees, donneesChargees]);

  const patientSelectionne = conversations.find(
    (conversation) => conversation.id === patientSelectionneId
  );

  const terme = recherche.trim().toLowerCase();

  const patientsFiltres = PATIENTS.filter((patient) =>
    `${patient.nom} ${patient.info}`.toLowerCase().includes(terme)
  );

  const conversationsFiltrees = conversations.filter((conversation) =>
    `${conversation.nom} ${conversation.info}`.toLowerCase().includes(terme)
  );

  const ouvrirConversation = (patient: Patient) => {
    const conversationExiste = conversations.some(
      (conversation) => conversation.id === patient.id
    );

    if (!conversationExiste) {
      // Si le patient est dans la corbeille, on le restaure avec son historique
      const dansCorbeille = conversationsSupprimees.find(
        (conversation) => conversation.id === patient.id
      );

      if (dansCorbeille) {
        setConversations((liste) => [...liste, dansCorbeille]);
        setConversationsSupprimees((liste) =>
          liste.filter((item) => item.id !== patient.id)
        );
      } else {
        setConversations((liste) => [...liste, { ...patient, messages: [] }]);
      }
    }

    setPatientSelectionneId(patient.id);
    setRecherche("");
  };

  const supprimerConversation = (conversation: Conversation) => {
    Alert.alert(
      "Mettre dans la corbeille",
      `La conversation avec ${conversation.nom} pourra être restaurée plus tard.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            setConversations((liste) =>
              liste.filter((item) => item.id !== conversation.id)
            );

            setConversationsSupprimees((liste) => {
              const sansDoublon = liste.filter(
                (item) => item.id !== conversation.id
              );
              return [...sansDoublon, conversation];
            });

            if (patientSelectionneId === conversation.id) {
              setPatientSelectionneId(null);
            }
          },
        },
      ]
    );
  };

  const restaurerConversation = (conversation: Conversation) => {
    setConversations((liste) => {
      const existeDeja = liste.some((item) => item.id === conversation.id);
      return existeDeja ? liste : [...liste, conversation];
    });

    setConversationsSupprimees((liste) =>
      liste.filter((item) => item.id !== conversation.id)
    );
  };

  const envoyerMessage = () => {
    const messageNettoye = texte.trim();

    if (!messageNettoye || !patientSelectionne) return;

    const dateEnvoi = new Date();

    const nouveauMessage: Message = {
      id: `${dateEnvoi.getTime()}`,
      texte: messageNettoye,
      heure: dateEnvoi.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      envoyeParMoi: true,
      dateCreation: dateEnvoi.getTime(),
    };

    setConversations((liste) =>
      liste.map((conversation) =>
        conversation.id === patientSelectionne.id
          ? {
              ...conversation,
              messages: [...conversation.messages, nouveauMessage],
            }
          : conversation
      )
    );

    setTexte("");
  };

  if (!donneesChargees) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.emptyMessage}>Chargement des conversations…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      {patientSelectionne ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => setPatientSelectionneId(null)}
              style={styles.backButton}
            >
              <Text style={styles.backText}>‹ Messages</Text>
            </TouchableOpacity>

            <View style={styles.doctorInfo}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {obtenirInitiales(patientSelectionne.nom)}
                </Text>
              </View>

              <View>
                <Text style={styles.doctorName}>{patientSelectionne.nom}</Text>
                <Text style={styles.specialty}>{patientSelectionne.info}</Text>
              </View>
            </View>
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
          >
            {patientSelectionne.messages.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Envoyez un premier message à ce patient.
              </Text>
            ) : (
              patientSelectionne.messages.map((message) => (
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
                !texte.trim() && styles.sendButtonDisabled,
              ]}
              onPress={envoyerMessage}
              disabled={!texte.trim()}
              accessibilityLabel="Envoyer le message"
            >
              <Text style={styles.sendButtonText}>➤</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.flex}>
          <View style={styles.listHeader}>
            <Text style={styles.eyebrow}>ESPACE MÉDECIN</Text>
            <Text style={styles.title}>Messagerie</Text>
            <Text style={styles.subtitle}>Dr. Sophie Martin · Cardiologue</Text>

            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher un patient"
              placeholderTextColor="#8A9AA8"
              value={recherche}
              onChangeText={setRecherche}
              autoCapitalize="none"
            />
          </View>

          <ScrollView contentContainerStyle={styles.listContent}>
            {terme.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Patients</Text>

                {patientsFiltres.length === 0 ? (
                  <Text style={styles.emptyMessage}>Aucun patient trouvé.</Text>
                ) : (
                  patientsFiltres.map((patient) => (
                    <TouchableOpacity
                      key={patient.id}
                      style={styles.doctorCard}
                      onPress={() => ouvrirConversation(patient)}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(patient.nom)}
                        </Text>
                      </View>

                      <View style={styles.conversationInfo}>
                        <Text style={styles.doctorName}>{patient.nom}</Text>
                        <Text style={styles.specialty}>{patient.info}</Text>
                      </View>

                      <Text style={styles.chevron}>›</Text>
                    </TouchableOpacity>
                  ))
                )}
              </>
            )}

            <Text style={styles.sectionTitle}>Mes conversations</Text>

            {conversationsFiltrees.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Aucune conversation pour le moment.
              </Text>
            ) : (
              conversationsFiltrees.map((conversation) => {
                const dernierMessage =
                  conversation.messages[conversation.messages.length - 1];

                return (
                  <View key={conversation.id} style={styles.doctorCard}>
                    <TouchableOpacity
                      style={styles.conversationTouchable}
                      onPress={() => ouvrirConversation(conversation)}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(conversation.nom)}
                        </Text>
                      </View>

                      <View style={styles.conversationInfo}>
                        <Text style={styles.doctorName}>{conversation.nom}</Text>
                        <Text style={styles.specialty}>{conversation.info}</Text>
                        <Text style={styles.preview} numberOfLines={1}>
                          {dernierMessage
                            ? `${dernierMessage.envoyeParMoi ? "Vous : " : ""}${dernierMessage.texte}`
                            : "Aucun message"}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {doitRepondre(conversation) && (
                      <View
                        style={styles.unreadDot}
                        accessibilityLabel="Une réponse est attendue"
                      />
                    )}

                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => supprimerConversation(conversation)}
                      accessibilityLabel={`Supprimer la conversation avec ${conversation.nom}`}
                    >
                      <Text style={styles.deleteText}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}

            <Text style={styles.sectionTitle}>Conversations supprimées</Text>

            {conversationsSupprimees.length === 0 ? (
              <Text style={styles.emptyMessage}>
                Aucune conversation dans la corbeille.
              </Text>
            ) : (
              conversationsSupprimees.map((conversation) => (
                <View
                  key={`deleted-${conversation.id}`}
                  style={styles.doctorCard}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {obtenirInitiales(conversation.nom)}
                    </Text>
                  </View>

                  <View style={styles.conversationInfo}>
                    <Text style={styles.doctorName}>{conversation.nom}</Text>
                    <Text style={styles.specialty}>{conversation.info}</Text>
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
  safeArea: { flex: 1, backgroundColor: "#F4F8FB" },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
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
  },
  subtitle: {
    color: "#718391",
    fontSize: 13,
    marginTop: 4,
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
  listContent: { padding: 16 },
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
  avatarText: { fontSize: 16, fontWeight: "700", color: "#147D8C" },
  conversationInfo: { flex: 1 },
  doctorInfo: { flexDirection: "row", alignItems: "center" },
  doctorName: { color: "#17324D", fontSize: 14, fontWeight: "700" },
  specialty: { color: "#188B8B", fontSize: 13, marginTop: 3 },
  preview: { color: "#718391", fontSize: 12, marginTop: 5 },
  chevron: { color: "#8A9AA8", fontSize: 25, marginLeft: 8 },
  unreadDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#168BFF",
    marginHorizontal: 10,
  },
  deleteButton: { padding: 8, marginLeft: 2 },
  deleteText: { fontSize: 17 },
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
  backButton: { alignSelf: "flex-start", marginBottom: 14 },
  backText: { color: "#188B8B", fontSize: 15, fontWeight: "600" },
  messagesContent: { padding: 18, flexGrow: 1 },
  messageRow: { width: "100%", marginBottom: 12 },
  myMessageRow: { alignItems: "flex-end" },
  doctorMessageRow: { alignItems: "flex-start" },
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
  messageText: { color: "#17324D", fontSize: 15, lineHeight: 21 },
  myMessageText: { color: "#FFFFFF" },
  messageTime: {
    color: "#8796A2",
    fontSize: 10,
    marginTop: 5,
    alignSelf: "flex-end",
  },
  myMessageTime: { color: "#D5EEEE" },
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
  sendButtonDisabled: { backgroundColor: "#A9C9C9" },
  sendButtonText: { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  emptyMessage: {
    color: "#718391",
    fontSize: 14,
    paddingVertical: 12,
  },
});