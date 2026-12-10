import ReservationForm from "../ReservationForm";

export const metadata = { title: "Réserver une table · La Maison du Parc" };

const restaurant = {
  id: "55c6e880-aa0c-40d6-9065-b5315b1a602a",
  name: "La Maison du Parc",
  city: "Salles",
  welcome: "Bienvenue à La Maison du Parc",
  logo: "/logo-maison-du-parc.svg",
};

export default function Page() {
  return <ReservationForm restaurant={restaurant} />;
}
