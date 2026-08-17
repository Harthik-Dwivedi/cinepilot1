-- Seat map and per-showtime seat reservations.
-- (This file was empty, which is why populate_seats.sql failed with
--  "Table 'movie_planner.seats' doesn't exist".)

CREATE TABLE IF NOT EXISTS Seats (
    seat_id INT PRIMARY KEY AUTO_INCREMENT,
    theater_id INT NOT NULL,
    row_letter VARCHAR(2) NOT NULL,
    seat_number VARCHAR(4) NOT NULL,
    seat_type VARCHAR(20) DEFAULT 'standard',
    UNIQUE KEY uq_seat (theater_id, row_letter, seat_number),
    FOREIGN KEY (theater_id) REFERENCES Theaters(theater_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS SeatBookings (
    seat_booking_id INT PRIMARY KEY AUTO_INCREMENT,
    booking_id INT NOT NULL,
    showtime_id INT NOT NULL,
    seat_id INT NOT NULL,
    UNIQUE KEY uq_seat_per_show (showtime_id, seat_id),
    FOREIGN KEY (booking_id) REFERENCES Bookings(booking_id) ON DELETE CASCADE,
    FOREIGN KEY (showtime_id) REFERENCES Showtimes(showtime_id) ON DELETE CASCADE,
    FOREIGN KEY (seat_id) REFERENCES Seats(seat_id) ON DELETE CASCADE
);
