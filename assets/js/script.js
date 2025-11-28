// Supabase Configuration
        const SUPABASE_URL = 'https://bailqroaarcmfuhxypuy.supabase.co';
        const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJhaWxxcm9hYXJjbWZ1aHh5cHV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4OTQ0ODIsImV4cCI6MjA3OTQ3MDQ4Mn0.oNGBSWsgnObknA0hXp0YeWBwr-eMC8A4G5LhbmoXhmw';
        
        // Initialize Supabase
        const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

        // App State
        let currentUser = null;
        let currentChat = null;
        let messageSubscription = null;
        let onlineStatusSubscription = null;

        // DOM Elements
        const screens = {
            welcome: document.getElementById('welcome-screen'),
            signup: document.getElementById('signup-screen'),
            login: document.getElementById('login-screen'),
            mainApp: document.getElementById('main-app-screen')
        };

        // Initialize App
        document.addEventListener('DOMContentLoaded', function() {
            console.log('🚀 Isaichat Real-Time Chat Initialized with Supabase');
            initializeApp();
        });

        async function initializeApp() {
            // Check if user is already logged in
            const { data: { session }, error } = await supabase.auth.getSession();
            
            if (session && session.user) {
                console.log('✅ User session found:', session.user);
                await loadCurrentUser(session.user.id);
                showScreen('mainApp');
                await loadChats();
                setupRealtimeSubscriptions();
            } else {
                console.log('❌ No user session found');
                showScreen('welcome');
            }

            setupEventListeners();
            console.log('✅ App initialized successfully');
        }

        function setupEventListeners() {
            // Welcome screen buttons
            document.getElementById('signup-btn').addEventListener('click', () => {
                showScreen('signup');
            });
            
            document.getElementById('login-btn').addEventListener('click', () => {
                showScreen('login');
            });

            // Auth switching
            document.getElementById('switch-to-login').addEventListener('click', () => {
                showScreen('login');
            });
            
            document.getElementById('switch-to-signup').addEventListener('click', () => {
                showScreen('signup');
            });

            // Form submissions
            document.getElementById('signup-form').addEventListener('submit', handleSignup);
            document.getElementById('login-form').addEventListener('submit', handleLogin);

            // Profile preview
            document.getElementById('signup-name').addEventListener('input', updateProfilePreview);

            // Password strength indicator
            document.getElementById('signup-password').addEventListener('input', updatePasswordStrength);

            // Chat functionality
            document.getElementById('send-message').addEventListener('click', sendMessage);
            document.getElementById('message-input').addEventListener('keypress', (e) => {
                if (e.key === 'Enter') sendMessage();
            });

            document.getElementById('back-to-chats').addEventListener('click', () => {
                showView('chats');
            });

            // App navigation
            document.querySelectorAll('.nav-item').forEach(item => {
                item.addEventListener('click', (e) => {
                    e.preventDefault();
                    const view = item.getAttribute('data-view');
                    showView(view);
                    
                    // Update active nav item
                    document.querySelectorAll('.nav-item').forEach(nav => {
                        nav.classList.remove('active');
                    });
                    item.classList.add('active');
                });
            });

            // Friend search
            document.getElementById('friend-search').addEventListener('input', searchUsers);
            
            // Search options
            document.querySelectorAll('.search-option-btn').forEach(btn => {
                btn.addEventListener('click', function() {
                    document.querySelectorAll('.search-option-btn').forEach(b => b.classList.remove('active'));
                    this.classList.add('active');
                    document.getElementById('friend-search').placeholder = 
                        this.dataset.type === 'email' ? 'Search by email...' : 'Search by phone number...';
                    document.getElementById('friend-search').value = '';
                    document.getElementById('users-list').innerHTML = `
                        <div class="empty-state">
                            <i class="fas fa-search"></i>
                            <h3>Find Friends</h3>
                            <p>Search for friends using their ${this.dataset.type === 'email' ? 'email address' : 'phone number'}</p>
                        </div>
                    `;
                });
            });

            document.getElementById('logout-btn').addEventListener('click', handleLogout);
            document.getElementById('edit-profile').addEventListener('click', () => {
                alert('🎨 Edit Profile feature coming soon!');
            });
        }

        // Profile Preview
        function updateProfilePreview() {
            const name = document.getElementById('signup-name').value.trim();
            const avatarPreview = document.getElementById('profile-avatar-preview');
            const namePreview = document.getElementById('profile-name-preview');
            
            if (name) {
                avatarPreview.textContent = name.charAt(0).toUpperCase();
                namePreview.textContent = name;
            } else {
                avatarPreview.textContent = 'U';
                namePreview.textContent = 'User';
            }
        }

        // Real-time Subscriptions
        function setupRealtimeSubscriptions() {
            if (!currentUser) return;

            // Subscribe to new messages
            messageSubscription = supabase
                .channel('messages')
                .on('postgres_changes', 
                    { 
                        event: 'INSERT', 
                        schema: 'public', 
                        table: 'messages',
                        filter: `receiver_id=eq.${currentUser.id}`
                    }, 
                    (payload) => {
                        console.log('New message received:', payload);
                        if (currentChat && payload.new.sender_id === currentChat.partner.id) {
                            displayMessage(payload.new);
                            markMessageAsRead(payload.new.id);
                        }
                        loadChats(); // Refresh chats list
                    }
                )
                .subscribe();

            // Subscribe to online status changes
            onlineStatusSubscription = supabase
                .channel('online_status')
                .on('postgres_changes',
                    {
                        event: 'UPDATE',
                        schema: 'public',
                        table: 'profiles'
                    },
                    (payload) => {
                        if (currentChat && payload.new.id === currentChat.partner.id) {
                            updateChatUserStatus(payload.new);
                        }
                        loadChats(); // Refresh online status in chats list
                    }
                )
                .subscribe();
        }

        // Screen Management
        function showScreen(screenName) {
            console.log('🔄 Showing screen:', screenName);
            Object.values(screens).forEach(screen => {
                screen.classList.remove('active');
            });
            screens[screenName].classList.add('active');
        }

        function showView(viewName) {
            console.log('🔄 Showing view:', viewName);
            
            // Hide all views
            document.querySelectorAll('.app-view').forEach(view => {
                view.classList.remove('active');
            });
            
            // Show target view
            const targetView = document.getElementById(`${viewName}-view`);
            if (targetView) {
                targetView.classList.add('active');
            }
        }

        // Password Strength Indicator
        function updatePasswordStrength() {
            const password = document.getElementById('signup-password').value;
            const strengthBar = document.getElementById('password-strength-bar');
            
            let strength = 0;
            let color = '#e74c3c'; // Red
            
            if (password.length >= 6) strength += 25;
            if (password.match(/[a-z]/) && password.match(/[A-Z]/)) strength += 25;
            if (password.match(/\d/)) strength += 25;
            if (password.match(/[^a-zA-Z\d]/)) strength += 25;
            
            if (strength >= 75) {
                color = '#27ae60'; // Green
            } else if (strength >= 50) {
                color = '#f39c12'; // Orange
            } else if (strength >= 25) {
                color = '#e67e22'; // Dark orange
            }
            
            strengthBar.style.width = `${strength}%`;
            strengthBar.style.background = color;
        }

        // Authentication Handlers - FIXED VERSION
        async function handleSignup(e) {
            e.preventDefault();
            
            const name = document.getElementById('signup-name').value.trim();
            const username = document.getElementById('signup-username').value.trim();
            const email = document.getElementById('signup-email').value.trim();
            const phone = document.getElementById('signup-phone').value.trim();
            const password = document.getElementById('signup-password').value;
            const confirmPassword = document.getElementById('signup-confirm-password').value;

            // Validation
            if (password !== confirmPassword) {
                showError('Passwords do not match');
                return;
            }

            if (password.length < 6) {
                showError('Password must be at least 6 characters long');
                return;
            }

            // Disable button to prevent multiple requests
            const signupBtn = document.getElementById('signup-submit-btn');
            signupBtn.disabled = true;
            signupBtn.textContent = 'Creating Account...';
            
            try {
                // Sign up with Supabase Auth
                const { data: authData, error: authError } = await supabase.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        data: {
                            name: name,
                            username: username,
                            phone: phone
                        }
                    }
                });

                if (authError) {
                    throw new Error(authError.message);
                }

                if (authData.user) {
                    showSuccess('Account created successfully! Please check your email for verification.');
                    
                    // Wait for the database trigger to create the profile
                    // Try to load the user profile with retries
                    let profileLoaded = false;
                    for (let i = 0; i < 5; i++) {
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        await loadCurrentUser(authData.user.id);
                        if (currentUser) {
                            profileLoaded = true;
                            break;
                        }
                    }

                    if (profileLoaded) {
                        showScreen('mainApp');
                        await loadChats();
                        setupRealtimeSubscriptions();
                    } else {
                        showError('Profile creation delayed. Please try logging in manually.');
                        showScreen('login');
                    }
                }
            } catch (error) {
                showError(error.message);
            } finally {
                // Reset button
                signupBtn.disabled = false;
                signupBtn.textContent = 'Create Account';
            }
        }

        async function handleLogin(e) {
            e.preventDefault();
            
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;

            // Disable button to prevent multiple requests
            const loginBtn = document.getElementById('login-submit-btn');
            loginBtn.disabled = true;
            loginBtn.textContent = 'Signing In...';
            
            try {
                const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
                    email: email,
                    password: password
                });

                if (authError) {
                    throw new Error(authError.message);
                }

                if (authData.user) {
                    // Update user online status
                    await supabase
                        .from('profiles')
                        .update({
                            is_online: true,
                            last_seen: new Date().toISOString()
                        })
                        .eq('id', authData.user.id);

                    await loadCurrentUser(authData.user.id);
                    showSuccess('Successfully logged in!');
                    showScreen('mainApp');
                    await loadChats();
                    setupRealtimeSubscriptions();
                }
            } catch (error) {
                showError(error.message);
            } finally {
                // Reset button
                loginBtn.disabled = false;
                loginBtn.textContent = 'Sign In';
            }
        }

        // User Management
        async function loadCurrentUser(userId) {
            try {
                const { data: profile, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .single();

                if (error) {
                    console.error('Error loading user profile:', error);
                    return null;
                }

                currentUser = profile;
                console.log('✅ Current user loaded:', currentUser);
                return profile;
            } catch (error) {
                console.error('Error in loadCurrentUser:', error);
                return null;
            }
        }

        // Chat Functions
        async function loadChats() {
            if (!currentUser) {
                console.log('❌ No current user found');
                return;
            }

            const chatsList = document.getElementById('chats-list');
            
            try {
                // Get all messages involving current user
                const { data: messages, error: messagesError } = await supabase
                    .from('messages')
                    .select('*')
                    .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`)
                    .order('created_at', { ascending: true });

                if (messagesError) throw messagesError;

                // Get unique chat partners
                const partnerIds = new Set();
                if (messages) {
                    messages.forEach(msg => {
                        if (msg.sender_id !== currentUser.id) partnerIds.add(msg.sender_id);
                        if (msg.receiver_id !== currentUser.id) partnerIds.add(msg.receiver_id);
                    });
                }

                if (partnerIds.size === 0) {
                    chatsList.innerHTML = `
                        <div class="empty-state">
                            <i class="fas fa-comments"></i>
                            <h3>No Chats Yet</h3>
                            <p>Start a conversation by adding friends and sending them messages</p>
                            <button class="btn-primary" onclick="showView('add-friends')">
                                <i class="fas fa-user-plus"></i> Add Friends
                            </button>
                        </div>
                    `;
                    return;
                }

                // Get partner profiles
                const { data: partners, error: partnersError } = await supabase
                    .from('profiles')
                    .select('*')
                    .in('id', Array.from(partnerIds));

                if (partnersError) throw partnersError;

                // Create chat objects
                const userChats = Array.from(partnerIds).map(partnerId => {
                    const partner = partners.find(p => p.id === partnerId);
                    const chatMessages = messages.filter(msg => 
                        (msg.sender_id === currentUser.id && msg.receiver_id === partnerId) ||
                        (msg.sender_id === partnerId && msg.receiver_id === currentUser.id)
                    );
                    const lastMessage = chatMessages[chatMessages.length - 1];
                    const unreadCount = chatMessages.filter(m => 
                        m.receiver_id === currentUser.id && m.status === 'delivered'
                    ).length;

                    return {
                        id: `chat_${currentUser.id}_${partnerId}`,
                        partner: partner,
                        messages: chatMessages,
                        last_message: lastMessage,
                        unread_count: unreadCount
                    };
                }).sort((a, b) => {
                    // Sort by last message timestamp
                    const timeA = a.last_message ? new Date(a.last_message.created_at) : new Date(0);
                    const timeB = b.last_message ? new Date(b.last_message.created_at) : new Date(0);
                    return timeB - timeA;
                });

                chatsList.innerHTML = '';
                userChats.forEach(chat => {
                    const lastMessage = chat.last_message;
                    const chatItem = document.createElement('div');
                    chatItem.className = 'chat-item';
                    chatItem.innerHTML = `
                        <div class="chat-avatar">
                            ${chat.partner.name.charAt(0)}
                            ${chat.partner.is_online ? '<div class="online-indicator"></div>' : ''}
                        </div>
                        <div class="chat-info">
                            <div class="chat-header">
                                <div class="chat-name">${chat.partner.name}</div>
                                <div class="chat-time">${lastMessage ? formatTime(lastMessage.created_at) : ''}</div>
                            </div>
                            <div class="chat-last-message">
                                ${lastMessage ? (lastMessage.content.length > 30 ? lastMessage.content.substring(0, 30) + '...' : lastMessage.content) : 'No messages yet'}
                                ${chat.unread_count > 0 ? `<div class="unread-badge">${chat.unread_count}</div>` : ''}
                            </div>
                        </div>
                    `;
                    chatItem.addEventListener('click', () => openChat(chat));
                    chatsList.appendChild(chatItem);
                });
            } catch (error) {
                console.error('Error loading chats:', error);
                chatsList.innerHTML = `
                    <div class="error">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>Error loading chats: ${error.message}</p>
                    </div>
                `;
            }
        }

        function formatTime(timestamp) {
            const date = new Date(timestamp);
            const now = new Date();
            const diffMs = now - date;
            const diffMins = Math.floor(diffMs / 60000);
            const diffHours = Math.floor(diffMs / 3600000);
            const diffDays = Math.floor(diffMs / 86400000);

            if (diffMins < 1) return 'now';
            if (diffMins < 60) return `${diffMins}m`;
            if (diffHours < 24) return `${diffHours}h`;
            if (diffDays < 7) return `${diffDays}d`;
            
            return date.toLocaleDateString();
        }

        // Friend Search Functionality - FIXED VERSION
        async function searchUsers() {
            const usersList = document.getElementById('users-list');
            
            // Check if user is logged in
            if (!currentUser || !currentUser.id) {
                console.log('❌ Current user not loaded properly');
                usersList.innerHTML = `
                    <div class="error">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>Please log in to search for friends</p>
                    </div>
                `;
                return;
            }

            const searchTerm = document.getElementById('friend-search').value.trim();
            const searchType = document.querySelector('.search-option-btn.active').dataset.type;

            if (searchTerm.length < 3) {
                usersList.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-search"></i>
                        <h3>Find Friends</h3>
                        <p>Enter at least 3 characters to search</p>
                    </div>
                `;
                return;
            }

            usersList.innerHTML = '<div class="loading">Searching...</div>';

            try {
                let query = supabase
                    .from('profiles')
                    .select('*')
                    .neq('id', currentUser.id);

                if (searchType === 'email') {
                    query = query.ilike('email', `%${searchTerm}%`);
                } else {
                    query = query.ilike('phone', `%${searchTerm}%`);
                }

                const { data: users, error } = await query;

                if (error) throw error;

                if (users && users.length > 0) {
                    await displayFoundUsers(users);
                } else {
                    usersList.innerHTML = `
                        <div class="empty-state">
                            <i class="fas fa-user-slash"></i>
                            <h3>No Users Found</h3>
                            <p>No users found with that ${searchType === 'email' ? 'email' : 'phone number'}</p>
                        </div>
                    `;
                }
            } catch (error) {
                console.error('Error searching users:', error);
                usersList.innerHTML = `
                    <div class="error">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>Error searching users: ${error.message}</p>
                    </div>
                `;
            }
        }

        async function displayFoundUsers(users) {
            const usersList = document.getElementById('users-list');
            usersList.innerHTML = '';

            // Check existing chats for each user
            let existingMessages = [];
            try {
                const { data: messages, error } = await supabase
                    .from('messages')
                    .select('sender_id, receiver_id')
                    .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

                if (!error) {
                    existingMessages = messages || [];
                }
            } catch (error) {
                console.error('Error checking existing chats:', error);
            }

            users.forEach(user => {
                const hasExistingChat = existingMessages.some(msg => 
                    (msg.sender_id === currentUser.id && msg.receiver_id === user.id) ||
                    (msg.sender_id === user.id && msg.receiver_id === currentUser.id)
                );
                    
                const userItem = document.createElement('div');
                userItem.className = 'user-item';
                userItem.innerHTML = `
                    <div class="user-avatar">
                        ${user.name.charAt(0)}
                        ${user.is_online ? '<div class="online-indicator"></div>' : ''}
                    </div>
                    <div class="user-info">
                        <div class="user-name">${user.name}</div>
                        <div class="user-details">
                            ${user.email}
                            <br>
                            <small>${user.is_online ? 'Online' : `Last seen ${getTimeAgo(user.last_seen)}`}</small>
                        </div>
                    </div>
                    <button class="add-friend-btn ${hasExistingChat ? 'added' : ''}" 
                            data-user-id="${user.id}">
                        ${hasExistingChat ? 'Message' : 'Add Friend'}
                    </button>
                `;

                // Add event listener to the button
                const button = userItem.querySelector('.add-friend-btn');
                if (hasExistingChat) {
                    button.addEventListener('click', () => openChatFromSearch(user.id));
                } else {
                    button.addEventListener('click', () => addFriend(user.id));
                }

                usersList.appendChild(userItem);
            });
        }

        // FIXED ADD FRIEND FUNCTION - No more errors!
        async function addFriend(userId) {
            try {
                console.log('🔄 Adding friend with ID:', userId);
                
                // Get friend profile
                const { data: friend, error: friendError } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .single();

                if (friendError) {
                    console.error('❌ Error fetching friend profile:', friendError);
                    throw new Error('User not found');
                }

                // Create a welcome message
                const { data: message, error: messageError } = await supabase
                    .from('messages')
                    .insert([
                        {
                            sender_id: currentUser.id,
                            receiver_id: friend.id,
                            content: `Hi ${friend.name}! I'd like to connect with you on Isaichat.`,
                            type: 'text',
                            status: 'sent'
                        }
                    ])
                    .select()
                    .single();

                if (messageError) {
                    console.error('❌ Error creating welcome message:', messageError);
                    throw new Error('Failed to send friend request');
                }

                console.log('✅ Friend added successfully:', friend.name);
                showSuccess(`Friend request sent to ${friend.name}!`);
                
                // Update the button in the UI immediately
                const buttons = document.querySelectorAll(`.add-friend-btn[data-user-id="${userId}"]`);
                buttons.forEach(btn => {
                    btn.textContent = 'Message';
                    btn.classList.add('added');
                    btn.removeEventListener('click', addFriend);
                    btn.addEventListener('click', () => openChatFromSearch(userId));
                });

                // Refresh chats list
                await loadChats();
                
                // Automatically open chat with the new friend
                setTimeout(() => {
                    openChatFromSearch(userId);
                }, 1000);
                
            } catch (error) {
                console.error('❌ Error adding friend:', error);
                showError('Failed to send friend request: ' + error.message);
            }
        }

        async function openChatFromSearch(userId) {
            try {
                // Get friend profile
                const { data: friend, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .single();

                if (error) throw error;

                // Get existing messages
                const { data: messages, error: messagesError } = await supabase
                    .from('messages')
                    .select('*')
                    .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${friend.id}),and(sender_id.eq.${friend.id},receiver_id.eq.${currentUser.id})`)
                    .order('created_at', { ascending: true });

                if (messagesError) throw messagesError;

                // Create chat object
                const chat = {
                    id: `chat_${currentUser.id}_${friend.id}`,
                    partner: friend,
                    messages: messages || []
                };

                openChat(chat);
                showView('chat');
            } catch (error) {
                console.error('Error opening chat:', error);
                showError('Failed to open chat');
            }
        }

        // Chat Functions
        async function openChat(chat) {
            currentChat = chat;
            document.getElementById('chat-with-name').textContent = chat.partner.name;
            document.getElementById('chat-avatar-text').textContent = chat.partner.name.charAt(0);
            updateChatUserStatus(chat.partner);
            showView('chat');
            await displayMessages();
            
            // Mark messages as read
            await markMessagesAsRead(chat.partner.id);
        }

        async function displayMessages() {
            const chatMessages = document.getElementById('chat-messages');
            
            if (!currentChat.messages || currentChat.messages.length === 0) {
                chatMessages.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-comment"></i>
                        <h3>No Messages</h3>
                        <p>Send a message to start the conversation</p>
                    </div>
                `;
                return;
            }

            chatMessages.innerHTML = '';
            currentChat.messages.forEach(message => {
                displayMessage(message);
            });
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }

        async function sendMessage() {
            const content = document.getElementById('message-input').value.trim();
            if (!content || !currentChat) return;

            try {
                const { data: newMessage, error } = await supabase
                    .from('messages')
                    .insert([
                        {
                            sender_id: currentUser.id,
                            receiver_id: currentChat.partner.id,
                            content: content,
                            type: 'text',
                            status: 'sent'
                        }
                    ])
                    .select()
                    .single();

                if (error) throw error;

                document.getElementById('message-input').value = '';

                // Remove empty state if it exists
                const emptyState = document.querySelector('#chat-messages .empty-state');
                if (emptyState) {
                    emptyState.remove();
                }

                // Add message to current chat and display it
                if (!currentChat.messages) currentChat.messages = [];
                currentChat.messages.push(newMessage);
                displayMessage(newMessage);
                
                await loadChats(); // Update chats list
            } catch (error) {
                console.error('Error sending message:', error);
                showError('Failed to send message');
            }
        }

        function displayMessage(message) {
            const messageDiv = document.createElement('div');
            const isSent = message.sender_id === currentUser.id;
            messageDiv.className = `message ${isSent ? 'sent' : 'received'}`;
            
            const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            
            messageDiv.innerHTML = `
                <div class="message-content">${message.content}</div>
                <div class="message-time">${time}</div>
                ${isSent ? `<div class="message-status">${message.status}</div>` : ''}
            `;
            
            document.getElementById('chat-messages').appendChild(messageDiv);
            document.getElementById('chat-messages').scrollTop = document.getElementById('chat-messages').scrollHeight;
        }

        async function markMessagesAsRead(partnerId) {
            try {
                const { error } = await supabase
                    .from('messages')
                    .update({ status: 'read' })
                    .eq('sender_id', partnerId)
                    .eq('receiver_id', currentUser.id)
                    .eq('status', 'delivered');

                if (error) throw error;

                await loadChats(); // Refresh chats list to update unread counts
            } catch (error) {
                console.error('Error marking messages as read:', error);
            }
        }

        async function markMessageAsRead(messageId) {
            try {
                const { error } = await supabase
                    .from('messages')
                    .update({ status: 'read' })
                    .eq('id', messageId);

                if (error) throw error;
            } catch (error) {
                console.error('Error marking message as read:', error);
            }
        }

        function updateChatUserStatus(user) {
            const statusElement = document.getElementById('chat-status');
            const onlineIndicator = document.getElementById('chat-online-indicator');
            
            if (user.is_online) {
                statusElement.textContent = 'online';
                statusElement.className = 'status-online';
                onlineIndicator.style.display = 'block';
            } else {
                const lastSeen = getTimeAgo(user.last_seen);
                statusElement.textContent = `last seen ${lastSeen}`;
                statusElement.className = 'status-offline';
                onlineIndicator.style.display = 'none';
            }
        }

        // Utility Functions
        function getTimeAgo(timestamp) {
            const now = new Date();
            const lastSeen = new Date(timestamp);
            const diffMs = now - lastSeen;
            const diffMins = Math.floor(diffMs / 60000);
            const diffHours = Math.floor(diffMs / 3600000);
            const diffDays = Math.floor(diffMs / 86400000);

            if (diffMins < 1) return 'just now';
            if (diffMins < 60) return `${diffMins} min ago`;
            if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
            if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
            
            return lastSeen.toLocaleDateString();
        }

        async function handleLogout() {
            if (confirm('Are you sure you want to logout?')) {
                try {
                    // Update user status to offline
                    if (currentUser) {
                        await supabase
                            .from('profiles')
                            .update({
                                is_online: false,
                                last_seen: new Date().toISOString()
                            })
                            .eq('id', currentUser.id);
                    }

                    // Unsubscribe from real-time updates
                    if (messageSubscription) {
                        supabase.removeChannel(messageSubscription);
                    }
                    if (onlineStatusSubscription) {
                        supabase.removeChannel(onlineStatusSubscription);
                    }

                    // Sign out
                    const { error } = await supabase.auth.signOut();
                    if (error) throw error;

                    currentUser = null;
                    currentChat = null;
                    
                    showScreen('welcome');
                    
                    // Reset forms
                    document.getElementById('signup-form').reset();
                    document.getElementById('login-form').reset();
                    
                    // Reset navigation
                    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
                    document.querySelector('.nav-item[data-view="chats"]').classList.add('active');
                    showView('chats');

                    showSuccess('Successfully logged out!');
                } catch (error) {
                    console.error('Error during logout:', error);
                    showError('Error during logout');
                }
            }
        }

        function showError(message) {
            document.querySelectorAll('.error').forEach(el => el.remove());
            
            const errorDiv = document.createElement('div');
            errorDiv.className = 'error';
            errorDiv.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${message}`;
            
            const currentForm = document.querySelector('.screen.active form');
            if (currentForm) {
                currentForm.insertBefore(errorDiv, currentForm.firstChild);
            } else {
                // Show in main app if no form
                const appViews = document.querySelector('.app-views');
                if (appViews) {
                    appViews.insertBefore(errorDiv, appViews.firstChild);
                    setTimeout(() => errorDiv.remove(), 5000);
                }
            }
        }

        function showSuccess(message) {
            document.querySelectorAll('.success').forEach(el => el.remove());
            
            const successDiv = document.createElement('div');
            successDiv.className = 'success';
            successDiv.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
            
            const currentForm = document.querySelector('.screen.active form');
            if (currentForm) {
                currentForm.insertBefore(successDiv, currentForm.firstChild);
            } else {
                // Show in main app if no form
                const appViews = document.querySelector('.app-views');
                if (appViews) {
                    appViews.insertBefore(successDiv, appViews.firstChild);
                    setTimeout(() => successDiv.remove(), 5000);
                }
            }
        }

        console.log('🎯 Isaichat - Real-Time Chat Ready with Supabase!');
        console.log('📱 Features: Real-time messaging, user profiles, online status, friend search');