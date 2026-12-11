import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import ConsentementAlertes from "../../components/ConsentementAltertes";
import { lireConsentementAlertes } from "../../lib/consentement";

export default function PatientLayout() {
  const [etat, setEtat] = useState<"chargement" | "a_demander" | "ok">(
    "chargement"
  );

  useEffect(() => {
    const verifier = async () => {
      try {
        const consentement = await lireConsentementAlertes();
        setEtat(consentement === "non_repondu" ? "a_demander" : "ok");
      } catch (error) {
        // En cas d'erreur on laisse entrer : la règle Supabase bloquera
        // de toute façon l'envoi d'alertes sans consentement.
        console.error("Erreur de lecture du consentement :", error);
        setEtat("ok");
      }
    };

    void verifier();
  }, []);

  if (etat === "chargement") {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#F4F8FB",
        }}
      >
        <ActivityIndicator color="#188B8B" />
      </View>
    );
  }

  if (etat === "a_demander") {
    return <ConsentementAlertes onTermine={() => setEtat("ok")} />;
  }
  
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#176B87",
        tabBarInactiveTintColor: "#8A9AA7",
        tabBarStyle: {
          height: 68,
          paddingTop: 7,
          paddingBottom: 8,
          backgroundColor: "#FFFFFF",
          borderTopColor: "#E5EDF1",
          borderTopWidth: 1,
          elevation: 10,
          shadowColor: "#17324D",
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
          marginTop: 2,
        },
        tabBarIconStyle: {
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Accueil",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="rendez-vous"
        options={{
          title: "Rendez-vous",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="messagerie"
        options={{
          title: "Messages",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="documents"
        options={{
          title: "Documents",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="document-text-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          title: "Profil",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}