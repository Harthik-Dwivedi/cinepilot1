const express = require('express');
const router = express.Router();
const pool = require('../db');

// Get today's featured movie
router.get('/today', async (req, res) => {
    try {
        const [movie] = await pool.query(`
            SELECT m.*, motd.reason
            FROM MovieOfTheDay motd
            JOIN Movies m ON motd.movie_id = m.movie_id
            WHERE motd.featured_date = CURRENT_DATE()
        `);

        if (movie.length === 0) {
            // If no movie is set for today, get a random movie
            const [randomMovie] = await pool.query(`
                SELECT * FROM Movies 
                WHERE status = 'NOW_SHOWING'
                ORDER BY RAND()
                LIMIT 1
            `);
            
            if (randomMovie.length > 0) {
                // Set this random movie as today's featured movie
                await pool.query(`
                    INSERT INTO MovieOfTheDay (movie_id, featured_date, reason)
                    VALUES (?, CURRENT_DATE(), 'Randomly selected for today')
                `, [randomMovie[0].movie_id]);
                
                return res.json({ ...randomMovie[0], reason: 'Randomly selected for today' });
            }
            
            return res.status(404).json({ message: 'No movies available' });
        }

        res.json(movie[0]);
    } catch (error) {
        console.error('Error fetching movie of the day:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get featured movie for a specific date
router.get('/date/:date', async (req, res) => {
    try {
        const [movie] = await pool.query(`
            SELECT m.*, motd.reason
            FROM MovieOfTheDay motd
            JOIN Movies m ON motd.movie_id = m.movie_id
            WHERE motd.featured_date = ?
        `, [req.params.date]);

        if (movie.length === 0) {
            return res.status(404).json({ message: 'No movie featured for this date' });
        }

        res.json(movie[0]);
    } catch (error) {
        console.error('Error fetching movie for date:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Set movie of the day (admin only)
router.post('/set', async (req, res) => {
    if (!req.session.user || !req.session.user.isAdmin) {
        return res.status(403).json({ message: 'Unauthorized' });
    }

    const { movieId, date, reason } = req.body;

    try {
        await pool.query(`
            INSERT INTO MovieOfTheDay (movie_id, featured_date, reason)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE
            movie_id = VALUES(movie_id),
            reason = VALUES(reason)
        `, [movieId, date, reason]);

        res.json({ message: 'Movie of the day set successfully' });
    } catch (error) {
        console.error('Error setting movie of the day:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get upcoming featured movies
router.get('/upcoming', async (req, res) => {
    try {
        const [movies] = await pool.query(`
            SELECT m.*, motd.featured_date, motd.reason
            FROM MovieOfTheDay motd
            JOIN Movies m ON motd.movie_id = m.movie_id
            WHERE motd.featured_date >= CURRENT_DATE()
            ORDER BY motd.featured_date ASC
            LIMIT 7
        `);

        res.json(movies);
    } catch (error) {
        console.error('Error fetching upcoming featured movies:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router; 