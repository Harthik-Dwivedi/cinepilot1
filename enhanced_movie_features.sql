-- Enhanced Movie Features Schema

-- Movie Recommendations Table
CREATE TABLE IF NOT EXISTS MovieRecommendations (
    recommendation_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    movie_id INT,
    score DECIMAL(5,2),
    reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES Movies(movie_id) ON DELETE CASCADE
);

-- Movie Comparison Table
CREATE TABLE IF NOT EXISTS MovieComparisons (
    comparison_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    movie1_id INT,
    movie2_id INT,
    comparison_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie1_id) REFERENCES Movies(movie_id) ON DELETE CASCADE,
    FOREIGN KEY (movie2_id) REFERENCES Movies(movie_id) ON DELETE CASCADE
);

-- Movie Ratings Aggregation Table
CREATE TABLE IF NOT EXISTS MovieRatingSources (
    rating_id INT PRIMARY KEY AUTO_INCREMENT,
    movie_id INT,
    source_name VARCHAR(50),
    rating DECIMAL(3,1),
    total_ratings INT,
    url VARCHAR(255),
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (movie_id) REFERENCES Movies(movie_id) ON DELETE CASCADE
);

-- Movie Search History Table
CREATE TABLE IF NOT EXISTS MovieSearchHistory (
    search_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    search_query TEXT,
    filters JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE
);

-- Movie Viewing History Table
CREATE TABLE IF NOT EXISTS MovieViewingHistory (
    history_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    movie_id INT,
    watch_date TIMESTAMP,
    watch_duration INT,
    platform VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES Movies(movie_id) ON DELETE CASCADE
);

-- Add new columns to Movies table
ALTER TABLE Movies
ADD COLUMN director VARCHAR(255) NULL,
ADD COLUMN youtube_trailer_id VARCHAR(50) NULL,
ADD COLUMN aggregated_rating DECIMAL(3,1) NULL,
ADD COLUMN total_ratings INT DEFAULT 0,
ADD COLUMN popularity_score DECIMAL(5,2) DEFAULT 0.00;

-- Create indexes for better search performance
CREATE INDEX idx_movies_director ON Movies(director);
CREATE INDEX idx_movies_release_date ON Movies(release_date);
CREATE INDEX idx_movies_genre ON Movies(genre);
CREATE INDEX idx_movies_rating ON Movies(rating); 