const mysql = require('mysql2/promise');
require('dotenv').config();

async function createMovieOfDayTable() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: 'movie_planner'
    });

    try {
        // Create the table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS MovieOfTheDay (
                id INT PRIMARY KEY AUTO_INCREMENT,
                movie_id INT NOT NULL,
                featured_date DATE NOT NULL,
                reason TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (movie_id) REFERENCES Movies(movie_id) ON DELETE CASCADE,
                UNIQUE KEY unique_date (featured_date),
                INDEX idx_featured_date (featured_date)
            )
        `);

        console.log('Movie of the Day table created successfully!');
    } catch (error) {
        console.error('Error creating Movie of the Day table:', error);
    } finally {
        await connection.end();
    }
}

createMovieOfDayTable(); 