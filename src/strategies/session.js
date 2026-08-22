const express = require('express');

// The host application mounts express-session itself, because it owns the
// store, the cookie settings and the secret. This strategy only checks whether
// a session user is present, which is why the old sessionSecret argument was
// accepted and then never used. It is still accepted so existing callers keep
// working, and it is ignored.
const sessionStrategy = (sessionSecret, options = {}) => {
    const userKey = options.userKey || 'user';
    const router = express.Router();

    router.use((req, res, next) => {
        // req.session is undefined until express-session has run. Guard it so a
        // host that forgot to mount it gets a clean 401 rather than a crash on
        // reading .user off undefined.
        const user = req.session && req.session[userKey];

        if (!user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        req.user = user;
        next();
    });

    return router;
};

module.exports = sessionStrategy;
