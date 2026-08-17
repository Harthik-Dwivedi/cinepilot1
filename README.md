# CinePilot

A full-stack movie ticket booking application. Users can browse movies and web series, view showtimes across multiple theaters, select individual seats, book tickets, keep a watchlist, write reviews, and chat with other users in real time.

Built with Node.js, Express, MySQL and Socket.IO, with server-rendered EJS views.

## Features

**Booking**

- Seat-level selection with a live seat map per theater
- Bookings are wrapped in a database transaction — seats are re-checked for availability inside the transaction, so the same seat cannot be booked twice under concurrent requests
- A database trigger updates the showtime's available seat count after each booking
- Booking history per user, plus an admin view of all bookings

**Movies and series**

- Movie and series catalogue with search and genre filtering
- Movie detail pages with cast, reviews and showtimes
- Personal watchlist for both movies and series
- User reviews and ratings
- "Movie of the Day" feature
- Trending movies and film news pulled from the TMDB API and Google News RSS

**Real-time chat**

- Direct and group messaging over Socket.IO
- Online/offline presence tracking across connected clients
- Message history persisted to MySQL

**Accounts**

- Registration, login and session management
- Profile pages with picture upload (Multer)

## Tech stack

| Layer | Technology |
|---|---|
| Server | Node.js, Express.js |
| Real-time | Socket.IO |
| Database | MySQL (mysql2, connection pooling) |
| Views | EJS with express-ejs-layouts |
| Auth | express-session |
| External APIs | TMDB, YouTube Data API |

The schema has 40+ tables covering movies, series, theaters, showtimes, seats, bookings, reviews, watchlists, chat and social features, with foreign key constraints throughout.

## Getting started

### Prerequisites

- Node.js 18 or newer
- MySQL 8

### Setup

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/Harthik-Dwivedi/cinepilot1.git
   cd cinepilot1
   npm install
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   Then edit `.env` and fill in your MySQL credentials and API keys.

3. Create the database. On Windows, run `reset_db.bat`. On macOS or Linux:

   ```bash
   mysql -u root -p -e "CREATE DATABASE movie_planner;"
   for f in movies_planner.sql database.sql chat_tables.sql create_series_tables.sql \
            create_seat_tables.sql missing_tables.sql setup_profile_tables.sql \
            social_features.sql enhanced_movie_features.sql enhanced_user_features.sql \
            movie_of_day.sql seed_data.sql populate_seats.sql populate_theater_4_seats.sql \
            add_more_series.sql update_movies.sql; do
     mysql -u root -p --force movie_planner < "$f"
   done
   ```

   `seed_data.sql` adds sample theaters and generates showtimes for the next few days.

4. Start the server:

   ```bash
   npm start
   ```

5. Open <http://localhost:3000>

## Project structure

```
server.js                  Express app, routes, Socket.IO handlers
db.js                      MySQL connection pool
routes/                    Chat, social, user and enhanced-movie routers
middleware/auth.js         Session authentication guard
views/                     EJS templates
public/                    Client-side CSS, JS and images
scripts/                   TMDB import and setup utilities
*.sql                      Schema and seed data
```

## Known limitations

- Passwords are currently stored without hashing — replacing this with bcrypt is the next planned change
- The recommendations endpoint requires existing viewing history and needs to be rewritten with parameterised queries
- Trending news and trailer lookups require valid TMDB and YouTube API keys

## License

MIT
