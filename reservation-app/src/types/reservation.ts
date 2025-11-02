export type ReservationStatus = "confirmed" | "seated" | "completed" | "cancelled";

export interface Reservation {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  partySize: number;
  customerName: string;
  email: string;
  phone: string;
  occasion?: string;
  note?: string;
  status: ReservationStatus;
  createdAt: string;
}

export interface AvailabilitySlot {
  time: string;
  capacity: number;
  remainingSeats: number;
  isAvailable: boolean;
  reservations: Reservation[];
}

export interface RestaurantConfig {
  name: string;
  address: string;
  phone: string;
  email: string;
  openingHours: {
    start: number; // 24h hour, e.g., 17 for 5pm
    end: number; // 24h hour, e.g., 22 for 10pm
  };
  slotIntervalMinutes: number;
  maxPartySize: number;
  tables: {
    size: number;
    count: number;
  }[];
}
