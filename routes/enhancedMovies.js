const express = require('express');
const router = express.Router();
const pool = require('../db');
const axios = require('axios');
const { isAuthenticated } = require('../middleware/auth');

// YouTube API configuration
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

// Get personalized movie recommendations
router.get('/recommendations', isAuthenticated, async (req, res) => {
    try {
        const userId = req.session.userId;
        
        // Get user's watch history and preferences
        const [userHistory] = await pool.query(`
            SELECT m.genre, m.director, m.rating
            FROM MovieViewingHistory mvh
            JOIN Movies m ON mvh.movie_id = m.movie_id
            WHERE mvh.user_id = ?
            ORDER BY mvh.watch_date DESC
            LIMIT 50
        `, [userId]);

        // Get user's ratings
        const [userRatings] = await pool.query(`
            SELECT movie_id, rating
            FROM Reviews
            WHERE user_id = ?
        `, [userId]);

        // Generate recommendations based on user history and ratings
        const [recommendations] = await pool.query(`
            SELECT m.*, 
                   (SELECT COUNT(*) FROM Reviews r WHERE r.movie_id = m.movie_id) as review_count,
                   (SELECT AVG(rating) FROM Reviews r WHERE r.movie_id = m.movie_id) as avg_rating
            FROM Movies m
            WHERE m.movie_id NOT IN (
                SELECT movie_id FROM MovieViewingHistory WHERE user_id = ?
            )
            AND (
                m.genre IN (${userHistory.map(h => `'${h.genre}'`).join(',')})
                OR m.director IN (${userHistory.map(h => `'${h.director}'`).join(',')})
            )
            ORDER BY m.popularity_score DESC, avg_rating DESC
            LIMIT 10
        `, [userId]);

        res.json(recommendations);
    } catch (error) {
        console.error('Error getting recommendations:', error);
        res.status(500).json({ error: 'Failed to get recommendations' });
    }
});

// Compare two movies
router.get('/compare/:movie1Id/:movie2Id', async (req, res) => {
    try {
        const { movie1Id, movie2Id } = req.params;
        
        const [movies] = await pool.query(`
            SELECT m1.*, m2.*,
                   (SELECT AVG(rating) FROM Reviews WHERE movie_id = m1.movie_id) as movie1_avg_rating,
                   (SELECT AVG(rating) FROM Reviews WHERE movie_id = m2.movie_id) as movie2_avg_rating,
                   (SELECT COUNT(*) FROM Reviews WHERE movie_id = m1.movie_id) as movie1_review_count,
                   (SELECT COUNT(*) FROM Reviews WHERE movie_id = m2.movie_id) as movie2_review_count
            FROM Movies m1, Movies m2
            WHERE m1.movie_id = ? AND m2.movie_id = ?
        `, [movie1Id, movie2Id]);

        if (movies.length === 0) {
            return res.status(404).json({ error: 'Movies not found' });
        }

        const comparison = {
            movie1: {
                ...movies[0],
                avg_rating: movies[0].movie1_avg_rating,
                review_count: movies[0].movie1_review_count
            },
            movie2: {
                ...movies[0],
                avg_rating: movies[0].movie2_avg_rating,
                review_count: movies[0].movie2_review_count
            }
        };

        res.json(comparison);
    } catch (error) {
        console.error('Error comparing movies:', error);
        res.status(500).json({ error: 'Failed to compare movies' });
    }
});

// Advanced movie search
router.get('/search', async (req, res) => {
    try {
        const {
            query,
            genre,
            director,
            year,
            rating,
            sortBy = 'popularity_score',
            sortOrder = 'DESC',
            page = 1,
            limit = 20
        } = req.query;

        let sql = `
            SELECT m.*, 
                   (SELECT AVG(rating) FROM Reviews r WHERE r.movie_id = m.movie_id) as avg_rating,
                   (SELECT COUNT(*) FROM Reviews r WHERE r.movie_id = m.movie_id) as review_count
            FROM Movies m
            WHERE 1=1
        `;
        const params = [];

        if (query) {
            sql += ` AND (m.title LIKE ? OR m.description LIKE ?)`;
            params.push(`%${query}%`, `%${query}%`);
        }

        if (genre) {
            sql += ` AND m.genre = ?`;
            params.push(genre);
        }

        if (director) {
            sql += ` AND m.director = ?`;
            params.push(director);
        }

        if (year) {
            sql += ` AND YEAR(m.release_date) = ?`;
            params.push(year);
        }

        if (rating) {
            sql += ` AND m.rating >= ?`;
            params.push(rating);
        }

        sql += ` ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;
        params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));

        const [movies] = await pool.query(sql, params);
        res.json(movies);
    } catch (error) {
        console.error('Error searching movies:', error);
        res.status(500).json({ error: 'Failed to search movies' });
    }
});

// Get movie trailer from YouTube
router.get('/trailer/:movieId', async (req, res) => {
    try {
        const { movieId } = req.params;
        
        // Get movie title
        const [movies] = await pool.query('SELECT title FROM Movies WHERE movie_id = ?', [movieId]);
        if (movies.length === 0) {
            return res.status(404).json({ error: 'Movie not found' });
        }

        const movieTitle = movies[0].title;
        
        // Search YouTube for trailer
        const response = await axios.get('https://www.googleapis.com/youtube/v3/search', {
            params: {
                part: 'snippet',
                q: `${movieTitle} official trailer`,
                type: 'video',
                key: YOUTUBE_API_KEY,
                maxResults: 1
            }
        });

        if (response.data.items.length === 0) {
            return res.status(404).json({ error: 'Trailer not found' });
        }

        const trailer = {
            videoId: response.data.items[0].id.videoId,
            title: response.data.items[0].snippet.title,
            thumbnail: response.data.items[0].snippet.thumbnails.high.url
        };

        // Update movie with YouTube video ID
        await pool.query('UPDATE Movies SET youtube_trailer_id = ? WHERE movie_id = ?', 
            [trailer.videoId, movieId]);

        res.json(trailer);
    } catch (error) {
        console.error('Error getting movie trailer:', error);
        res.status(500).json({ error: 'Failed to get movie trailer' });
    }
});

// Get movie showtimes calendar
router.get('/showtimes/calendar', async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        
        const [showtimes] = await pool.query(`
            SELECT s.*, m.title, m.image_url, t.name as theater_name
            FROM Showtimes s
            JOIN Movies m ON s.movie_id = m.movie_id
            JOIN Theaters t ON s.theater_id = t.theater_id
            WHERE s.show_date BETWEEN ? AND ?
            ORDER BY s.show_date, s.show_time
        `, [startDate, endDate]);

        // Group showtimes by date
        const calendar = showtimes.reduce((acc, showtime) => {
            const date = showtime.show_date.toISOString().split('T')[0];
            if (!acc[date]) {
                acc[date] = [];
            }
            acc[date].push(showtime);
            return acc;
        }, {});

        res.json(calendar);
    } catch (error) {
        console.error('Error getting showtimes calendar:', error);
        res.status(500).json({ error: 'Failed to get showtimes calendar' });
    }
});

// Aggregate movie ratings from multiple sources
router.get('/ratings/:movieId', async (req, res) => {
    try {
        const { movieId } = req.params;
        
        const [ratings] = await pool.query(`
            SELECT source_name, rating, total_ratings, url, last_updated
            FROM MovieRatingSources
            WHERE movie_id = ?
            ORDER BY last_updated DESC
        `, [movieId]);

        // Calculate aggregated rating
        const aggregatedRating = ratings.reduce((acc, curr) => {
            return acc + (curr.rating * curr.total_ratings);
        }, 0) / ratings.reduce((acc, curr) => acc + curr.total_ratings, 0);

        // Update movie's aggregated rating
        await pool.query('UPDATE Movies SET aggregated_rating = ? WHERE movie_id = ?', 
            [aggregatedRating, movieId]);

        res.json({
            ratings,
            aggregatedRating
        });
    } catch (error) {
        console.error('Error getting movie ratings:', error);
        res.status(500).json({ error: 'Failed to get movie ratings' });
    }
});

module.exports = router; 