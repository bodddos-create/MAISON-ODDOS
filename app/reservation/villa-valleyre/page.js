import ReservationForm from "../ReservationForm";

export const metadata = { title: "Réserver une table · Villa Valleyre" };

const restaurant = {
  id: "8395bf22-99cb-4a7b-9096-ca734d583d83",
  name: "Villa Valleyre",
  city: "Mios",
  welcome: "Bienvenue à Villa Valleyre",
  logo: "/logo-villa-valleyre.svg",
};

export default function Page() {
  return <ReservationForm restaurant={restaurant} />;
}
