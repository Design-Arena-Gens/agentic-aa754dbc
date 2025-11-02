"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { addDays, format, isBefore, isSameDay, parse } from "date-fns";
import styles from "./ReservationExperience.module.css";
import type {
  AvailabilitySlot,
  Reservation,
  ReservationStatus,
  RestaurantConfig,
} from "@/types/reservation";

const fetcher = async (url: string) => {
  const response = await fetch(url);

  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.message ?? "Request failed");
  }

  return response.json();
};

const formatSlotTime = (time: string) => format(parse(time, "HH:mm", new Date()), "h:mm a");

const formatReservationDateTime = (date: string, time: string) => {
  const parsed = parse(`${date} ${time}`, "yyyy-MM-dd HH:mm", new Date());
  return format(parsed, "EEE, MMM d • h:mm a");
};

const statusLabel: Record<ReservationStatus, string> = {
  confirmed: "Confirmed",
  seated: "Seated",
  completed: "Completed",
  cancelled: "Cancelled",
};

type Props = {
  initialAvailability: AvailabilitySlot[];
  initialReservations: Reservation[];
  initialDate: string;
  initialPartySize: number;
  restaurant: RestaurantConfig;
};

export function ReservationExperience({
  initialAvailability,
  initialReservations,
  initialDate,
  initialPartySize,
  restaurant,
}: Props) {
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [partySize, setPartySize] = useState(initialPartySize);
  const [selectedTime, setSelectedTime] = useState<string | null>(
    initialAvailability.find((slot) => slot.isAvailable)?.time ?? null,
  );
  const [occasion, setOccasion] = useState("");
  const [note, setNote] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const today = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const maxDate = useMemo(() => format(addDays(new Date(), 60), "yyyy-MM-dd"), []);

  const availabilityKey = `/api/availability?date=${selectedDate}&partySize=${partySize}`;
  const reservationsKey = "/api/reservations?limit=50";

  const {
    data: availabilityResponse,
    isValidating: isLoadingAvailability,
    mutate: mutateAvailability,
  } = useSWR<{ slots: AvailabilitySlot[] }>(availabilityKey, fetcher, {
    keepPreviousData: true,
    fallbackData:
      selectedDate === initialDate && partySize === initialPartySize
        ? { slots: initialAvailability }
        : undefined,
  });

  const {
    data: reservationsResponse,
    isValidating: isLoadingReservations,
    mutate: mutateReservations,
  } = useSWR<{ reservations: Reservation[] }>(reservationsKey, fetcher, {
    fallbackData: { reservations: initialReservations },
  });

  const availability = useMemo(
    () => availabilityResponse?.slots ?? [],
    [availabilityResponse],
  );
  const reservations = (reservationsResponse?.reservations ?? []).sort((a, b) => {
    const aDate = `${a.date}T${a.time}`;
    const bDate = `${b.date}T${b.time}`;
    return aDate.localeCompare(bDate);
  });

  useEffect(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [selectedDate, partySize, selectedTime]);

  useEffect(() => {
    if (!availability.length) {
      setSelectedTime(null);
      return;
    }

    const stillAvailable = availability.some(
      (slot) => slot.time === selectedTime && slot.isAvailable,
    );

    if (!stillAvailable) {
      const fallback = availability.find((slot) => slot.isAvailable);
      setSelectedTime(fallback ? fallback.time : null);
    }
  }, [availability, selectedTime]);

  const isAwaitingAvailability = isLoadingAvailability && availability.length === 0;
  const isFormDisabled = isPending || isAwaitingAvailability;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!selectedTime) {
      setErrorMessage("Please select a time slot for your reservation.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const payload = {
      customerName: form.get("customerName")?.toString().trim() ?? "",
      email: form.get("email")?.toString().trim() ?? "",
      phone: form.get("phone")?.toString().trim() ?? "",
      partySize: Number(form.get("partySize") ?? partySize),
      date: form.get("date")?.toString() ?? selectedDate,
      time: form.get("time")?.toString() ?? selectedTime,
      occasion: form.get("occasion")?.toString() ?? undefined,
      note: form.get("note")?.toString() ?? undefined,
    };

    startTransition(() => {
      fetch("/api/reservations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })
        .then(async (response) => {
          if (!response.ok) {
            const details = await response.json().catch(() => ({}));
            throw new Error(details.message ?? "Unable to create reservation.");
          }

          return response.json();
        })
        .then((data: { reservation: Reservation }) => {
          setSuccessMessage(
            `Reservation confirmed for ${data.reservation.customerName} at ${formatReservationDateTime(
              data.reservation.date,
              data.reservation.time,
            )}.`,
          );
          setCustomerName("");
          setEmail("");
          setPhone("");
          setOccasion("");
          setNote("");

          void mutateReservations();
          void mutateAvailability();
        })
        .catch((error: Error) => {
          setErrorMessage(error.message);
        });
    });
  };

  const handleCancelReservation = async (id: string) => {
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/reservations/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        throw new Error(details.message ?? "Unable to cancel reservation.");
      }

      await mutateReservations();
      await mutateAvailability();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Cancellation failed.");
    }
  };

  const upcomingReservations = useMemo(() => {
    const now = new Date();
    return reservations.filter((reservation) => {
      const dateTime = parse(`${reservation.date} ${reservation.time}`, "yyyy-MM-dd HH:mm", now);
      const isPast = isBefore(dateTime, now) && !isSameDay(dateTime, now);
      return !isPast;
    });
  }, [reservations]);

  return (
    <div className={styles.shell}>
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.tagline}>Modern Fine Dining</span>
          <h1 className={styles.heading}>Book a table at {restaurant.name}</h1>
          <p className={styles.subheading}>
            Reserve your experience at San Francisco&apos;s award-winning restaurant. Seamless
            booking, instant confirmation, and concierge-level service for every guest.
          </p>
        </div>
        <div className={styles.heroCard}>
          <div className={styles.contactCard}>
            <h2>Concierge Support</h2>
            <ul>
              <li>
                <strong>Call:</strong> {restaurant.phone}
              </li>
              <li>
                <strong>Email:</strong> {restaurant.email}
              </li>
              <li>
                <strong>Location:</strong> {restaurant.address}
              </li>
              <li>
                <strong>Hours:</strong> {restaurant.openingHours.start}:00 –{" "}
                {restaurant.openingHours.end}:00
              </li>
            </ul>
          </div>
        </div>
      </header>

      <main className={styles.mainGrid}>
        <section className={styles.bookingColumn}>
          <div className={styles.sectionHeader}>
            <h2>Make a Reservation</h2>
            <p>Choose your party size, preferred date, and time to secure your booking.</p>
          </div>

          <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.fieldGroup}>
              <label htmlFor="partySize">Party Size</label>
              <input
                id="partySize"
                name="partySize"
                type="number"
                min={1}
                max={restaurant.maxPartySize}
                value={partySize}
                disabled={isFormDisabled}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setPartySize(next);
                }}
                required
              />
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="date">Date</label>
              <input
                id="date"
                name="date"
                type="date"
                min={today}
                max={maxDate}
                value={selectedDate}
                disabled={isFormDisabled}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                }}
                required
              />
            </div>

            <div className={styles.fieldGroup}>
              <label>Available Times</label>
              <div className={styles.slotGrid}>
                {availability.length === 0 && (
                  <p className={styles.emptyState}>
                    {isLoadingAvailability
                      ? "Loading availability..."
                      : "No slots available for this date."}
                  </p>
                )}
                {availability.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={!slot.isAvailable || isFormDisabled}
                    onClick={() => setSelectedTime(slot.time)}
                    className={clsx(styles.slotButton, {
                      [styles.slotSelected]: slot.time === selectedTime,
                      [styles.slotUnavailable]: !slot.isAvailable,
                    })}
                  >
                    <span>{formatSlotTime(slot.time)}</span>
                    <small>{slot.isAvailable ? `${slot.remainingSeats} seats left` : "Full"}</small>
                  </button>
                ))}
              </div>
              <input type="hidden" name="time" value={selectedTime ?? ""} />
            </div>

            <div className={styles.fieldGrid}>
              <div className={styles.fieldGroup}>
                <label htmlFor="customerName">Full Name</label>
                <input
                  id="customerName"
                  name="customerName"
                  placeholder="Jamie Rivera"
                  value={customerName}
                  disabled={isFormDisabled}
                  onChange={(event) => setCustomerName(event.target.value)}
                  required
                />
              </div>
              <div className={styles.fieldGroup}>
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  disabled={isFormDisabled}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className={styles.fieldGrid}>
              <div className={styles.fieldGroup}>
                <label htmlFor="phone">Phone</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="(415) 555-0123"
                  value={phone}
                  disabled={isFormDisabled}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
              </div>
              <div className={styles.fieldGroup}>
                <label htmlFor="occasion">Occasion (optional)</label>
                <input
                  id="occasion"
                  name="occasion"
                  placeholder="Birthday, Anniversary..."
                  value={occasion}
                  disabled={isFormDisabled}
                  onChange={(event) => setOccasion(event.target.value)}
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="note">Special Requests</label>
              <textarea
                id="note"
                name="note"
                placeholder="Request dietary accommodations or seating preferences."
                value={note}
                disabled={isFormDisabled}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
              />
            </div>

            {errorMessage && <p className={styles.errorMessage}>{errorMessage}</p>}
            {successMessage && <p className={styles.successMessage}>{successMessage}</p>}

            <button type="submit" className={styles.submitButton} disabled={isFormDisabled}>
              {isPending ? "Processing..." : "Confirm Reservation"}
            </button>
          </form>
        </section>

        <section className={styles.summaryColumn}>
          <div className={styles.sectionHeader}>
            <h2>Upcoming Reservations</h2>
            <p>
              Overview of confirmed reservations. Cancel if a guest needs to adjust their plans.
            </p>
          </div>

          <div className={styles.reservationList}>
            {isLoadingReservations && reservations.length === 0 && (
              <p className={styles.emptyState}>Loading reservations...</p>
            )}
            {upcomingReservations.length === 0 && (
              <p className={styles.emptyState}>No upcoming reservations yet.</p>
            )}

            {upcomingReservations.map((reservation) => (
              <article key={reservation.id} className={styles.reservationCard}>
                <header>
                  <h3>{reservation.customerName}</h3>
                  <span className={styles.statusBadge}>{statusLabel[reservation.status]}</span>
                </header>
                <dl>
                  <div>
                    <dt>Date &amp; Time</dt>
                    <dd>{formatReservationDateTime(reservation.date, reservation.time)}</dd>
                  </div>
                  <div>
                    <dt>Guests</dt>
                    <dd>{reservation.partySize}</dd>
                  </div>
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      <span>{reservation.email}</span>
                      <span>{reservation.phone}</span>
                    </dd>
                  </div>
                  {reservation.occasion && (
                    <div>
                      <dt>Occasion</dt>
                      <dd>{reservation.occasion}</dd>
                    </div>
                  )}
                  {reservation.note && (
                    <div>
                      <dt>Notes</dt>
                      <dd>{reservation.note}</dd>
                    </div>
                  )}
                </dl>
                {reservation.status !== "cancelled" && (
                  <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={() => handleCancelReservation(reservation.id)}
                  >
                    Cancel reservation
                  </button>
                )}
              </article>
            ))}
          </div>

          <div className={styles.infoPanel}>
            <h3>Capacity Overview</h3>
            <ul>
              {restaurant.tables.map((table) => (
                <li key={table.size}>
                  <strong>{table.count}×</strong> {table.size}-top tables
                </li>
              ))}
            </ul>
            <p>
              Availability updates instantly as reservations are created or cancelled, ensuring your
              floor plan always stays balanced.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
