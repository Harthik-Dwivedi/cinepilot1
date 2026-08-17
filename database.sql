-- Add last_seen column to users table
ALTER TABLE users ADD COLUMN last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- Chat Messages Table
CREATE TABLE IF NOT EXISTS chat_messages (
    message_id INT PRIMARY KEY AUTO_INCREMENT,
    sender_id INT NOT NULL,
    recipient_id INT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(user_id),
    FOREIGN KEY (recipient_id) REFERENCES users(user_id)
);

-- Chat Groups Table
CREATE TABLE IF NOT EXISTS chat_groups (
    group_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    creator_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creator_id) REFERENCES users(user_id)
);

-- Group Members Table
CREATE TABLE IF NOT EXISTS group_members (
    group_id INT NOT NULL,
    user_id INT NOT NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (group_id, user_id),
    FOREIGN KEY (group_id) REFERENCES chat_groups(group_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Group Messages Table
CREATE TABLE IF NOT EXISTS group_messages (
    message_id INT PRIMARY KEY AUTO_INCREMENT,
    group_id INT NOT NULL,
    sender_id INT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES chat_groups(group_id),
    FOREIGN KEY (sender_id) REFERENCES users(user_id)
);

-- Movie of the Day Feature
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