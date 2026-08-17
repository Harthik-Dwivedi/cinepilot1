// Chat frontend logic for group chat, movie sharing, and online indicators

// State variables (Defined outside DOMContentLoaded)
let selectedUserId = null;
let selectedGroupId = null;
let isGroupChat = false;
let users = [];
let groups = [];
let onlineUsers = new Set();

// DOM Elements (Defined outside DOMContentLoaded, will be assigned inside)
const chatUserList = document.getElementById('chat-user-list'); // Moved here
const chatGroupList = document.getElementById('chat-group-list'); // Moved here
const chatMessagesArea = document.getElementById('chat-messages-area'); // Moved here
const chatInput = document.getElementById('chat-input'); // Moved here
const sendBtn = document.getElementById('send-btn'); // Moved here
const tabUsers = document.getElementById('tab-users'); // Moved here
const tabGroups = document.getElementById('tab-groups'); // Moved here
const createGroupContainer = document.getElementById('create-group-container'); // Moved here
const createGroupBtn = document.getElementById('create-group-btn'); // Moved here
const shareMovieBtn = document.getElementById('share-movie-btn'); // Moved here
const mainUsername = document.getElementById('main-username'); // Moved here
const mainAvatar = document.getElementById('main-avatar'); // Moved here
const chatCard = document.getElementById('floating-chat-card'); // Moved here
const chatModal = document.getElementById('chat-modal-overlay'); // Moved here
const closeChatModal = document.getElementById('close-chat-modal'); // Moved here
const emojiBtn = document.getElementById('emoji-btn'); // Moved here
const emojiPicker = document.getElementById('emoji-picker'); // Moved here

// Initialize socket connection
const socket = io({
    auth: {
        userId: window.currentUserId
    }
});

// Socket event handlers (Defined outside DOMContentLoaded)
socket.on('connect', () => {
    console.log('Connected to chat server');
});

socket.on('user_online', (userId) => {
    onlineUsers.add(userId);
    renderUserList(users); // Pass users to render
});

socket.on('user_offline', (userId) => {
    onlineUsers.delete(userId);
    renderUserList(users); // Pass users to render
});

socket.on('new_message', (message) => {
    if ((message.recipient_id === selectedUserId && !isGroupChat) ||
        (message.group_id === selectedGroupId && isGroupChat)) {
        appendMessage(message);
    }
});

// Core Functions (Defined outside DOMContentLoaded)

// Load users
async function loadUsers() {
    try {
        const response = await fetch('/api/chat/users');
        users = await response.json();
        renderUserList(users);
    } catch (error) {
        console.error('Error loading users:', error);
    }
}

// Render user list with online indicators
function renderUserList(userList) {
    if (!chatUserList) return;

    chatUserList.innerHTML = '';
    userList.forEach(u => {
        const li = document.createElement('li');
        li.className = 'chat-user-item' + (selectedUserId === u.user_id ? ' active' : '');
        // Attach event listener using addEventListener
        li.addEventListener('click', () => selectUser(u.user_id)); // Changed to addEventListener

        const onlineIndicatorHtml = onlineUsers.has(u.user_id) ? '<span class="online-dot"></span>' : '';
        li.innerHTML = `
            <img src="${u.profile_picture || '/images/default-avatar.png'}" class="user-avatar" alt="">
            <div class="user-info">
                <span class="user-name">${onlineIndicatorHtml}${u.username}</span>
                <span class="user-time">${u.last_seen ? new Date(u.last_seen).toLocaleString() : ''}</span>
            </div>
            <span class="online-indicator ${onlineUsers.has(u.user_id) ? 'online' : ''}" data-user-id="${u.user_id}"></span> <!-- Added data-user-id -->
        `;
        chatUserList.appendChild(li);
    });
}

// Select a user
async function selectUser(userId) {
    selectedUserId = userId;
    selectedGroupId = null;
    isGroupChat = false;

    // Update UI
    document.querySelectorAll('.chat-user-item').forEach(item => {
        item.classList.remove('active');
    });
    const selectedUserElement = document.querySelector(`.chat-user-item[data-user-id="${userId}"]`); // Correct selector
    if (selectedUserElement) { // Added null check
        selectedUserElement.classList.add('active');
         // Find selected user object to get avatar and username
        const user = users.find(u => u.user_id === userId);
        if (user && mainAvatar && mainUsername) { // Added null checks
            mainAvatar.src = user.profile_picture || '/images/default-avatar.png';
            mainUsername.textContent = user.username;
        }
    }

    // Load messages
    await loadMessages();

    // Show share movie button
    if (shareMovieBtn) shareMovieBtn.style.display = 'block'; // Added null check
    // Hide create group button
    if (createGroupContainer) createGroupContainer.style.display = 'none'; // Added null check
}

// Load messages
async function loadMessages() {
    if (!selectedUserId && !selectedGroupId) return; // Check if a chat is selected
    if (!chatMessagesArea) return; // Ensure messages area exists

    try {
        const url = isGroupChat
            ? `/api/chat/groups/${selectedGroupId}/messages`
            : `/api/chat/messages/${selectedUserId}`;

        const response = await fetch(url);
        const messages = await response.json();

        chatMessagesArea.innerHTML = '';
        messages.forEach(appendMessage);

        // Scroll to bottom
        chatMessagesArea.scrollTop = chatMessagesArea.scrollHeight;
    } catch (error) {
        console.error('Error loading messages:', error);
    }
}

// Append message to chat area
function appendMessage(message) {
    if (!chatMessagesArea) return; // Ensure messages area exists

    const isCurrentUser = message.sender_id === window.currentUserId;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isCurrentUser ? 'sent' : 'received'}`;

    const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    messageDiv.innerHTML = `
        <div class="message-content">
            ${message.message}
        </div>
        <div class="message-time">
            ${time}
        </div>
    `; // Corrected structure for time

    chatMessagesArea.appendChild(messageDiv);
    chatMessagesArea.scrollTop = chatMessagesArea.scrollHeight;
}

// Send message
async function sendMessage() {
    if (!chatInput || !chatInput.value.trim() || (!selectedUserId && !selectedGroupId)) return; // Added checks

    const messageContent = chatInput.value.trim();

    try {
        const response = await fetch('/api/chat/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                recipientId: selectedUserId,
                groupId: selectedGroupId,
                message: messageContent // Use messageContent
            })
        });

        const data = await response.json();

        if (response.ok) { // Check if response was successful
            // Message should be appended via socket.io 'new_message' event
             chatInput.value = '';
        } else {
             console.error('Error sending message:', data.error);
        }
    } catch (error) {
        console.error('Error sending message:', error);
    }
}

// Load groups
async function loadGroups() {
     if (!chatGroupList) return; // Ensure group list exists
    try {
        const response = await fetch('/api/chat/groups');
        groups = await response.json();
        renderGroupList(groups);
    } catch (error) {
        console.error('Error loading groups:', error);
    }
}

// Render group list
function renderGroupList(groupList) { // Pass groupList
    if (!chatGroupList) return; // Ensure group list exists
    chatGroupList.innerHTML = '';
    groupList.forEach(g => {
        const li = document.createElement('li');
        li.className = 'chat-user-item' + (selectedGroupId === g.group_id ? ' active' : '');
        // Attach event listener using addEventListener
         li.addEventListener('click', () => selectGroup(g.group_id)); // Changed to addEventListener

        li.innerHTML = `
            <img src="${g.group_avatar || '/images/group-avatar.png'}" class="user-avatar" alt="">
            <div class="user-info">
                <span class="user-name">${g.name}</span>
                 <span class="user-time">${g.member_count} members</span> <!-- Show member count -->
            </div>
             <button class="btn btn-sm btn-outline-secondary manage-group-btn" data-group-id="${g.group_id}" style="margin-left:8px;">Manage</button>
        `;
        chatGroupList.appendChild(li);
    });
     // Add event listeners for manage buttons after rendering
     document.querySelectorAll('.manage-group-btn').forEach(btn => {
       btn.addEventListener('click', (e) => {
         e.stopPropagation();
         const groupId = btn.getAttribute('data-group-id');
         const group = groups.find(g => g.group_id == groupId); // Find group object
         if(group) openGroupMemberModal(group); // Open modal if group found
       });
     });
}

// Select a group
async function selectGroup(groupId) {
    selectedGroupId = groupId;
    selectedUserId = null;
    isGroupChat = true;

    // Update UI
     document.querySelectorAll('.chat-user-item').forEach(item => {
        item.classList.remove('active');
    });
    const selectedGroupElement = document.querySelector(`.chat-user-item[data-group-id="${groupId}"]`); // Correct selector
     if (selectedGroupElement) { // Added null check
         selectedGroupElement.classList.add('active');
          // Find selected group object to get avatar and name
         const group = groups.find(g => g.group_id === groupId);
         if (group && mainAvatar && mainUsername) { // Added null checks
             mainAvatar.src = group.group_avatar || '/images/group-avatar.png';
             mainUsername.textContent = group.name;
         }
     }

    // Load messages
    await loadMessages();

    // Hide share movie button
    if (shareMovieBtn) shareMovieBtn.style.display = 'none'; // Added null check
     // Show create group button (stays visible)
     if (createGroupContainer) createGroupContainer.style.display = 'block'; // Added null check
}

// Load messages for a group (This function is redundant, consolidated into loadMessages)
// async function loadGroupMessages() { ... }

// Movie Sharing Modal Logic (Functions defined outside DOMContentLoaded)
const movieShareModal = document.getElementById('movie-share-modal'); // Corrected ID
const closeMovieModal = document.querySelector('#movie-share-modal .btn-close'); // Use querySelector for close button
const movieSearchInput = document.getElementById('movie-search-input');
const movieList = document.getElementById('movie-list');
let allMovies = [];

// Group Member Management Modal Logic (Functions defined outside DOMContentLoaded)
const groupMemberModal = document.getElementById('group-member-modal'); // Corrected ID
const closeGroupModal = document.querySelector('#group-member-modal .btn-close'); // Use querySelector for close button
const groupUserListModal = document.getElementById('group-user-list'); // Renamed to avoid conflict
const saveGroupMembersBtn = document.getElementById('save-group-members');
let currentGroupId = null;
let groupMembers = []; // Members of the currently managed group
let allUsersForGroup = []; // All users fetched for group management

// Functions related to group member modal
async function openGroupMemberModal(group) {
  if (!groupMemberModal || !groupUserListModal) return; // Added null checks
   currentGroupId = group.group_id;
   groupMemberModal.style.display = 'block'; // Changed to block for modal display
   groupUserListModal.innerHTML = '<div style="text-align:center;padding:20px;">Loading...</div>';
   // Fetch all users (including current user) - ensure this endpoint returns all users needed for group management
   try {
       const response = await fetch('/api/chat/users?all=true'); // Assuming an endpoint that returns all users
       allUsersForGroup = await response.json();
       // Fetch current group members
       const membersResponse = await fetch(`/api/chat/groups/${currentGroupId}/members`); // Assuming this endpoint exists
       const membersData = await membersResponse.json();
       groupMembers = membersData.map(m => m.user_id);
       renderGroupUserList(allUsersForGroup, groupMembers);
   } catch (error) {
       console.error('Error loading group members modal data:', error);
       if(groupUserListModal) groupUserListModal.innerHTML = '<div style="text-align:center;padding:20px;color:red;">Error loading users.</div>';
   }
}

function renderGroupUserList(usersToRender, currentMembers) {
  if (!groupUserListModal) return; // Added null check
  groupUserListModal.innerHTML = '';
  usersToRender.forEach(user => {
    const div = document.createElement('div');
    div.style = 'display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #eee;'; // Added border
    div.innerHTML = `
      <input type="checkbox" class="group-user-checkbox" data-user-id="${user.user_id}" ${currentMembers.includes(user.user_id) ? 'checked' : ''}>
      <img src="${user.profile_picture || '/images/default-avatar.png'}" style="width:28px;height:28px;border-radius:50%; object-fit: cover;"> <!-- Added object-fit -->
      <span>${user.username}</span>
    `;
    groupUserListModal.appendChild(div);
  });
}

// Event listener for saving group members
if(saveGroupMembersBtn) { // Added null check
    saveGroupMembersBtn.addEventListener('click', async () => {
      const checkboxes = document.querySelectorAll('#group-user-modal .group-user-checkbox'); // Scoped selector
      const selectedUserIds = Array.from(checkboxes).filter(cb => cb.checked).map(cb => parseInt(cb.getAttribute('data-user-id'), 10)); // Parse IDs
      if (currentGroupId) {
         try {
           const response = await fetch(`/api/chat/groups/${currentGroupId}/members`, {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({ userIds: selectedUserIds })
           });
            const data = await response.json();
           if (response.ok) {
             if(groupMemberModal) groupMemberModal.style.display = 'none';
             loadGroups(); // Reload groups to update member count
           } else {
              console.error('Error saving group members:', data.error);
           }
         } catch(error) {
            console.error('Error saving group members:', error);
         }
      }
    });
}

// Create a new group
async function createGroup() {
  const groupName = prompt('Enter group name:');
  if (!groupName) return;
  try {
     const response = await fetch('/api/chat/groups', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ name: groupName })
     });
     const data = await response.json();
     if (response.ok) {
       loadGroups(); // Reload groups list
     } else {
        console.error('Error creating group:', data.error);
     }
  } catch(error) {
     console.error('Error creating group:', error);
  }
}

// Join a group (Placeholder function, actual logic needed)
function joinGroup(groupId) {
   console.log('Joining group:', groupId);
   // Implement join logic here, likely involving an API call
}

// Leave a group (Placeholder function, actual logic needed)
function leaveGroup(groupId) {
   console.log('Leaving group:', groupId);
   // Implement leave logic here, likely involving an API call
}

// Functions related to movie sharing modal
async function openMovieShareModal() {
   if(!movieShareModal) return; // Added null check
   movieShareModal.style.display = 'block'; // Changed to block
   if(movieSearchInput) movieSearchInput.value = '';
   if(movieList) movieList.innerHTML = '<div style="text-align:center;padding:20px;">Loading...</div>';
   try {
      const response = await fetch('/social/api/movies'); // Assuming this endpoint exists
      allMovies = await response.json();
      renderMovieList(allMovies);
   } catch(error) {
      console.error('Error loading movies for sharing:', error);
      if(movieList) movieList.innerHTML = '<div style="text-align:center;padding:20px;color:red;">Error loading movies.</div>';
   }
}

function renderMovieList(moviesToRender) {
  if (!movieList) return; // Added null check
  movieList.innerHTML = '';
  if (moviesToRender.length === 0) {
    movieList.innerHTML = '<div style="text-align:center;padding:20px;">No movies found.</div>';
    return;
  }
  moviesToRender.forEach(movie => {
    const div = document.createElement('div');
    div.className = 'movie-list-item';
    div.style = 'display:flex;align-items:center;gap:12px;padding:8px 0;cursor:pointer;border-bottom:1px solid #f0f0f0;';
    div.innerHTML = `
      <img src="${movie.image_url || '/images/default-movie.png'}" style="width:40px;height:60px;object-fit:cover;border-radius:6px;">
      <span style="font-weight:500;">${movie.title}</span>
    `;
    div.addEventListener('click', () => { // Changed to addEventListener
      sendMovieMessage(movie);
       if(movieShareModal) movieShareModal.style.display = 'none';
    });
    movieList.appendChild(div);
  });
}

async function sendMovieMessage(movie) {
    if (!selectedUserId && !selectedGroupId) return; // Check if a chat is selected
    const message = {
        recipientId: selectedUserId,
        groupId: selectedGroupId,
        message: JSON.stringify({ type: 'movie', movie_id: movie.movie_id, title: movie.title, image_url: movie.image_url }) // Store movie details in message
    };

    try {
        const response = await fetch('/api/chat/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(message)
        });

         const data = await response.json();

         if (response.ok) {
            // Message should be appended via socket.io 'new_message' event
            console.log('Movie message sent', data);
         } else {
             console.error('Error sending movie message:', data.error);
         }
    } catch (error) {
        console.error('Error sending movie message:', error);
    }
}

// Emoji picker functions (Defined outside DOMContentLoaded)
function toggleEmojiPicker() {
    if (!emojiPicker) return; // Added null check
    emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'block' : 'none';
}

function insertEmoji(emoji) {
    if (!chatInput) return; // Added null check
    chatInput.value += emoji;
    chatInput.focus();
}

// Close emoji picker when clicking outside
document.addEventListener('click', (e) => {
    if (!emojiPicker || !emojiBtn) return; // Added null checks
    if (!emojiPicker.contains(e.target) && !emojiBtn.contains(e.target)) {
        emojiPicker.style.display = 'none';
    }
});

// Wait for DOM to be fully loaded to attach listeners and do initial setup
document.addEventListener('DOMContentLoaded', () => {

    // Attach event listeners for chat modal
    if (chatCard && chatModal && closeChatModal) { // Added null checks
        chatCard.addEventListener('click', () => {
            chatModal.style.display = 'flex';
            loadUsers(); // Load users when modal opens
        });

        closeChatModal.addEventListener('click', () => {
            chatModal.style.display = 'none';
             // Reset chat view when closing
             if (mainUsername) mainUsername.textContent = 'Select a user';
             if (mainAvatar) mainAvatar.src = '/images/default-avatar.png';
             if (chatMessagesArea) chatMessagesArea.innerHTML = '';
             selectedUserId = null;
             selectedGroupId = null;
             isGroupChat = false;
             // Switch back to users tab visually
             if(tabUsers && tabGroups) {
                 tabUsers.classList.add('active');
                 tabGroups.classList.remove('active');
             }
             if(chatUserList) chatUserList.style.display = 'block';
             if(chatGroupList) chatGroupList.style.display = 'none';
              if (createGroupContainer) createGroupContainer.style.display = 'none';
              if (shareMovieBtn) shareMovieBtn.style.display = 'none';
        });

        chatModal.addEventListener('click', (e) => {
            if (e.target === chatModal) {
                chatModal.style.display = 'none';
                 // Reset chat view when closing via overlay click
                 if (mainUsername) mainUsername.textContent = 'Select a user';
                 if (mainAvatar) mainAvatar.src = '/images/default-avatar.png';
                 if (chatMessagesArea) chatMessagesArea.innerHTML = '';
                 selectedUserId = null;
                 selectedGroupId = null;
                 isGroupChat = false;
                 // Switch back to users tab visually
                 if(tabUsers && tabGroups) {
                     tabUsers.classList.add('active');
                     tabGroups.classList.remove('active');
                 }
                 if(chatUserList) chatUserList.style.display = 'block';
                 if(chatGroupList) chatGroupList.style.display = 'none';
                 if (createGroupContainer) createGroupContainer.style.display = 'none';
                 if (shareMovieBtn) shareMovieBtn.style.display = 'none';
            }
        });
    }

    // Attach event listeners for tabs (moved inside DOMContentLoaded)
    if (tabUsers && tabGroups && chatUserList && chatGroupList && createGroupContainer) { // Added null checks
        tabUsers.addEventListener('click', () => {
            tabUsers.classList.add('active');
            tabGroups.classList.remove('active');
            chatUserList.style.display = 'block';
            chatGroupList.style.display = 'none';
            createGroupContainer.style.display = 'none';
            mainUsername.textContent = 'Select a user';
            selectedGroupId = null;
            isGroupChat = false;
             if (chatMessagesArea) chatMessagesArea.innerHTML = ''; // Clear messages
             if (shareMovieBtn) shareMovieBtn.style.display = 'none'; // Hide share movie button
            loadUsers();
        });

        tabGroups.addEventListener('click', () => {
            tabGroups.classList.add('active');
            tabUsers.classList.remove('active');
            chatUserList.style.display = 'none';
            chatGroupList.style.display = 'block';
            createGroupContainer.style.display = 'block';
            mainUsername.textContent = 'Select a group';
            selectedUserId = null;
            isGroupChat = true;
             if (chatMessagesArea) chatMessagesArea.innerHTML = ''; // Clear messages
             if (shareMovieBtn) shareMovieBtn.style.display = 'none'; // Hide share movie button
            loadGroups();
        });
    }

    // Attach event listeners for send message
    if (sendBtn && chatInput) { // Added null checks
        sendBtn.addEventListener('click', sendMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    // Attach event listeners for emoji picker button
    if (emojiBtn && emojiPicker) { // Added null checks
         emojiBtn.addEventListener('click', (e) => {
             e.stopPropagation();
             toggleEmojiPicker();
         });
     }

     // Attach event listener for create group button
     if (createGroupBtn) { // Added null check
         createGroupBtn.addEventListener('click', createGroup);
     }

     // Attach event listeners for movie share modal
     if (shareMovieBtn && movieShareModal && closeMovieModal && movieSearchInput && movieList) { // Added null checks
         shareMovieBtn.addEventListener('click', openMovieShareModal);
         closeMovieModal.addEventListener('click', () => { movieShareModal.style.display = 'none'; });
          movieSearchInput.addEventListener('input', function() {
            const q = this.value.toLowerCase();
            renderMovieList(allMovies.filter(m => m.title.toLowerCase().includes(q)));
          });
     }

     // Attach event listeners for group member modal
     if (groupMemberModal && closeGroupModal && groupUserListModal && saveGroupMembersBtn) { // Added null checks
          closeGroupModal.addEventListener('click', () => { groupMemberModal.style.display = 'none'; });
          // Save group members button listener is attached inside the check for saveGroupMembersBtn
     }

    // Initial load of users when the DOM is ready
    // loadUsers(); // Initial load happens when chat modal is opened
});

// Functions related to movie sharing modal (Event listeners attached in DOMContentLoaded)
// ... (Previous movie sharing modal functions are already outside)

// Functions related to group member modal (Event listeners attached in DOMContentLoaded)
// ... (Previous group member modal functions are already outside)

// Functions related to emoji picker (Event listeners attached in DOMContentLoaded)
// ... (Previous emoji picker functions are already outside) 