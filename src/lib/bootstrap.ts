import { db } from "./db";
import { newToken } from "./tokens";

const DEFAULT_TEMPLATES = [
  {
    name: "Bienvenue (après réservation)",
    body: "Bonjour {prénom},\n\nMerci pour votre réservation au {logement} du {date_arrivée} au {date_départ} ({nb_nuits} nuits) !\nJe vous enverrai les instructions d'arrivée quelques jours avant votre séjour.\n\nÀ bientôt,",
  },
  {
    name: "Instructions d'arrivée",
    body: "Bonjour {prénom},\n\nVotre arrivée approche ! Voici les informations utiles :\n- Adresse : {adresse}\n- Arrivée à partir de {heure_arrivée} le {date_arrivée}\n- Accès / clés : …\n- Wi-Fi : …\n\nN'hésitez pas à me contacter en cas de question.\nBon voyage,",
  },
  {
    name: "Départ",
    body: "Bonjour {prénom},\n\nPetit rappel : le départ est prévu le {date_départ} avant {heure_départ}.\nMerci de laisser les clés … et de fermer les fenêtres.\n\nMerci pour votre séjour, et au plaisir de vous accueillir à nouveau !",
  },
];

/** Au premier lancement : un logement d'exemple et les modèles de messages. */
export async function ensureInitialData() {
  if ((await db.property.count()) === 0) {
    await db.property.create({
      data: { name: "Mon logement", address: "", capacity: 4, exportTokenAirbnb: newToken(), exportTokenBooking: newToken() },
    });
  }
  if ((await db.messageTemplate.count()) === 0) {
    await db.messageTemplate.createMany({ data: DEFAULT_TEMPLATES.map((t, i) => ({ ...t, sortOrder: i })) });
  }
}
