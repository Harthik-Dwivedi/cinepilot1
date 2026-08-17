-- Movie of the Day Feature
USE movie_planner;

CREATE TABLE IF NOT EXISTS MovieOfTheDay (
    id INT PRIMARY KEY AUTO_INCREMENT,
    movie_id INT NOT NULL,
    featured_date DATE NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (movie_id) REFERENCES Movies(movie_id) ON DELETE CASCADE,
    UNIQUE KEY unique_date (featured_date)
);

-- Create an index for faster date-based queries
CREATE INDEX idx_featured_date ON MovieOfTheDay(featured_date);

-- Add a trigger to ensure only one movie per day
DELIMITER //
CREATE TRIGGER before_movie_of_day_insert
BEFORE INSERT ON MovieOfTheDay
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM MovieOfTheDay WHERE featured_date = NEW.featured_date) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'A movie is already featured for this date';
    END IF;
END//
DELIMITER ; 