export type Source = "AIRBNB" | "BOOKING" | "DIRECT" | "BLOCK";
export type Platform = "AIRBNB" | "BOOKING";

export const PLATFORMS: Platform[] = ["AIRBNB", "BOOKING"];

export const SOURCE_LABEL: Record<Source, string> = {
  AIRBNB: "Airbnb",
  BOOKING: "Booking",
  DIRECT: "Directe",
  BLOCK: "Blocage",
};

/** Classes Tailwind par source (fond, texte, pastille). */
export const SOURCE_STYLE: Record<Source, { bg: string; text: string; dot: string; border: string }> = {
  AIRBNB: { bg: "bg-rose-100", text: "text-rose-800", dot: "bg-rose-500", border: "border-rose-300" },
  BOOKING: { bg: "bg-blue-100", text: "text-blue-800", dot: "bg-blue-600", border: "border-blue-300" },
  DIRECT: { bg: "bg-emerald-100", text: "text-emerald-800", dot: "bg-emerald-600", border: "border-emerald-300" },
  BLOCK: { bg: "bg-slate-200", text: "text-slate-700", dot: "bg-slate-500", border: "border-slate-300" },
};

export const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmée",
  CANCELLED: "Annulée",
};
