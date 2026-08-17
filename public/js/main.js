// Theme Management
document.addEventListener('DOMContentLoaded', () => {
    // Theme Toggle
    const themeToggle = document.getElementById('theme-toggle');
    const prefersDarkScheme = window.matchMedia('(prefers-color-scheme: dark)');
    
    // Set initial theme
    const currentTheme = localStorage.getItem('theme') || 
        (prefersDarkScheme.matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', currentTheme);
    
    themeToggle.addEventListener('click', () => {
        const newTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    });

    // Add fade-in animation to elements
    const fadeElements = document.querySelectorAll('.movie-card, .navbar, .footer');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('fade-in');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    fadeElements.forEach(element => observer.observe(element));

    // Infinite Scroll for Movie Grid
    const movieGrid = document.querySelector('.movie-grid');
    if (movieGrid) {
        let page = 1;
        const loadMoreMovies = async () => {
            try {
                const response = await fetch(`/api/movies?page=${page}`);
                const movies = await response.json();
                if (movies.length > 0) {
                    movies.forEach(movie => {
                        const movieCard = createMovieCard(movie);
                        movieGrid.appendChild(movieCard);
                        observer.observe(movieCard);
                    });
                    page++;
                }
            } catch (error) {
                console.error('Error loading more movies:', error);
            }
        };

        const infiniteScroll = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                loadMoreMovies();
            }
        });

        const sentinel = document.createElement('div');
        movieGrid.appendChild(sentinel);
        infiniteScroll.observe(sentinel);
    }

    // Skeleton Loading
    const showSkeletonLoading = (container) => {
        const skeleton = document.createElement('div');
        skeleton.className = 'skeleton';
        container.appendChild(skeleton);
    };

    // Chat System Integration
    const chatCard = document.getElementById('floating-chat-card');
    const chatModalOverlay = document.getElementById('chat-modal-overlay');
    const closeChatModal = document.getElementById('close-chat-modal');
    const chatUserList = document.getElementById('chat-user-list');
    const chatGroupList = document.getElementById('chat-group-list');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const emojiBtn = document.getElementById('emoji-btn');
    const emojiPicker = document.getElementById('emoji-picker');
    const shareMovieBtn = document.getElementById('share-movie-btn');
    const movieShareModal = document.getElementById('movieShareModal');
    const closeMovieModal = document.getElementById('close-movie-modal');
    const movieSearchInput = document.getElementById('movie-search-input');
    const movieList = document.getElementById('movie-list');

    if (chatCard) {
        // Toggle chat modal
        chatCard.addEventListener('click', () => {
            chatModalOverlay.style.display = 'flex';
            loadChatUsers();
        });

        // Close chat modal
        closeChatModal.addEventListener('click', () => {
            chatModalOverlay.style.display = 'none';
        });

        // Load chat users
        async function loadChatUsers() {
            try {
                const response = await fetch('/api/chat/users');
                const users = await response.json();
                chatUserList.innerHTML = users.map(user => `
                    <li class="chat-user-item" data-user-id="${user.id}">
                        <img src="${user.profile_picture || '/images/default-avatar.png'}" class="user-avatar" alt="${user.username}">
                        <div class="user-info">
                            <span class="user-name">${user.username}</span>
                            <span class="user-status ${user.online ? 'online' : 'offline'}"></span>
                        </div>
                    </li>
                `).join('');

                // Add click handlers for users
                chatUserList.querySelectorAll('.chat-user-item').forEach(userEl => {
                    userEl.addEventListener('click', () => {
                        const userId = userEl.dataset.userId;
                        loadChatHistory(userId);
                        // Update active state
                        chatUserList.querySelectorAll('.chat-user-item').forEach(el => el.classList.remove('active'));
                        userEl.classList.add('active');
                    });
                });
            } catch (error) {
                console.error('Error loading chat users:', error);
            }
        }

        // Load chat history
        async function loadChatHistory(userId) {
            try {
                const response = await fetch(`/api/chat/history/${userId}`);
                const messages = await response.json();
                const chatMessagesArea = document.getElementById('chat-messages-area');
                chatMessagesArea.innerHTML = messages.map(msg => `
                    <div class="message ${msg.is_self ? 'sent' : 'received'}">
                        <div class="message-content">
                            <div class="message-header">
                                <img src="${msg.profile_picture || '/images/default-avatar.png'}" alt="${msg.username}">
                                <span class="username">${msg.username}</span>
                                <span class="message-time">${new Date(msg.created_at).toLocaleTimeString()}</span>
                            </div>
                            <div class="message-text">${msg.content}</div>
                        </div>
                    </div>
                `).join('');
                chatMessagesArea.scrollTop = chatMessagesArea.scrollHeight;
            } catch (error) {
                console.error('Error loading chat history:', error);
            }
        }

        // Send message
        async function sendMessage() {
            const content = chatInput.value.trim();
            if (!content) return;

            const activeUser = chatUserList.querySelector('.chat-user-item.active');
            if (!activeUser) {
                alert('Please select a user to chat with');
                return;
            }

            try {
                const response = await fetch('/api/chat/send', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        recipient_id: activeUser.dataset.userId,
                        content: content
                    })
                });

                if (response.ok) {
                    chatInput.value = '';
                    loadChatHistory(activeUser.dataset.userId);
                }
            } catch (error) {
                console.error('Error sending message:', error);
            }
        }

        // Event listeners for chat functionality
        sendBtn.addEventListener('click', sendMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendMessage();
            }
        });

        // Emoji picker
        emojiBtn.addEventListener('click', () => {
            emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'block' : 'none';
        });

        // Close emoji picker when clicking outside
        document.addEventListener('click', (e) => {
            if (!emojiBtn.contains(e.target) && !emojiPicker.contains(e.target)) {
                emojiPicker.style.display = 'none';
            }
        });

        // Share movie functionality
        shareMovieBtn.addEventListener('click', () => {
            movieShareModal.style.display = 'flex';
        });

        closeMovieModal.addEventListener('click', () => {
            movieShareModal.style.display = 'none';
        });

        // Movie search functionality
        movieSearchInput.addEventListener('input', async (e) => {
            const query = e.target.value.trim();
            if (query.length < 2) return;

            try {
                const response = await fetch(`/api/movies/search?q=${encodeURIComponent(query)}`);
                const movies = await response.json();
                movieList.innerHTML = movies.map(movie => `
                    <div class="movie-item" data-movie-id="${movie.id}">
                        <img src="${movie.poster_url}" alt="${movie.title}" style="width:50px;height:75px;object-fit:cover;">
                        <div class="movie-info">
                            <h6>${movie.title}</h6>
                            <small>${movie.year}</small>
                        </div>
                    </div>
                `).join('');

                // Add click handlers for movie items
                movieList.querySelectorAll('.movie-item').forEach(item => {
                    item.addEventListener('click', () => {
                        const movieId = item.dataset.movieId;
                        shareMovie(movieId);
                        movieShareModal.style.display = 'none';
                    });
                });
            } catch (error) {
                console.error('Error searching movies:', error);
            }
        });
    }

    // Form Validation Enhancement
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
        form.addEventListener('submit', (e) => {
            if (!form.checkValidity()) {
                e.preventDefault();
                const invalidInputs = form.querySelectorAll(':invalid');
                invalidInputs.forEach(input => {
                    input.classList.add('is-invalid');
                    const feedback = document.createElement('div');
                    feedback.className = 'invalid-feedback';
                    feedback.textContent = input.validationMessage;
                    input.parentNode.appendChild(feedback);
                });
            }
        });
    });

    // Movie Card Creation Helper
    function createMovieCard(movie) {
        const card = document.createElement('div');
        card.className = 'movie-card fade-in';
        card.innerHTML = `
            <img src="${movie.image_url}" alt="${movie.title}" class="card-img-top">
            <div class="card-body">
                <h5 class="card-title">${movie.title}</h5>
                <p class="card-text">${movie.description.substring(0, 100)}...</p>
                <div class="d-flex justify-content-between align-items-center">
                    <span class="badge bg-primary">${movie.genre}</span>
                    <button class="btn btn-primary btn-sm">Book Now</button>
                </div>
            </div>
        `;
        return card;
    }
});