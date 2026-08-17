require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');
const cookieParser = require('cookie-parser');
const expressLayouts = require('express-ejs-layouts');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');
const axios = require('axios');
const xml2js = require('xml2js');
const movieOfDayRouter = require('./routes/movieOfDay');
const enhancedMoviesRouter = require('./routes/enhancedMovies');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Socket.IO connection handling
const connectedUsers = new Map();

io.on('connection', (socket) => {
    const userId = socket.handshake.auth.userId;
    if (userId) {
        connectedUsers.set(userId, socket);
        
        // Notify others that user is online
        socket.broadcast.emit('user_online', userId);
        
        // Update user's last seen
        pool.query('UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE user_id = ?', [userId])
            .catch(error => console.error('Error updating last seen:', error));
    }

    socket.on('disconnect', () => {
        if (userId) {
            connectedUsers.delete(userId);
            // Notify others that user is offline
            socket.broadcast.emit('user_offline', userId);
        }
    });

    socket.on('chat message', (msg) => {
        if (msg.groupId) {
            // Handle group message
            pool.query(
                'INSERT INTO group_messages (group_id, sender_id, message) VALUES (?, ?, ?)',
                [msg.groupId, userId, msg.message]
            )
            .then(() => {
                // Get group members
                return pool.query('SELECT user_id FROM group_members WHERE group_id = ?', [msg.groupId]);
            })
            .then(([members]) => {
                // Emit to all group members
                members.forEach(member => {
                    const memberSocket = connectedUsers.get(member.user_id);
                    if (memberSocket) {
                        memberSocket.emit('chat message', {
                            senderId: userId,
                            message: msg.message,
                            groupId: msg.groupId,
                            timestamp: new Date()
                        });
                    }
                });
            })
            .catch(error => console.error('Error handling group message:', error));
        } else {
            // Handle direct message
            pool.query(
                'INSERT INTO chat_messages (sender_id, recipient_id, message) VALUES (?, ?, ?)',
                [userId, msg.recipientId, msg.message]
            )
            .then(() => {
                // Emit to recipient if online
                const recipientSocket = connectedUsers.get(msg.recipientId);
                if (recipientSocket) {
                    recipientSocket.emit('chat message', {
                        senderId: userId,
                        message: msg.message,
                        timestamp: new Date()
                    });
                }
                
                // Emit to sender
                const senderSocket = connectedUsers.get(userId);
                if (senderSocket) {
                    senderSocket.emit('chat message', {
                        senderId: userId,
                        message: msg.message,
                        timestamp: new Date()
                    });
                }
            })
            .catch(error => console.error('Error handling direct message:', error));
        }
    });
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false } // set to true if using HTTPS
}));

// Make user available in all EJS templates
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

// Set view engine
app.use(expressLayouts);
app.set('layout', 'layout');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Database connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'cinepilot',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Authentication middleware
const isAuthenticated = (req, res, next) => {
  if (req.session.userId) {
    return next();
  }
  // Check if the request is likely an API request expecting JSON
  if (req.accepts('json')) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Authentication required.' });
  }
  // Otherwise, redirect to login page for page requests
  res.redirect('/login');
};

// Create necessary directories
const uploadDir = 'public/uploads/profile_pictures';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Serve static files
app.use(express.static('public'));

// Create a router for social routes
const socialRouter = express.Router();

// Apply isAuthenticated middleware to all social routes
socialRouter.use(isAuthenticated);

// Define social API routes using the router (Prioritize API routes)

// API endpoint to get all watch parties (This will now be the JSON endpoint)
socialRouter.get('/watch-parties/api', isAuthenticated, async (req, res) => {
  console.log('@@@ Attempting to fetch ALL watch parties API @@@'); // Added for debugging
  const userId = req.session.userId;
  console.log('Received request for /social/watch-parties/api'); // Log route entry
  try {
    const [parties] = await pool.query(`
      SELECT wp.*, m.title as movie_title, m.image_url as movie_poster, u.username as host_name
      FROM WatchParties wp
      JOIN Movies m ON wp.movie_id = m.movie_id
      JOIN Users u ON wp.host_id = u.user_id
      ORDER BY wp.scheduled_time DESC
    `);

    // Add isHost flag
    parties.forEach(party => {
        party.isHost = party.host_id === userId;
    });

    res.json(parties); // Return JSON data
  } catch (error) {
    console.error('Error fetching all watch parties:', error);
    // Add detailed error logging
    console.error('Detailed error fetching all watch parties:', error);
    res.status(500).json({ error: 'Failed to fetch watch parties', details: error.message }); // Log error details
  }
});

// GET route for user's watch parties
socialRouter.get('/my-watch-parties', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  console.log('Received request for /social/my-watch-parties');
  try {
    const [parties] = await pool.query(`
      SELECT wp.*, m.title as movie_title
      FROM WatchParties wp
      JOIN Movies m ON wp.movie_id = m.movie_id
      WHERE wp.host_id = ? OR wp.party_id IN (SELECT party_id FROM WatchPartyParticipants WHERE user_id = ?)
      ORDER BY wp.scheduled_time DESC
    `, [userId, userId]);
    res.json(parties);
  } catch (error) {
    console.error('Error fetching user watch parties:', error);
    // Add detailed error logging
    console.error('Detailed error fetching user watch parties:', error);
    res.status(500).json({ error: 'Failed to fetch user watch parties', details: error.message });
  }
});

// POST route to create a watch party
socialRouter.post('/watch-parties', isAuthenticated, async (req, res) => {
  const { movie_id, title, description, scheduled_time, max_participants } = req.body;
  const host_id = req.session.userId;

  if (!movie_id || !title || !scheduled_time || !max_participants) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO WatchParties (movie_id, host_id, title, description, scheduled_time, max_participants) VALUES (?, ?, ?, ?, ?, ?)',
      [movie_id, host_id, title, description || null, scheduled_time, max_participants]
    );
    res.status(201).json({ success: true, partyId: result.insertId });
  } catch (error) {
    console.error('Error creating watch party:', error);
    res.status(500).json({ error: 'Failed to create watch party', details: error.message }); // Log error details
  }
});

// Join watch party
socialRouter.post('/watch-parties/:partyId/join', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const partyId = req.params.partyId;

  try {
    // Check if party exists and is not full
    const [parties] = await pool.query('SELECT * FROM WatchParties WHERE party_id = ?', [partyId]);
    if (parties.length === 0) {
      return res.status(404).json({ success: false, error: 'Watch party not found.' });
    }
    const party = parties[0];

    // Check if user is already a participant or host
    const [existingParticipant] = await pool.query('SELECT * FROM WatchPartyParticipants WHERE party_id = ? AND user_id = ?', [partyId, userId]);
    if (existingParticipant.length > 0 || party.host_id === userId) {
        return res.status(400).json({ success: false, error: 'Already a participant or host.' });
    }

    // Check if party is full
    const [participantCount] = await pool.query('SELECT COUNT(*) as count FROM WatchPartyParticipants WHERE party_id = ?', [partyId]);
    if (participantCount[0].count >= party.max_participants) {
        return res.status(400).json({ success: false, error: 'Watch party is full.' });
    }

    // Add user to participants
    await pool.query('INSERT INTO WatchPartyParticipants (party_id, user_id) VALUES (?, ?)', [partyId, userId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Error joining watch party:', error);
    res.status(500).json({ success: false, error: 'Failed to join party.', details: error.message }); // Log error details
  }
});

// Leave watch party
socialRouter.post('/watch-parties/:partyId/leave', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const partyId = req.params.partyId;

  try {
    // Assuming a WatchPartyParticipants table exists
    await pool.query('DELETE FROM WatchPartyParticipants WHERE party_id = ? AND user_id = ?', [partyId, userId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error leaving watch party:', error);
    res.status(500).json({ success: false, error: 'Failed to leave party.', details: error.message }); // Log error details
  }
});

// Share watch party
socialRouter.post('/watch-parties/:partyId/invite', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const partyId = req.params.partyId;
  const { inviteEmail } = req.body;

  if (!inviteEmail) {
      return res.status(400).json({ error: 'Missing invite email/username.' });
  }

  try {
      // Find the user to invite
      const [users] = await pool.query('SELECT user_id, username FROM Users WHERE email = ? OR username = ?', [inviteEmail, inviteEmail]);

      if (users.length === 0) {
          return res.status(404).json({ error: 'User not found.' });
      }
      const invitedUserId = users[0].user_id;

      // Prevent inviting self
      if (invitedUserId === userId) {
          return res.status(400).json({ error: 'Cannot invite yourself.' });
      }

      // Prevent inviting already participating user (host or participant)
      const [existing] = await pool.query(
          'SELECT * FROM WatchPartyParticipants WHERE party_id = ? AND user_id = ?',
          [partyId, invitedUserId]
      );
       const [party] = await pool.query('SELECT host_id FROM WatchParties WHERE party_id = ?', [partyId]);

      if (existing.length > 0 || (party.length > 0 && party[0].host_id === invitedUserId)) {
           return res.status(400).json({ error: 'User is already participating or invited.' }); // Refined error message
      }

      // Insert invitation (assuming an Invitations table exists or we can just use notifications for now)
      // For now, let's just send a notification
       const [hostUser] = await pool.query('SELECT username FROM Users WHERE user_id = ?', [userId]);
       const hostUsername = hostUser.length > 0 ? hostUser[0].username : 'A user';

      await pool.query(
          'INSERT INTO Notifications (user_id, message, link, notification_type) VALUES (?, ?, ?, ?)',
          [invitedUserId, `${hostUsername} invited you to a watch party!`, `/social/watch-parties/${partyId}`, 'watch_party_invite']
      );

      res.json({ success: true });

  } catch (error) {
      console.error('Error sending invitation:', error);
    res.status(500).json({ error: 'Failed to send invitation.', details: error.message }); // Log error details
  }
});

// API endpoint to get all movies (for watch party creation)
socialRouter.get('/api/movies', isAuthenticated, async (req, res) => {
  console.log('Received request for /social/api/movies');
  try {
    const [movies] = await pool.query('SELECT movie_id, title, image_url FROM Movies ORDER BY title');
    res.json(movies);
  } catch (error) {
    console.error('Error fetching movies:', error);
    res.status(500).json({ error: 'Failed to fetch movies', details: error.message });
  }
});

// Add a placeholder route for notifications API
socialRouter.get('/notifications', isAuthenticated, async (req, res) => {
    console.log('Received request for /social/notifications (placeholder)');
    // In a real app, fetch and return user's notifications here
    res.json([]); // Return empty array for now
});

// GET route for single watch party details (Specific route first)
socialRouter.get('/watch-parties/:partyId', isAuthenticated, async (req, res) => {
  const partyId = req.params.partyId;
  const userId = req.session.userId;

  console.log(`Attempting to fetch details for watch party ID: ${partyId} using router`); // Updated log

  try {
    const [parties] = await pool.query(`
      SELECT wp.*, m.title as movie_title, m.image_url as movie_poster, u.username as host_name
      FROM WatchParties wp
      JOIN Movies m ON wp.movie_id = m.movie_id
      JOIN Users u ON wp.host_id = u.user_id
      WHERE wp.party_id = ?
    `, [partyId]);

    if (parties.length === 0) {
      return res.status(404).json({ error: 'Watch party not found' });
    }

    const party = parties[0];

    // Fetch participants
    const [participants] = await pool.query(`
      SELECT u.user_id, u.username as name, u.profile_picture
      FROM WatchPartyParticipants wpp
      JOIN Users u ON wpp.user_id = u.user_id
      WHERE wpp.party_id = ?
    `, [partyId]);

    party.isParticipant = participants.some(p => p.user_id === userId);
    party.current_participants = participants.length;
    party.participants = participants;

    res.json(party);

  } catch (error) {
    console.error('Error fetching watch party details:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET watch parties page (This should be the last route in the social router to avoid conflicts)
socialRouter.get('/', isAuthenticated, async (req, res) => {
    console.log('Received request for /social (watch parties page)');
    res.render('watch-parties', {
        user: req.session.user,
        title: 'Watch Parties'
    });
});

// Mount the social router
app.use('/social', socialRouter);

// User routes
const userRoutes = require('./routes/user');
app.use('/user', isAuthenticated, userRoutes);

// Import chat routes
const chatRoutes = require('./routes/chat');
app.use('/chat', chatRoutes);

// Routes
app.get('/', async (req, res) => {
  try {
    // Fetch featured movies
    const [movies] = await pool.query('SELECT * FROM Movies WHERE status = "NOW_SHOWING" LIMIT 6');
    
    // Fetch featured series
    const [series] = await pool.query('SELECT * FROM Series ORDER BY imdb_rating DESC LIMIT 6');
    
    res.render('index', { 
      user: req.session.user || null,
      movies,
      series
    });
  } catch (error) {
    console.error('Error fetching homepage data:', error);
    res.status(500).send('Server error');
  }
});

// Login routes
app.get('/login', (req, res) => {
  if (req.session.userId) {
    return res.redirect('/');
  }
  res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const [users] = await pool.query('SELECT * FROM Users WHERE email = ?', [email]);
    
    if (users.length === 0) {
      return res.render('login', { error: 'Invalid email or password' });
    }
    
    const user = users[0];
    
    // In a real app, use bcrypt.compare
    // For demo purposes, we'll just compare the hashed password directly
    if (user.password_hash !== password) {
      return res.render('login', { error: 'Invalid email or password' });
    }
    
    req.session.userId = user.user_id;
    req.session.user = {
      id: user.user_id,
      username: user.username,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name
    };
    
    res.redirect('/');
  } catch (error) {
    console.error('Login error:', error);
    res.render('login', { error: 'Server error' });
  }
});

// Register routes
app.get('/register', (req, res) => {
  if (req.session.userId) {
    return res.redirect('/');
  }
  res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
  const { username, email, password, firstName, lastName, phone } = req.body;
  
  try {
    // Check if user already exists
    const [existingUsers] = await pool.query(
      'SELECT * FROM Users WHERE email = ? OR username = ?', 
      [email, username]
    );
    
    if (existingUsers.length > 0) {
      return res.render('register', { error: 'Email or username already exists' });
    }
    
    // In a real app, hash the password with bcrypt
    // const hashedPassword = await bcrypt.hash(password, 10);
    const hashedPassword = password; // For demo only
    
    await pool.query(
      'INSERT INTO Users (username, email, password_hash, first_name, last_name, phone_number) VALUES (?, ?, ?, ?, ?, ?)',
      [username, email, hashedPassword, firstName, lastName, phone]
    );
    
    res.redirect('/login');
  } catch (error) {
    console.error('Registration error:', error);
    res.render('register', { error: 'Server error' });
  }
});

// Logout route
app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

// Movies routes
app.get('/movies', async (req, res) => {
  try {
    const {
      genre,
      rating,
      minDate,
      maxDate,
      minDuration,
      maxDuration,
      status,
      sort = 'release_date',
      order = 'DESC',
      page = 1,
      limit = 12,
      q: searchQuery = ''
    } = req.query;

    let query = 'SELECT DISTINCT m.* FROM Movies m';
    const params = [];
    const conditions = [];

    if (searchQuery) {
      conditions.push('(m.title LIKE ? OR m.description LIKE ?)');
      params.push(`%${searchQuery}%`, `%${searchQuery}%`);
    }

    if (genre) {
      query += ' JOIN MovieGenres mg ON m.movie_id = mg.movie_id';
      conditions.push('mg.genre = ?');
      params.push(genre);
    }

    if (rating) {
      conditions.push('m.rating = ?');
      params.push(rating);
    }

    if (minDate) {
      conditions.push('m.release_date >= ?');
      params.push(minDate);
    }

    if (maxDate) {
      conditions.push('m.release_date <= ?');
      params.push(maxDate);
    }

    if (minDuration) {
      conditions.push('m.duration_minutes >= ?');
      params.push(minDuration);
    }

    if (maxDuration) {
      conditions.push('m.duration_minutes <= ?');
      params.push(maxDuration);
    }

    if (status) {
      conditions.push('m.status = ?');
      params.push(status);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    // Add sorting
    const validSortFields = ['release_date', 'title', 'duration_minutes', 'imdb_rating'];
    const validOrders = ['ASC', 'DESC'];
    const sortField = validSortFields.includes(sort) ? sort : 'release_date';
    const sortOrder = validOrders.includes(order.toUpperCase()) ? order.toUpperCase() : 'DESC';
    query += ` ORDER BY ${sortField} ${sortOrder}`;

    // Add pagination
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 12;
    const offset = (pageNum - 1) * limitNum;
    query += ' LIMIT ? OFFSET ?';
    params.push(limitNum, offset);

    const [movies] = await pool.query(query, params);
    
    // Get total count for pagination
    const [totalCount] = await pool.query(
      'SELECT COUNT(DISTINCT m.movie_id) as total FROM Movies m' + 
      (conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : ''),
      params.slice(0, -2)
    );

    res.render('movies', {
      user: req.session.user || null,
      movies,
      filters: req.query || {},
      searchQuery,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(totalCount[0].total / limitNum),
        totalItems: totalCount[0].total
      }
    });
  } catch (error) {
    console.error('Error fetching movies:', error);
    res.status(500).send('Server error');
  }
});

app.get('/movies/:id', async (req, res) => {
  try {
    // Get movie details
    const [movies] = await pool.query('SELECT * FROM Movies WHERE movie_id = ?', [req.params.id]);
    
    if (movies.length === 0) {
      return res.status(404).render('error', { 
        message: 'Movie not found',
        error: {}
      });
    }
    
    const movie = movies[0];
    
    // Get genres
    const [genres] = await pool.query('SELECT genre FROM MovieGenres WHERE movie_id = ?', [req.params.id]);
    movie.genres = genres.map(g => g.genre);
    
    // Get showtimes
    const [showtimes] = await pool.query(`
      SELECT s.*, t.name as theater_name 
      FROM Showtimes s
      JOIN Theaters t ON s.theater_id = t.theater_id
      WHERE s.movie_id = ?
        AND (s.show_date > CURDATE() OR (s.show_date = CURDATE() AND s.show_time > CURTIME()))
      ORDER BY s.show_date, s.show_time
    `, [req.params.id]);

    // Get cast
    const [cast] = await pool.query('SELECT * FROM Cast WHERE movie_id = ?', [req.params.id]);
    
    // Get reviews
    const [reviews] = await pool.query(`
      SELECT r.*, u.username 
      FROM Reviews r
      JOIN Users u ON r.user_id = u.user_id
      WHERE r.movie_id = ?
      ORDER BY r.created_at DESC
    `, [req.params.id]);

    // Get tags
    const [tags] = await pool.query('SELECT tag FROM MovieTags WHERE movie_id = ?', [req.params.id]);

    // Get similar movies based on genres
    const [similarMovies] = await pool.query(`
      SELECT DISTINCT m.* 
      FROM Movies m
      JOIN MovieGenres mg ON m.movie_id = mg.movie_id
      WHERE mg.genre IN (SELECT genre FROM MovieGenres WHERE movie_id = ?)
      AND m.movie_id != ?
      LIMIT 4
    `, [req.params.id, req.params.id]);
    
    res.render('movie-detail', {
      user: req.session.user || null,
      movie,
      showtimes,
      cast,
      reviews,
      genres: movie.genres,
      tags: tags.map(t => t.tag),
      similarMovies
    });
  } catch (error) {
    console.error('Error fetching movie details:', error);
    res.status(500).render('error', { 
      message: 'Error loading movie details',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
});

// My bookings route
app.get('/my-bookings', isAuthenticated, async (req, res) => {
  try {
    const [bookings] = await pool.query(`
      SELECT b.*, s.show_date, s.show_time, m.title as movie_title, t.name as theater_name, m.image_url as movie_poster
      FROM Bookings b
      JOIN Showtimes s ON b.showtime_id = s.showtime_id
      JOIN Movies m ON s.movie_id = m.movie_id
      JOIN Theaters t ON s.theater_id = t.theater_id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
    `, [req.session.userId]);
    
    res.render('my-bookings', { 
      user: req.session.user,
      bookings
    });
  } catch (error) {
    console.error('Error fetching bookings:', error);
    res.status(500).send('Server error');
  }
});

// Add Movie page
app.get('/add-movie', isAuthenticated, (req, res) => {
  // Render the add-movie template, which now handles both movies and series
  res.render('add-movie', { user: req.session.user, error: null });
});

// Route to handle adding both movies and series
app.post('/add-item', isAuthenticated, async (req, res) => {
  console.log('Received form data:', req.body); // Temporary log to inspect received data
  const { itemType, title, genres, language, subtitles, description, image_url, trailer_url, imdb_rating, rotten_tomatoes_rating } = req.body;

  // Common required fields validation
  if (!itemType || !title || !language || !description || !image_url) {
      return res.render('add-movie', {
          user: req.session.user,
          error: 'Please fill in all required common fields',
          formData: req.body
      });
  }

    // Function to convert YouTube watch URL to embed URL
    const convertToEmbedUrl = (url) => {
        if (!url) return null;
        const regExp = /^(?:https?:)?(?:\/\/)?(?:www\.)?(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})(?:\S+)?$/;
        const match = url.match(regExp);
        if (match && match[1]) {
            return `https://www.youtube.com/embed/${match[1]}`;
        }
        return url; // Return original URL if not a recognized YouTube watch URL
    };

    const embed_trailer_url = convertToEmbedUrl(trailer_url);

  try {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      if (itemType === 'movie') {
        const { release_date, duration_minutes, rating, status } = req.body;

        // Movie specific required fields validation
        if (!release_date || !duration_minutes || !rating || !status) {
             await connection.rollback();
             connection.release();
             return res.render('add-movie', {
                 user: req.session.user,
                 error: 'Please fill in all required movie fields',
                 formData: req.body
             });
         }

        // Insert movie
        const [result] = await connection.query(
          `INSERT INTO Movies (
            title, release_date, duration_minutes, rating, status,
            language, subtitles, description, image_url, trailer_url,
            imdb_rating, rotten_tomatoes_rating
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            title,
            release_date,
            parseInt(duration_minutes),
            rating,
            status,
            language,
            subtitles || null,
            description,
            image_url,
            embed_trailer_url || null, // Use converted URL
            imdb_rating ? parseFloat(imdb_rating) : null,
            rotten_tomatoes_rating ? parseInt(rotten_tomatoes_rating) : null
          ]
        );

        const itemId = result.insertId;

        // Insert genres for movie
        if (genres && Array.isArray(genres) && genres.length > 0) {
          const genreValues = genres.map(genre => [itemId, genre]);
          await connection.query(
            'INSERT INTO MovieGenres (movie_id, genre) VALUES ?',
            [genreValues]
          );
        }

        // Insert tags for movie
        if (req.body.tags) {
          const tagList = req.body.tags.split(',').map(tag => tag.trim()).filter(tag => tag);
          if (tagList.length > 0) {
            const tagValues = tagList.map(tag => [itemId, tag]);
            await connection.query(
              'INSERT INTO MovieTags (movie_id, tag) VALUES ?',
              [tagValues]
            );
          }
        }

        await connection.commit();
        connection.release();
        res.redirect('/movies'); // Redirect to movies list

      } else if (itemType === 'series') {
        const { start_date, end_date, num_seasons, num_episodes, series_status } = req.body;

         // Series specific required fields validation (end_date is optional)
        if (!start_date || !num_seasons || !num_episodes || !series_status) {
             await connection.rollback();
             connection.release();
             return res.render('add-movie', {
                 user: req.session.user,
                 error: 'Please fill in all required series fields',
                 formData: req.body
             });
         }

        // Insert series
        const [result] = await connection.query(
          `INSERT INTO Series (
            title, start_date, end_date, num_seasons, num_episodes, status,
            language, subtitles, description, image_url, trailer_url,
            imdb_rating, rotten_tomatoes_rating
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            title,
            start_date,
            end_date || null, // end_date can be null if ongoing
            parseInt(num_seasons),
            parseInt(num_episodes),
            series_status,
            language,
            subtitles || null,
            description,
            image_url,
            embed_trailer_url || null, // Use converted URL
            imdb_rating ? parseFloat(imdb_rating) : null,
            rotten_tomatoes_rating ? parseInt(rotten_tomatoes_rating) : null
          ]
        );

        const itemId = result.insertId;

        // Insert genres for series
        if (genres && Array.isArray(genres) && genres.length > 0) {
          const genreValues = genres.map(genre => [itemId, genre]);
          await connection.query(
            'INSERT INTO SeriesGenres (series_id, genre) VALUES ?',
            [genreValues]
          );
        }

        // Insert tags for series
        if (req.body.tags) {
          const tagList = req.body.tags.split(',').map(tag => tag.trim()).filter(tag => tag);
          if (tagList.length > 0) {
            const tagValues = tagList.map(tag => [itemId, tag]);
            await connection.query(
              'INSERT INTO SeriesTags (series_id, tag) VALUES ?',
              [tagValues]
            );
          }
        }

        await connection.commit();
        connection.release();
        res.redirect('/series'); // Redirect to series list

      } else {
          // Invalid item type
          await connection.rollback();
          connection.release();
           return res.render('add-movie', {
                 user: req.session.user,
                 error: 'Invalid item type selected.',
                 formData: req.body
             });
      }

    } catch (error) {
      await connection.rollback();
      console.error('Error in transaction:', error);
      throw error;
    } finally {
      // Connection released in the try/catch blocks above
    }
  } catch (error) {
    console.error('Error adding item:', error);
    res.render('add-movie', {
      user: req.session.user,
      error: 'Failed to add item. Please check all required fields and try again.',
      formData: req.body
    });
  }
});

// All Bookings page
app.get('/all-bookings', isAuthenticated, async (req, res) => {
  try {
    const [bookings] = await pool.query(`
      SELECT b.*, u.username, s.show_date, s.show_time, m.title as movie_title, t.name as theater_name
      FROM Bookings b
      JOIN Users u ON b.user_id = u.user_id
      JOIN Showtimes s ON b.showtime_id = s.showtime_id
      JOIN Movies m ON s.movie_id = m.movie_id
      JOIN Theaters t ON s.theater_id = t.theater_id
      ORDER BY b.created_at DESC
    `);
    res.render('all-bookings', { user: req.session.user, bookings });
  } catch (error) {
    console.error('Error fetching all bookings:', error);
    res.status(500).send('Server error');
  }
});

// Watchlist routes
app.post('/watchlist/add', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const { movieId } = req.body;
  try {
    // Prevent duplicates
    const [existing] = await pool.query('SELECT * FROM Watchlist WHERE user_id = ? AND movie_id = ?', [userId, movieId]);
    if (existing.length === 0) {
      await pool.query('INSERT INTO Watchlist (user_id, movie_id) VALUES (?, ?)', [userId, movieId]);
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error adding to watchlist:', error);
    res.status(500).json({ success: false });
  }
});

app.post('/watchlist/remove', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const { movieId } = req.body;
  try {
    await pool.query('DELETE FROM Watchlist WHERE user_id = ? AND movie_id = ?', [userId, movieId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error removing from watchlist:', error);
    res.status(500).json({ success: false });
  }
});

app.get('/watchlist', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  try {
    // Fetch movies in watchlist
    const [movies] = await pool.query(`
      SELECT DISTINCT m.*, w.created_at
      FROM Movies m
      JOIN Watchlist w ON m.movie_id = w.movie_id
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC
    `, [userId]);

    // Get genres for each movie
    for (let movie of movies) {
      const [genres] = await pool.query(
        'SELECT genre FROM MovieGenres WHERE movie_id = ?',
        [movie.movie_id]
      );
      movie.genres = genres.map(g => g.genre);
    }

    // Fetch series in watchlist
    const [series] = await pool.query(`
      SELECT DISTINCT s.*, sw.created_at
      FROM Series s
      JOIN SeriesWatchlist sw ON s.series_id = sw.series_id
      WHERE sw.user_id = ?
      ORDER BY sw.created_at DESC
    `, [userId]);

    // TODO: Fetch genres, tags, etc. for series if needed on watchlist page

    res.render('watchlist', {
      user: req.session.user,
      movies,
      series, // Pass series data to the template
      error: null
    });
  } catch (error) {
    console.error('Error fetching watchlist:', error);
    res.render('watchlist', {
      user: req.session.user,
      movies: [],
      series: [], // Pass empty series array on error
      error: 'Error loading watchlist. Please try again.'
    });
  }
});

// Search route
app.get('/search', async (req, res) => {
  const { q: query, type = 'movie', page = 1, limit = 12 } = req.query;
  
  if (!query) {
    return res.redirect('/');
  }

  try {
    if (type === 'movie') {
      // Get total count for pagination
      const [totalCount] = await pool.query(
        'SELECT COUNT(*) as total FROM Movies WHERE title LIKE ? OR description LIKE ?',
        [`%${query}%`, `%${query}%`]
      );

      // Calculate pagination
      const pageNum = parseInt(page) || 1;
      const limitNum = parseInt(limit) || 12;
      const offset = (pageNum - 1) * limitNum;

      const [movies] = await pool.query(
        `SELECT * FROM Movies WHERE title LIKE ? OR description LIKE ? LIMIT ? OFFSET ?`,
        [`%${query}%`, `%${query}%`, limitNum, offset]
      );

      res.render('movies', {
        user: req.session.user,
        movies,
        searchQuery: query,
        searchType: type,
        error: null,
        filters: {},
        pagination: {
          currentPage: pageNum,
          totalPages: Math.ceil(totalCount[0].total / limitNum),
          totalItems: totalCount[0].total
        }
      });
    } else if (type === 'series') {
      // Get total count for pagination
      const [totalCount] = await pool.query(
        'SELECT COUNT(*) as total FROM Series WHERE title LIKE ? OR description LIKE ?',
        [`%${query}%`, `%${query}%`]
      );

      // Calculate pagination
      const pageNum = parseInt(page) || 1;
      const limitNum = parseInt(limit) || 12;
      const offset = (pageNum - 1) * limitNum;

      const [series] = await pool.query(
        `SELECT * FROM Series WHERE title LIKE ? OR description LIKE ? LIMIT ? OFFSET ?`,
        [`%${query}%`, `%${query}%`, limitNum, offset]
      );

      res.render('series', {
        user: req.session.user,
        series,
        searchQuery: query,
        searchType: type,
        error: null,
        filters: {},
        pagination: {
          currentPage: pageNum,
          totalPages: Math.ceil(totalCount[0].total / limitNum),
          totalItems: totalCount[0].total
        }
      });
    } else {
      res.render('error', {
        message: 'Invalid search type.',
        error: { status: 400 }
      });
    }
  } catch (error) {
    console.error('Error performing search:', error);
    res.render('error', {
      message: 'Error performing search.',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
});

// Add review
app.post('/movies/:id/review', isAuthenticated, async (req, res) => {
  const { rating, reviewText } = req.body;
  const movieId = req.params.id;
  const userId = req.session.userId;

  try {
    await pool.query(
      'INSERT INTO Reviews (movie_id, user_id, rating, review_text) VALUES (?, ?, ?, ?)',
      [movieId, userId, rating, reviewText]
    );
    res.redirect(`/movies/${movieId}`);
  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).send('Server error');
  }
});

// Profile page route
app.get('/profile', isAuthenticated, async (req, res) => {
  try {
    // Get user data
    const [users] = await pool.query(
      'SELECT * FROM Users WHERE user_id = ?',
      [req.session.userId]
    );

    if (users.length === 0) {
      return res.status(404).send('User not found');
    }

    const user = users[0];

    // Get user preferences
    const [preferences] = await pool.query(
      'SELECT * FROM UserPreferences WHERE user_id = ?',
      [req.session.userId]
    );

    // Get notifications
    const [notifications] = await pool.query(
      'SELECT * FROM Notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
      [req.session.userId]
    );

    res.render('profile', {
      user: {
        ...user,
        firstName: user.first_name,
        lastName: user.last_name
      },
      userPreferences: preferences[0] || {},
      notifications: notifications || []
    });
  } catch (error) {
    console.error('Error loading profile:', error);
    res.status(500).render('error', {
      message: 'Error loading profile',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
});

// Trending & News page
app.get('/trending-news', async (req, res) => {
  try {
    // 1. Fetch trending movies from TMDb
    const tmdbKey = process.env.TMDB_API_KEY;
    const trendingUrl = `https://api.themoviedb.org/3/trending/movie/week?api_key=${tmdbKey}`;
    const trendingResp = await axios.get(trendingUrl);
    const trendingMovies = trendingResp.data.results.slice(0, 10);

    // 2. Fetch latest movie news from Google News RSS
    const newsUrl = 'https://news.google.com/rss/search?q=movies+OR+film+OR+hollywood&hl=en-US&gl=US&ceid=US:en';
    const newsResp = await axios.get(newsUrl);
    const newsFeed = await xml2js.parseStringPromise(newsResp.data, { explicitArray: false });
    const newsItems = newsFeed.rss.channel.item.slice(0, 8).map(item => ({
      title: item.title,
      link: item.link,
      pubDate: item.pubDate,
      description: item.description
    }));

    // 3. Fetch trailers for trending movies
    const trailers = [];
    for (const movie of trendingMovies) {
      try {
        const videosUrl = `https://api.themoviedb.org/3/movie/${movie.id}/videos?api_key=${tmdbKey}`;
        const videosResp = await axios.get(videosUrl);
        const trailer = (videosResp.data.results || []).find(v => v.type === 'Trailer' && v.site === 'YouTube');
        if (trailer) {
          trailers.push({
            movieTitle: movie.title,
            trailerUrl: `https://www.youtube.com/watch?v=${trailer.key}`,
            poster: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null
          });
        }
      } catch (e) { /* skip if error */ }
    }

    res.render('trending-news', {
      user: req.session.user || null,
      trendingMovies,
      newsItems,
      trailers
    });
  } catch (error) {
    console.error('Error fetching trending/news:', error);
    res.status(500).send('Server error');
  }
});

// Booking page with interactive seat selection
app.get('/book/:showtimeId', isAuthenticated, async (req, res) => {
  try {
    const showtimeId = req.params.showtimeId;
    const userId = req.session.userId;

    console.log(`[DEBUG] Attempting to book for showtimeId: ${showtimeId}`); // Added log

    // Fetch showtime details, including theater_id and movie_id
    const [showtimes] = await pool.query(`
      SELECT s.*, m.title as movie_title, t.name as theater_name, m.movie_id, t.theater_id, m.image_url as movie_poster
      FROM Showtimes s
      JOIN Movies m ON s.movie_id = m.movie_id
      JOIN Theaters t ON s.theater_id = t.theater_id
      WHERE s.showtime_id = ?
    `, [showtimeId]);

    if (showtimes.length === 0) {
      console.log(`[DEBUG] Showtime not found for showtimeId: ${showtimeId}`); // Added log
      return res.status(404).send('Showtime not found');
    }

    const showtime = showtimes[0];
    console.log(`[DEBUG] Showtime details: ${JSON.stringify(showtime)}`); // Added log

    // Fetch seats for the theater
    const [seats] = await pool.query(
      'SELECT seat_id, row_letter, seat_number, seat_type FROM Seats WHERE theater_id = ? ORDER BY row_letter, seat_number',
      [showtime.theater_id]
    );
    console.log(`[DEBUG] Seats fetched for theater ${showtime.theater_id}: ${seats.length} seats`); // Added log

    // Fetch already booked seats for this showtime
    const [bookedSeats] = await pool.query(
      'SELECT seat_id FROM SeatBookings WHERE showtime_id = ?',
      [showtimeId]
    );
    console.log(`[DEBUG] Booked seats for showtime ${showtimeId}: ${bookedSeats.length} seats`); // Added log

    const bookedSeatIds = bookedSeats.map(row => row.seat_id);

    // Organize seats by row for easier rendering
    const seatLayout = {};
    seats.forEach(seat => {
      if (!seatLayout[seat.row_letter]) {
        seatLayout[seat.row_letter] = [];
      }
      seatLayout[seat.row_letter].push({
        seat_id: seat.seat_id,
        seat_number: seat.seat_number,
        seat_type: seat.seat_type,
        isBooked: bookedSeatIds.includes(seat.seat_id)
      });
    });
    console.log(`[DEBUG] Generated seatLayout (rows): ${Object.keys(seatLayout).length}`); // Added log

    res.render('booking', {
        user: req.session.user,
      showtime: showtime,
      seatLayout: seatLayout
    });
  } catch (error) {
    console.error('Error fetching showtime details and seats:', error);
    res.status(500).send('Server error');
  }
});

// The POST /book route handles booking submission
app.post('/book', isAuthenticated, async (req, res) => {
  console.log('Booking for userId:', req.session.userId, 'Body:', req.body);
  let { showtimeId, seatIds } = req.body; // Expecting seatIds array
  const userId = req.session.userId;

  // Validate input
  if (!showtimeId || !seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
    return res.status(400).json({ success: false, message: 'Invalid booking details. Please select seats.' });
  }

  // Ensure seatIds are integers
  seatIds = seatIds.map(id => parseInt(id, 10)).filter(id => !isNaN(id));
  if (seatIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid seat IDs provided.' });
  }

  try {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 1. Verify showtime exists and get price/theater_id
      const [showtimes] = await connection.query(
        'SELECT showtime_id, price, theater_id FROM Showtimes WHERE showtime_id = ?', // Include theater_id
        [showtimeId]
      );

      if (showtimes.length === 0) {
        await connection.rollback();
        return res.status(404).json({ success: false, message: 'Showtime not found' });
      }
      const showtime = showtimes[0];
      const pricePerTicket = Number(showtime.price);
      const numberOfSeats = seatIds.length;
      const totalAmount = pricePerTicket * numberOfSeats;

      // 2. Verify seats are available
      const [bookedSeats] = await connection.query(
        'SELECT seat_id FROM SeatBookings WHERE showtime_id = ? AND seat_id IN (?)',
        [showtimeId, seatIds]
      );

      if (bookedSeats.length > 0) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: 'One or more selected seats are already booked.' });
      }

      // 3. Create booking record
      const [bookingResult] = await connection.query(
        'INSERT INTO Bookings (user_id, showtime_id, number_of_seats, total_amount, booking_status) VALUES (?, ?, ?, ?, "CONFIRMED")',
        [userId, showtimeId, numberOfSeats, totalAmount]
      );

      const bookingId = bookingResult.insertId;

      // 4. Create seat booking records
      const seatBookingValues = seatIds.map(seatId => [bookingId, showtimeId, seatId]);
      await connection.query(
        'INSERT INTO SeatBookings (booking_id, showtime_id, seat_id) VALUES ?',
        [seatBookingValues]
      );

      await connection.commit();
      res.json({ success: true, bookingId: bookingId });
  } catch (error) {
      await connection.rollback();
      console.error('Error in booking transaction:', error);
      res.status(500).json({ success: false, message: 'Failed to process booking.' });
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Error in booking process:', error);
    res.status(500).json({ success: false, message: 'Server error during booking.' });
  }
});

// Series routes
app.get('/series', async (req, res) => {
  try {
    // Basic query to fetch series (can add filtering/pagination later)
    const [series] = await pool.query('SELECT * FROM Series LIMIT 12'); // Adjust limit as needed

    // Fetch user's series watchlist if logged in
    let watchlistSeriesIds = [];
    if (req.session.userId) {
      const [watchlist] = await pool.query('SELECT series_id FROM SeriesWatchlist WHERE user_id = ?', [req.session.userId]);
      watchlistSeriesIds = watchlist.map(item => item.series_id);
    }

    res.render('series', {
      user: req.session.user || null,
      series,
      searchQuery: req.query.q || '',
      watchlistSeriesIds // Pass watchlist series IDs here
    });
  } catch (error) {
    console.error('Error fetching series:', error);
    res.status(500).send('Server error');
  }
});

app.get('/series/:id', async (req, res) => {
  try {
    const seriesId = req.params.id;
    // Fetch series details
    const [series] = await pool.query('SELECT * FROM Series WHERE series_id = ?', [seriesId]);

    if (series.length === 0) {
      return res.status(404).render('error', {
        message: 'Series not found',
        error: {}
      });
    }

    const item = series[0];

    // Fetch genres for series
    const [genres] = await pool.query('SELECT genre FROM SeriesGenres WHERE series_id = ?', [seriesId]);
    item.genres = genres.map(g => g.genre);

    // Fetch tags for series
    const [tags] = await pool.query('SELECT tag FROM SeriesTags WHERE series_id = ?', [seriesId]);
    item.tags = tags.map(t => t.tag);

    // TODO: Re-implement fetching cast, reviews, and similar series once database schema is confirmed/updated
    // Temporarily comment out queries causing errors
    // const [cast] = await pool.query('SELECT * FROM Cast WHERE series_id = ?', [seriesId]); // Assuming series_id column exists
    // const [reviews] = await pool.query(`
    //   SELECT r.*, u.username
    //   FROM Reviews r
    //   JOIN Users u ON r.user_id = u.user_id
    //   WHERE r.series_id = ?
    //   ORDER BY r.created_at DESC
    // `, [seriesId]); // Assuming series_id column exists
    // let similarSeries = [];
    // if (genres.length > 0) {
    //      const genreNames = genres.map(g => g.genre);
    //      [similarSeries] = await pool.query(`
    //          SELECT DISTINCT s.* 
    //          FROM Series s
    //          JOIN SeriesGenres sg ON s.series_id = sg.series_id
    //          WHERE sg.genre IN (?) AND s.series_id != ?
    //          LIMIT 4
    //      `, [genreNames, seriesId]);
    // }

    res.render('series-detail', {
      user: req.session.user || null,
      series: item,
      genres: item.genres, // Pass fetched genres
      tags: item.tags,     // Pass fetched tags
      cast: [],          // Pass empty array temporarily
      reviews: [],    // Pass empty array temporarily
      similarSeries: [] // Pass empty array temporarily
    });

  } catch (error) {
    console.error('Error fetching series details:', error);
    res.status(500).render('error', {
      message: 'Error loading series details',
      error: process.env.NODE_ENV === 'development' ? error : {}
    });
  }
});

// Watchlist routes for Series
app.post('/watchlist/series/add', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const { seriesId } = req.body;
  try {
    // Prevent duplicates
    const [existing] = await pool.query('SELECT * FROM SeriesWatchlist WHERE user_id = ? AND series_id = ?', [userId, seriesId]);
    if (existing.length === 0) {
      await pool.query('INSERT INTO SeriesWatchlist (user_id, series_id) VALUES (?, ?)', [userId, seriesId]);
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error adding series to watchlist:', error);
    res.status(500).json({ success: false });
  }
});

app.post('/watchlist/series/remove', isAuthenticated, async (req, res) => {
  const userId = req.session.userId;
  const { seriesId } = req.body;
  try {
    await pool.query('DELETE FROM SeriesWatchlist WHERE user_id = ? AND series_id = ?', [userId, seriesId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error removing series from watchlist:', error);
    res.status(500).json({ success: false });
  }
});

// Chat API Routes
app.get('/api/chat/users', isAuthenticated, async (req, res) => {
    try {
        const [users] = await pool.query(
            'SELECT user_id, username, profile_picture, last_seen FROM users WHERE user_id != ?',
            [req.session.userId]
        );
        res.json(users);
    } catch (error) {
        console.error('Error fetching chat users:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

app.get('/api/chat/messages/:userId', isAuthenticated, async (req, res) => {
    try {
        const [messages] = await pool.query(
            `SELECT m.*, u.username, u.profile_picture 
             FROM chat_messages m 
             JOIN users u ON m.sender_id = u.user_id 
             WHERE (m.sender_id = ? AND m.recipient_id = ?) 
             OR (m.sender_id = ? AND m.recipient_id = ?)
             ORDER BY m.created_at ASC`,
            [req.session.userId, req.params.userId, req.params.userId, req.session.userId]
        );
        res.json(messages);
    } catch (error) {
        console.error('Error fetching messages:', error);
        res.status(500).json({ error: 'Failed to fetch messages' });
    }
});

app.get('/api/chat/groups', isAuthenticated, async (req, res) => {
    try {
        const [groups] = await pool.query(
            `SELECT g.*, COUNT(gm.user_id) as member_count 
             FROM chat_groups g 
             JOIN group_members gm ON g.group_id = gm.group_id 
             WHERE gm.user_id = ?
             GROUP BY g.group_id`,
            [req.session.userId]
        );
        res.json(groups);
    } catch (error) {
        console.error('Error fetching groups:', error);
        res.status(500).json({ error: 'Failed to fetch groups' });
    }
});

// POST route to create a new chat group
app.post('/api/chat/groups', isAuthenticated, async (req, res) => {
    const { name } = req.body;
    const creatorId = req.session.userId; // Assuming user ID is stored in session

    if (!name) {
        return res.status(400).json({ error: 'Group name is required.' });
    }

    try {
        const connection = await pool.getConnection();
        await connection.beginTransaction();

        try {
            // Insert the new group
            const [groupResult] = await connection.query(
                'INSERT INTO chat_groups (name, creator_id) VALUES (?, ?)',
                [name, creatorId]
            );

            const newGroupId = groupResult.insertId;

            // Add the creator as the first member
            await connection.query(
                'INSERT INTO group_members (group_id, user_id) VALUES (?, ?)',
                [newGroupId, creatorId]
            );

            await connection.commit();
            connection.release();
            res.status(201).json({ success: true, group: { group_id: newGroupId, name: name, member_count: 1 } });

        } catch (error) {
            await connection.rollback();
            connection.release();
            console.error('Error creating chat group:', error);
            res.status(500).json({ error: 'Failed to create group' });
        }
    } catch (error) {
        console.error('Error getting database connection for group creation:', error);
        res.status(500).json({ error: 'Failed to create group' });
    }
});

// GET route to fetch members of a specific group
app.get('/api/chat/groups/:groupId/members', isAuthenticated, async (req, res) => {
    const groupId = req.params.groupId;

    try {
        const [members] = await pool.query(
            `SELECT u.user_id, u.username, u.profile_picture 
             FROM group_members gm
             JOIN users u ON gm.user_id = u.user_id
             WHERE gm.group_id = ?`,
            [groupId]
        );
        res.json(members);
    } catch (error) {
        console.error('Error fetching group members:', error);
        res.status(500).json({ error: 'Failed to fetch group members' });
    }
});

// POST route to update group members (add/remove members)
app.post('/api/chat/groups/:groupId/members', isAuthenticated, async (req, res) => {
    const groupId = req.params.groupId;
    const { userIds } = req.body; // Expecting an array of user IDs that should be in the group

    if (!Array.isArray(userIds)) {
        return res.status(400).json({ error: 'Invalid userIds format.' });
    }

    try {
        const connection = await pool.getConnection();
        await connection.beginTransaction();

        try {
            // Get current members
            const [currentMembers] = await connection.query(
                'SELECT user_id FROM group_members WHERE group_id = ?',
                [groupId]
            );
            const currentMemberIds = currentMembers.map(m => m.user_id);

            // Identify members to add and remove
            const membersToAdd = userIds.filter(id => !currentMemberIds.includes(id));
            const membersToRemove = currentMemberIds.filter(id => !userIds.includes(id));

            // Add new members
            if (membersToAdd.length > 0) {
                const addValues = membersToAdd.map(userId => [groupId, userId]);
                await connection.query(
                    'INSERT INTO group_members (group_id, user_id) VALUES ?',
                    [addValues]
                );
            }

            // Remove old members
            if (membersToRemove.length > 0) {
                await connection.query(
                    'DELETE FROM group_members WHERE group_id = ? AND user_id IN (?)',
                    [groupId, membersToRemove]
                );
            }

            await connection.commit();
            connection.release();
            res.json({ success: true });

        } catch (error) {
            await connection.rollback();
            connection.release();
            console.error('Error updating group members:', error);
            res.status(500).json({ error: 'Failed to update group members' });
        }
    } catch (error) {
        console.error('Error getting database connection for group member update:', error);
        res.status(500).json({ error: 'Failed to update group members' });
    }
});

app.get('/api/chat/groups/:groupId/messages', isAuthenticated, async (req, res) => {
    try {
        const [messages] = await pool.query(
            `SELECT m.*, u.username, u.profile_picture 
             FROM group_messages m 
             JOIN users u ON m.sender_id = u.user_id 
             WHERE m.group_id = ?
             ORDER BY m.created_at ASC`,
            [req.params.groupId]
        );
        res.json(messages);
    } catch (error) {
        console.error('Error fetching group messages:', error);
        res.status(500).json({ error: 'Failed to fetch group messages' });
    }
});

app.post('/api/chat/send', isAuthenticated, async (req, res) => {
    try {
        const { recipientId, groupId, message } = req.body;
        
        if (groupId) {
            // Send group message
            const [result] = await pool.query(
                'INSERT INTO group_messages (group_id, sender_id, message) VALUES (?, ?, ?)',
                [groupId, req.session.userId, message]
            );
            
            const [newMessage] = await pool.query(
                `SELECT m.*, u.username, u.profile_picture 
                 FROM group_messages m 
                 JOIN users u ON m.sender_id = u.user_id 
                 WHERE m.message_id = ?`,
                [result.insertId]
            );
            
            // Get group members
            const [members] = await pool.query(
                'SELECT user_id FROM group_members WHERE group_id = ?',
                [groupId]
            );
            
            // Emit to all group members
            members.forEach(member => {
                const socket = connectedUsers.get(member.user_id);
                if (socket) {
                    socket.emit('new_message', newMessage[0]);
                }
            });
            
            res.json(newMessage[0]);
        } else {
            // Send direct message
            const [result] = await pool.query(
                'INSERT INTO chat_messages (sender_id, recipient_id, message) VALUES (?, ?, ?)',
                [req.session.userId, recipientId, message]
            );
            
            const [newMessage] = await pool.query(
                `SELECT m.*, u.username, u.profile_picture 
                 FROM chat_messages m 
                 JOIN users u ON m.sender_id = u.user_id 
                 WHERE m.message_id = ?`,
                [result.insertId]
            );
            
            // Emit to recipient
            const recipientSocket = connectedUsers.get(recipientId);
            if (recipientSocket) {
                recipientSocket.emit('new_message', newMessage[0]);
            }
            
            res.json(newMessage[0]);
        }
    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ error: 'Failed to send message' });
    }
});

// Add Movie of the Day routes
app.use('/api/movie-of-day', movieOfDayRouter);
app.get('/movie-of-day', (req, res) => {
    res.render('movie-of-day');
});

// Add enhanced movies routes
app.use('/api/enhanced-movies', enhancedMoviesRouter);

// Enhanced Movies page route
app.get('/enhanced-movies', isAuthenticated, (req, res) => {
    res.render('enhanced-movies', {
        title: 'Enhanced Movie Features',
        user: req.session.user
    });
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
}); 