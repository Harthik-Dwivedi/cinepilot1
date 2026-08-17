const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function setupMovieOfDay() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        multipleStatements: true // This is important for executing multiple SQL statements
    });

    try {
        // Read the SQL file
        const sqlFile = path.join(__dirname, '..', 'movie_of_day.sql');
        const sql = fs.readFileSync(sqlFile, 'utf8');

        // Execute the SQL
        await connection.query(sql);
        console.log('Movie of the Day table and triggers created successfully!');
    } catch (error) {
        console.error('Error setting up Movie of the Day:', error);
    } finally {
        await connection.end();
    }
}

setupMovieOfDay(); 