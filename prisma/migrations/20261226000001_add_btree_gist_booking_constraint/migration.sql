CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
ADD CONSTRAINT booking_no_overlap_per_barber
EXCLUDE USING gist (
  "barberId" WITH =,
  tstzrange("startsAt", "endsAt", '[)') WITH &&
)
WHERE (status IN ('PENDING', 'CONFIRMED'));
