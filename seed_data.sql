-- Sample theaters and showtimes.
-- No .sql file inserted any Theaters rows, which meant populate_seats.sql
-- failed on its foreign key and the site had nothing bookable.
-- Run this after movies_planner.sql and before populate_seats.sql.

INSERT IGNORE INTO Theaters (theater_id, name, location, total_seats, contact_number) VALUES
(1, 'PVR Forum Mall',      'Koramangala, Bengaluru', 120, '080-41234567'),
(2, 'INOX Garuda Mall',    'Magrath Road, Bengaluru', 100, '080-41234568'),
(3, 'Cinepolis Binnypet',  'Binnypet, Bengaluru',      90, '080-41234569'),
(4, 'PVR Orion',           'Rajajinagar, Bengaluru',  110, '080-41234570');

-- Showtimes for the next few days, 4 slots per movie.
INSERT INTO Showtimes (movie_id, theater_id, show_date, show_time, price, available_seats)
SELECT m.movie_id,
       t.theater_id,
       DATE_ADD(CURDATE(), INTERVAL d.n DAY),
       s.slot,
       CASE WHEN s.slot >= '18:00:00' THEN 300.00 ELSE 200.00 END,
       t.total_seats
FROM Movies m
CROSS JOIN Theaters t
CROSS JOIN (SELECT 0 AS n UNION SELECT 1 UNION SELECT 2) d
CROSS JOIN (SELECT '11:00:00' AS slot UNION SELECT '15:00:00' UNION SELECT '18:30:00' UNION SELECT '21:30:00') s
WHERE m.movie_id <= 5
  AND t.theater_id <= 2
  AND NOT EXISTS (SELECT 1 FROM Showtimes x WHERE x.movie_id = m.movie_id AND x.theater_id = t.theater_id
                    AND x.show_date = DATE_ADD(CURDATE(), INTERVAL d.n DAY) AND x.show_time = s.slot);
