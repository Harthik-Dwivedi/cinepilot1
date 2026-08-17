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

// Admin authentication middleware
const isAdmin = (req, res, next) => {
    if (req.session.userId && req.session.isAdmin) {
        return next();
    }
    if (req.accepts('json')) {
        return res.status(403).json({ error: 'Forbidden', message: 'Admin access required.' });
    }
    res.status(403).render('error', { 
        message: 'Access Denied',
        error: { status: 403, stack: 'Admin access required' }
    });
};

module.exports = {
    isAuthenticated,
    isAdmin
}; 