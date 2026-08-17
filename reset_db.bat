@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==========================================
echo   CinePilot - rebuild the database
echo ==========================================
echo.

where mysql >nul 2>nul
if errorlevel 1 (
  echo [X] mysql.exe is not on your PATH.
  echo     Either add MySQL's bin folder to PATH, or edit this file
  echo     and replace  mysql  below with the full path, e.g.
  echo     "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"
  echo.
  pause
  exit /b 1
)

set /p DBUSER=MySQL user [root]: 
if "%DBUSER%"=="" set DBUSER=root
set /p DBPASS=MySQL password: 
echo.

echo Dropping and recreating movie_planner ...
mysql -u %DBUSER% -p%DBPASS% -e "DROP DATABASE IF EXISTS movie_planner; CREATE DATABASE movie_planner;"
if errorlevel 1 (
  echo [X] Could not connect to MySQL. Check the user/password and that the service is running.
  pause
  exit /b 1
)

for %%F in (
  movies_planner.sql
  database.sql
  chat_tables.sql
  create_series_tables.sql
  create_seat_tables.sql
  missing_tables.sql
  setup_profile_tables.sql
  social_features.sql
  enhanced_movie_features.sql
  enhanced_user_features.sql
  movie_of_day.sql
  seed_data.sql
  populate_seats.sql
  populate_theater_4_seats.sql
  add_more_series.sql
  update_movies.sql
  update_remaining_movies.sql
) do (
  echo   loading %%F
  mysql -u %DBUSER% -p%DBPASS% --force movie_planner < "%%F"
)

echo.
echo ==========================================
mysql -u %DBUSER% -p%DBPASS% -e "SELECT COUNT(*) AS tables_created FROM information_schema.tables WHERE table_schema='movie_planner';"
echo Expected: 40
echo ==========================================
echo.
echo Done. Now run:  npm start
echo Then open:      http://localhost:3000
echo.
pause
