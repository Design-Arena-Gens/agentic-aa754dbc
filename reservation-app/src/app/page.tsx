import { format } from "date-fns";
import { ReservationExperience } from "@/components/ReservationExperience";
import { getAvailability, listReservations, restaurant } from "@/lib/reservationStore";

export default function HomePage() {
  const today = format(new Date(), "yyyy-MM-dd");
  const initialPartySize = 2;
  const initialAvailability = getAvailability(today, initialPartySize);
  const initialReservations = listReservations({ limit: 50 });

  return (
    <ReservationExperience
      initialAvailability={initialAvailability}
      initialReservations={initialReservations}
      initialDate={today}
      initialPartySize={initialPartySize}
      restaurant={restaurant}
    />
  );
}
