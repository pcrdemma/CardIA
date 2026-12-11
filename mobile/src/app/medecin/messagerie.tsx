import { useEffect, useMemo, useState } from "react";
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
import { supabase } from "../../lib/supabase";
import {
  Patient as PatientDossier,
  usePatients,
} from "../../data/patientsStore";

type Patient = {
  id: string;
  nom: string;
  info: string;
};

type Message = {
  id: string;
  texte: string;
  heure: string;
  envoyeParMoi: boolean;
  dateCreation: number;
};

type Conversation = {
  id: string;
  patientId: string;
  nom: string;
  info: string;
  messages: Message[];
};

function obtenirInitiales(nom: string) {
  return nom
    .split(" ")
    .map((mot) => mot[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function convertirPatient(patient: PatientDossier): Patient {
  const details = [
    patient.age ? `${patient.age} ans` : null,
    patient.pathologie || null,
  ].filter(Boolean);

  return {
    id: patient.id,
    nom: patient.nom,
    info: details.join(" · ") || "Informations non renseignées",
  };
}

function formaterHeure(dateTexte: string) {
  const date = new Date(dateTexte);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MessagerieScreen() {
  const {
    patients: patientsDossier,
    chargement: chargementPatients,
    erreur: erreurPatients,
  } = usePatients();

  const patients = useMemo(
    () => patientsDossier.map(convertirPatient),
    [patientsDossier]
  );

  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [chargementCompte, setChargementCompte] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [donneesChargees, setDonneesChargees] = useState(false);
  const [erreurChargement, setErreurChargement] = useState("");
  const [patientSelectionneId, setPatientSelectionneId] = useState<
    string | null
  >(null);
  const [recherche, setRecherche] = useState("");
  const [texte, setTexte] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  // Récupère l’identifiant du médecin connecté.
  useEffect(() => {
    let actif = true;

    async function chargerCompte() {
      const { data, error } = await supabase.auth.getUser();

      if (!actif) return;

      if (error || !data.user) {
        setDoctorId(null);
      } else {
        setDoctorId(data.user.id);
      }

      setChargementCompte(false);
    }

    void chargerCompte();

    return () => {
      actif = false;
    };
  }, []);

  // Charge les conversations et leurs messages depuis Supabase.
  useEffect(() => {
    if (!doctorId || chargementPatients) return;

    let actif = true;

    async function chargerConversations() {
      setDonneesChargees(false);
      setErreurChargement("");

      const { data: conversationsDb, error: erreurConversations } =
        await supabase
          .from("conversations")
          .select("id, patient_id")
          .eq("doctor_id", doctorId);

      if (erreurConversations) {
        console.error(
          "Erreur de chargement des conversations :",
          erreurConversations
        );

        if (actif) {
          setConversations([]);
          setErreurChargement(erreurConversations.message);
          setDonneesChargees(true);
        }

        return;
      }

      const lignesConversations = conversationsDb ?? [];
      const idsConversations = lignesConversations.map((ligne) => ligne.id);

      let messagesDb: {
        id: string;
        conversation_id: string;
        sender_role: string;
        texte: string;
        created_at: string;
      }[] = [];

      if (idsConversations.length > 0) {
        const { data, error } = await supabase
          .from("messages")
          .select("id, conversation_id, sender_role, texte, created_at")
          .in("conversation_id", idsConversations)
          .order("created_at", { ascending: true });

        if (error) {
          console.error("Erreur de chargement des messages :", error);

          if (actif) {
            setConversations([]);
            setErreurChargement(error.message);
            setDonneesChargees(true);
          }

          return;
        }

        messagesDb = data ?? [];
      }

      if (!actif) return;

      const resultat: Conversation[] = lignesConversations.flatMap(
        (ligne): Conversation[] => {
          const patient = patients.find(
            (item) => item.id === ligne.patient_id
          );

          // N’affiche que les conversations liées aux patients chargés pour ce médecin.
          if (!patient) return [];

          const messages: Message[] = messagesDb
            .filter((message) => message.conversation_id === ligne.id)
            .map((message) => ({
              id: message.id,
              texte: message.texte,
              heure: formaterHeure(message.created_at),
              envoyeParMoi: message.sender_role === "doctor",
              dateCreation: new Date(message.created_at).getTime(),
            }));

          return [
            {
              id: ligne.id,
              patientId: ligne.patient_id,
              nom: patient.nom,
              info: patient.info,
              messages,
            },
          ];
        }
      );

      setConversations(resultat);
      setDonneesChargees(true);
    }

    void chargerConversations();

    return () => {
      actif = false;
    };
  }, [doctorId, chargementPatients, patients]);

  const patientSelectionne = conversations.find(
    (conversation) => conversation.id === patientSelectionneId
  );

  const terme = recherche.trim().toLowerCase();

  const patientsFiltres = patients.filter((patient) =>
    `${patient.nom} ${patient.info}`.toLowerCase().includes(terme)
  );

  const conversationsFiltrees = conversations.filter((conversation) =>
    `${conversation.nom} ${conversation.info}`.toLowerCase().includes(terme)
  );

  // Ouvre une conversation existante ou en crée une dans Supabase.
  const ouvrirConversation = async (patient: Patient) => {
    if (!doctorId) return;

    let conversation = conversations.find(
      (item) => item.patientId === patient.id
    );

    if (!conversation) {
      const { data, error } = await supabase
        .from("conversations")
        .insert({
          doctor_id: doctorId,
          patient_id: patient.id,
        })
        .select("id, patient_id")
        .single();

      if (error) {
        // Peut arriver si la conversation existe déjà (contrainte unique).
        const { data: existante, error: erreurRecherche } = await supabase
          .from("conversations")
          .select("id, patient_id")
          .eq("doctor_id", doctorId)
          .eq("patient_id", patient.id)
          .maybeSingle();

        if (erreurRecherche || !existante) {
          console.error("Erreur d’ouverture de la conversation :", error);
          Alert.alert("Erreur", error.message);
          return;
        }

        conversation = {
          id: existante.id,
          patientId: existante.patient_id,
          nom: patient.nom,
          info: patient.info,
          messages: [],
        };
      } else {
        conversation = {
          id: data.id,
          patientId: data.patient_id,
          nom: patient.nom,
          info: patient.info,
          messages: [],
        };
      }

      setConversations((liste) =>
        liste.some((item) => item.id === conversation!.id)
          ? liste
          : [...liste, conversation!]
      );
    }

    setPatientSelectionneId(conversation.id);
    setRecherche("");
  };

  // Enregistre le message dans Supabase puis l’ajoute à l’écran.
  const envoyerMessage = async () => {
    const messageNettoye = texte.trim();

    if (!messageNettoye || !patientSelectionne || envoiEnCours) return;

    setEnvoiEnCours(true);

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: patientSelectionne.id,
        sender_role: "doctor",
        texte: messageNettoye,
      })
      .select("id, texte, created_at, sender_role")
      .single();

    setEnvoiEnCours(false);

    if (error) {
      console.error("Erreur d’envoi du message :", error);
      Alert.alert("Impossible d’envoyer le message", error.message);
      return;
    }

    const nouveauMessage: Message = {
      id: data.id,
      texte: data.texte,
      heure: formaterHeure(data.created_at),
      envoyeParMoi: data.sender_role === "doctor",
      dateCreation: new Date(data.created_at).getTime(),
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

  if (chargementCompte || chargementPatients || !donneesChargees) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <ActivityIndicator color="#188B8B" />
          <Text style={styles.emptyMessage}>
            Chargement des conversations…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!doctorId) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <Text style={styles.emptyMessage}>
            Connectez-vous à un compte médecin pour accéder à la messagerie.
          </Text>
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
                <Text style={styles.patientName}>
                  {patientSelectionne.nom}
                </Text>
                <Text style={styles.specialty}>
                  {patientSelectionne.info}
                </Text>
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
                Aucun message dans cette conversation.
              </Text>
            ) : (
              patientSelectionne.messages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    styles.messageRow,
                    message.envoyeParMoi
                      ? styles.myMessageRow
                      : styles.patientMessageRow,
                  ]}
                >
                  <View
                    style={[
                      styles.messageBubble,
                      message.envoyeParMoi
                        ? styles.myMessageBubble
                        : styles.patientMessageBubble,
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
            <Text style={styles.eyebrow}>ESPACE MÉDECIN</Text>
            <Text style={styles.title}>Messagerie</Text>
            <Text style={styles.subtitle}>
              Conversations associées à votre compte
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

          <ScrollView contentContainerStyle={styles.listContent}>
            {erreurPatients ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  Impossible de charger les patients : {erreurPatients}
                </Text>
              </View>
            ) : null}

            {erreurChargement ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  Impossible de charger les messages : {erreurChargement}
                </Text>
              </View>
            ) : null}

            {terme.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Patients</Text>

                {patientsFiltres.length === 0 ? (
                  <Text style={styles.emptyMessage}>Aucun patient trouvé.</Text>
                ) : (
                  patientsFiltres.map((patient) => (
                    <TouchableOpacity
                      key={patient.id}
                      style={styles.patientCard}
                      onPress={() => void ouvrirConversation(patient)}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {obtenirInitiales(patient.nom)}
                        </Text>
                      </View>

                      <View style={styles.conversationInfo}>
                        <Text style={styles.patientName}>{patient.nom}</Text>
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
                {"\n"}Recherchez un patient pour ouvrir une conversation.
              </Text>
            ) : (
              conversationsFiltrees.map((conversation) => {
                const dernierMessage =
                  conversation.messages[conversation.messages.length - 1];

                return (
                  <TouchableOpacity
                    key={conversation.id}
                    style={styles.patientCard}
                    onPress={() =>
                      setPatientSelectionneId(conversation.id)
                    }
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {obtenirInitiales(conversation.nom)}
                      </Text>
                    </View>

                    <View style={styles.conversationInfo}>
                      <Text style={styles.patientName}>
                        {conversation.nom}
                      </Text>
                      <Text style={styles.specialty}>
                        {conversation.info}
                      </Text>
                      <Text style={styles.preview} numberOfLines={1}>
                        {dernierMessage
                          ? `${dernierMessage.envoyeParMoi ? "Vous : " : ""}${dernierMessage.texte}`
                          : "Aucun message"}
                      </Text>
                    </View>

                    <Text style={styles.chevron}>›</Text>
                  </TouchableOpacity>
                );
              })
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
  patientCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EDF2",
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
  patientName: {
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
  patientMessageRow: {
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
  patientMessageBubble: {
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
});