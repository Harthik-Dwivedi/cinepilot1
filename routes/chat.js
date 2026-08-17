const express = require('express');
const router = express.Router();
const db = require('../db');

// Get recent chat messages
router.get('/messages', async (req, res) => {
    try {
        const [messages] = await db.query(`
            SELECT cm.*, u.username, u.profile_picture, m.title as movie_title
            FROM ChatMessages cm
            JOIN Users u ON cm.user_id = u.user_id
            LEFT JOIN Movies m ON cm.movie_id = m.movie_id
            ORDER BY cm.created_at DESC
            LIMIT 50
        `);
        res.json(messages.reverse());
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get message reactions
router.get('/messages/:messageId/reactions', async (req, res) => {
    try {
        const [reactions] = await db.query(`
            SELECT mr.*, u.username
            FROM MessageReactions mr
            JOIN Users u ON mr.user_id = u.user_id
            WHERE mr.message_id = ?
        `, [req.params.messageId]);
        res.json(reactions);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Add a reaction to a message
router.post('/messages/:messageId/reactions', async (req, res) => {
    try {
        const { emoji } = req.body;
        const userId = req.session.userId;
        const messageId = req.params.messageId;

        await db.query(`
            INSERT INTO MessageReactions (message_id, user_id, emoji)
            VALUES (?, ?, ?)
        `, [messageId, userId, emoji]);

        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all users (optionally include current user)
router.get('/users', async (req, res) => {
    try {
        const userId = req.session.userId;
        const includeAll = req.query.all === '1';
        let users;
        if (includeAll) {
            [users] = await db.query('SELECT user_id, username, profile_picture FROM Users');
        } else {
            [users] = await db.query('SELECT user_id, username, profile_picture FROM Users WHERE user_id != ?', [userId]);
        }
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get messages between current user and selected user
router.get('/messages/:userId', async (req, res) => {
    try {
        const userId = req.session.userId;
        const otherUserId = req.params.userId;
        const [messages] = await db.query(`
            SELECT cm.*, u.username, u.profile_picture
            FROM ChatMessages cm
            JOIN Users u ON cm.user_id = u.user_id
            WHERE (cm.user_id = ? AND cm.recipient_id = ?) OR (cm.user_id = ? AND cm.recipient_id = ?)
            ORDER BY cm.created_at ASC
        `, [userId, otherUserId, otherUserId, userId]);
        res.json(messages);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Send a message to selected user
router.post('/messages/:userId', async (req, res) => {
    try {
        const fromUserId = req.session.userId;
        const toUserId = req.params.userId;
        const { content, message_type } = req.body;
        await db.query(
            'INSERT INTO ChatMessages (user_id, recipient_id, content, message_type, movie_id) VALUES (?, ?, ?, ?, NULL)',
            [fromUserId, toUserId, content, message_type || 'text']
        );
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Create a new group
router.post('/groups', async (req, res) => {
    try {
        const { name } = req.body;
        const userId = req.session.userId;
        const [result] = await db.query(
            'INSERT INTO ChatGroups (name, created_by) VALUES (?, ?)',
            [name, userId]
        );
        // Add creator as member
        await db.query('INSERT INTO ChatGroupMembers (group_id, user_id) VALUES (?, ?)', [result.insertId, userId]);
        res.json({ success: true, group_id: result.insertId });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Join a group
router.post('/groups/:groupId/join', async (req, res) => {
    try {
        const userId = req.session.userId;
        const groupId = req.params.groupId;
        await db.query('INSERT IGNORE INTO ChatGroupMembers (group_id, user_id) VALUES (?, ?)', [groupId, userId]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Leave a group
router.post('/groups/:groupId/leave', async (req, res) => {
    try {
        const userId = req.session.userId;
        const groupId = req.params.groupId;
        await db.query('DELETE FROM ChatGroupMembers WHERE group_id = ? AND user_id = ?', [groupId, userId]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// List groups the user is a member of
router.get('/groups', async (req, res) => {
    try {
        const userId = req.session.userId;
        const [groups] = await db.query(
            `SELECT g.* FROM ChatGroups g
             JOIN ChatGroupMembers m ON g.group_id = m.group_id
             WHERE m.user_id = ?`,
            [userId]
        );
        res.json(groups);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Fetch group messages
router.get('/groups/:groupId/messages', async (req, res) => {
    try {
        const groupId = req.params.groupId;
        const [messages] = await db.query(
            `SELECT cm.*, u.username, u.profile_picture, m.title as movie_title
             FROM ChatMessages cm
             JOIN Users u ON cm.user_id = u.user_id
             LEFT JOIN Movies m ON cm.movie_id = m.movie_id
             WHERE cm.group_id = ?
             ORDER BY cm.created_at ASC`,
            [groupId]
        );
        res.json(messages);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Send a message to a group (supports movie sharing)
router.post('/groups/:groupId/messages', async (req, res) => {
    try {
        const userId = req.session.userId;
        const groupId = req.params.groupId;
        const { content, message_type, movie_id } = req.body;
        await db.query(
            'INSERT INTO ChatMessages (user_id, group_id, content, message_type, movie_id) VALUES (?, ?, ?, ?, ?)',
            [userId, groupId, content, message_type || 'text', movie_id || null]
        );
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get members of a group
router.get('/groups/:groupId/members', async (req, res) => {
    try {
        const groupId = req.params.groupId;
        const [members] = await db.query(
            'SELECT u.user_id, u.username, u.profile_picture FROM ChatGroupMembers gm JOIN Users u ON gm.user_id = u.user_id WHERE gm.group_id = ?',
            [groupId]
        );
        res.json(members);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update members of a group
router.post('/groups/:groupId/members', async (req, res) => {
    try {
        const groupId = req.params.groupId;
        const { userIds } = req.body;
        if (!Array.isArray(userIds)) return res.status(400).json({ error: 'userIds must be an array' });
        // Remove all current members except the group creator
        await db.query('DELETE FROM ChatGroupMembers WHERE group_id = ?', [groupId]);
        // Add new members
        if (userIds.length > 0) {
            const values = userIds.map(uid => [groupId, uid]);
            await db.query('INSERT INTO ChatGroupMembers (group_id, user_id) VALUES ?', [values]);
        }
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router; 