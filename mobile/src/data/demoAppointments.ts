export type DemoAppointment = {
  id: string;
  type: string;
  date: string;
  heure: string;
  medecin: string;
  lieu: string;
  plageHoraire: string;
  presenceConfirmee: boolean;
};

function dateDansQuelquesJours(nombreDeJours: number) {
  const date = new Date();
  date.setDate(date.getDate() + nombreDeJours);

  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");

  return `${annee}-${mois}-${jour}`;
}

export const DEMO_RENDEZ_VOUS: DemoAppointment[] = [
  {
    id: "demo-drgrey",
    type: "cabinet",
    date: dateDansQuelquesJours(2),
    heure: "10:00",
    medecin: "Dr Grey — Dermatologue",
    lieu: "Cabinet principal",
    plageHoraire: "Matin — 10:00",
    presenceConfirmee: false,
  },
  {
    id: "demo-drmaboul",
    type: "cabinet",
    date: dateDansQuelquesJours(5),
    heure: "14:30",
    medecin: "Dr Maboul — Cardiologue",
    lieu: "Centre médical",
    plageHoraire: "Après-midi — 14:30",
    presenceConfirmee: false,
  },
  {
    id: "demo-drhouse",
    type: "teleconsultation",
    date: dateDansQuelquesJours(8),
    heure: "11:00",
    medecin: "Dr House — Médecin généraliste",
    lieu: "Téléconsultation",
    plageHoraire: "Matin — 11:00",
    presenceConfirmee: false,
  },
];