-- Create Series table
CREATE TABLE IF NOT EXISTS Series (
    series_id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(255) NOT NULL,
    genre VARCHAR(100),
    first_air_date DATE,
    last_air_date DATE,
    number_of_seasons INT,
    number_of_episodes INT,
    rating VARCHAR(10),
    description TEXT,
    image_url VARCHAR(255),
    trailer_url VARCHAR(255),
    language VARCHAR(50),
    tmdb_id VARCHAR(50),
    imdb_rating DECIMAL(3,1),
    status ENUM('RUNNING', 'ENDED', 'CANCELED') DEFAULT 'RUNNING',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create SeriesGenres table
CREATE TABLE IF NOT EXISTS SeriesGenres (
    series_id INT,
    genre VARCHAR(50),
    PRIMARY KEY (series_id, genre),
    FOREIGN KEY (series_id) REFERENCES Series(series_id) ON DELETE CASCADE
);

-- Create SeriesTags table
CREATE TABLE IF NOT EXISTS SeriesTags (
    series_id INT,
    tag VARCHAR(50),
    PRIMARY KEY (series_id, tag),
    FOREIGN KEY (series_id) REFERENCES Series(series_id) ON DELETE CASCADE
);

-- Insert initial series data
INSERT INTO Series (title, genre, first_air_date, number_of_seasons, number_of_episodes, rating, description, image_url, tmdb_id, imdb_rating, status) VALUES
('Stranger Things', 'Sci-Fi, Drama, Fantasy', '2016-07-15', 4, 34, 'TV-14', 'When a young boy vanishes, a small town uncovers a mystery involving secret experiments, terrifying supernatural forces, and one strange little girl.', 'https://resizing.flixster.com/-XZAfHZM39UwaGJIFWKAE8fS0ak=/v3/t/assets/p12991665_b_v13_am.jpg', '66732', 8.7, 'RUNNING'),
('The Crown', 'Drama, History', '2016-11-04', 5, 50, 'TV-MA', 'Follows the political rivalries and romance of Queen Elizabeth II\'s reign and the events that shaped the second half of the 20th century.', 'https://m.media-amazon.com/images/I/81xFn+Uvr+L._AC_UF1000,1000_QL80_.jpg', '4126', 8.0, 'ENDED');

-- Insert genres for Stranger Things
INSERT INTO SeriesGenres (series_id, genre) VALUES
(1, 'Sci-Fi'),
(1, 'Drama'),
(1, 'Fantasy');

-- Insert genres for The Crown
INSERT INTO SeriesGenres (series_id, genre) VALUES
(2, 'Drama'),
(2, 'History'); 