-- Insert more series data
INSERT INTO Series (title, genre, first_air_date, number_of_seasons, number_of_episodes, rating, description, image_url, tmdb_id, imdb_rating, status) VALUES
('Breaking Bad', 'Crime, Drama, Thriller', '2008-01-20', 5, 62, 'TV-MA', 'A high school chemistry teacher turned methamphetamine manufacturer partners with a former student to secure his family\'s financial future.', 'https://m.media-amazon.com/images/M/MV5BMzU5ZGYzNmQtMTdhYy00OGRiLTg0NmQtYjVjNzliZTg1ZGE4XkEyXkFqcGc@._V1_.jpg', '1396', 9.5, 'ENDED'),
('Game of Thrones', 'Action, Adventure, Drama', '2011-04-17', 8, 73, 'TV-MA', 'Nine noble families fight for control over the lands of Westeros, while an ancient enemy returns after being dormant for millennia.', 'https://www.themoviedb.org/t/p/w600_and_h900_bestv2/u3bZgnGQ9T01sWNhyveQz0wH0Hl.jpg', '1399', 8.8, 'ENDED'),
('The Mandalorian', 'Action, Adventure, Fantasy', '2019-11-12', 3, 24, 'TV-14', 'The travels of a lone bounty hunter in the outer reaches of the galaxy, far from the authority of the New Republic.', 'https://m.media-amazon.com/images/M/MV5BNjgxZGM0OWUtZGY1MS00MWRmLTk2N2ItYjQyZTI1OThlZDliXkEyXkFqcGc@._V1_FMjpg_UX1000_.jpg', '82856', 8.7, 'RUNNING'),
('The Last of Us', 'Action, Adventure, Drama', '2023-01-15', 1, 9, 'TV-MA', 'After a global pandemic destroys civilization, a hardened survivor takes charge of a 14-year-old girl who may be humanity\'s last hope.', 'https://www.themoviedb.org/t/p/w600_and_h900_bestv2/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg', '100088', 8.8, 'RUNNING'),
('House of the Dragon', 'Action, Adventure, Drama', '2022-08-21', 1, 10, 'TV-MA', 'The story of House Targaryen set 200 years before the events of Game of Thrones.', 'https://m.media-amazon.com/images/M/MV5BM2QzMGVkNjUtN2Y4Yi00ODMwLTg3YzktYzUxYjJlNjFjNDY1XkEyXkFqcGc@._V1_FMjpg_UX1000_.jpg', '94997', 8.5, 'RUNNING');

-- Insert genres for Breaking Bad
INSERT INTO SeriesGenres (series_id, genre) VALUES
(3, 'Crime'),
(3, 'Drama'),
(3, 'Thriller');

-- Insert genres for Game of Thrones
INSERT INTO SeriesGenres (series_id, genre) VALUES
(4, 'Action'),
(4, 'Adventure'),
(4, 'Drama');

-- Insert genres for The Mandalorian
INSERT INTO SeriesGenres (series_id, genre) VALUES
(5, 'Action'),
(5, 'Adventure'),
(5, 'Fantasy');

-- Insert genres for The Last of Us
INSERT INTO SeriesGenres (series_id, genre) VALUES
(6, 'Action'),
(6, 'Adventure'),
(6, 'Drama');

-- Insert genres for House of the Dragon
INSERT INTO SeriesGenres (series_id, genre) VALUES
(7, 'Action'),
(7, 'Adventure'),
(7, 'Drama'); 