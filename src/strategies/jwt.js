const jwt = require('jsonwebtoken');
const express = require('express');

const DEFAULT_ALGORITHM = 'HS256';
const DEFAULT_ACCESS_TOKEN_TTL = '15m';

// jsonwebtoken accepts whatever algorithm the token header claims unless the
// allowed list is pinned here. Every verify call in this package goes
// through this helper so a future call site can never forget the pin and
// reopen the door to a cross-algorithm forged token.
const verifyToken = (token, secret, options = {}) => {
    const algorithms = options.algorithms || [DEFAULT_ALGORITHM];
    return jwt.verify(token, secret, { ...options, algorithms });
};

// Most json apis send the token as `Authorization: Bearer <token>`, browsers
// that keep it in a httpOnly cookie send it as a cookie. Both are read, header
// first, so this works either way without the caller configuring anything.
//
// req.cookies only exists once cookie-parser has run, so it is guarded. A host
// that forgot to mount cookie-parser gets a clean 401 rather than a crash on
// reading .jwt off undefined.
const readToken = (req) => {
    const header = req.headers && req.headers.authorization;

    if (header && header.startsWith('Bearer ')) {
        return header.slice('Bearer '.length).trim();
    }

    return (req.cookies && req.cookies.jwt) || null;
};

const jwtStrategy = (jwtSecret, options = {}) => {
    if (!jwtSecret) {
        throw new Error('jwtStrategy requires a jwtSecret');
    }

    const router = express.Router();

    router.use((req, res, next) => {
        const token = readToken(req);

        if (!token) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        try {
            req.user = verifyToken(token, jwtSecret, options);
            next();
        } catch (error) {
            return res.status(401).json({ error: 'Invalid token' });
        }
    });

    return router;
};

// Exchanges a valid, unexpired refresh token for a new access token. Mount
// this ahead of the jwtStrategy middleware (index.js does) so a caller with
// an expired access token can still reach it.
const refreshTokenHandler = (jwtSecret, refreshSecret, options = {}) => {
    if (!jwtSecret || !refreshSecret) {
        throw new Error('refreshTokenHandler requires jwtSecret and refreshSecret');
    }

    return (req, res) => {
        const refreshToken = req.body && req.body.refreshToken;

        if (!refreshToken) {
            return res.status(401).json({ error: 'Refresh token required' });
        }

        let decoded;
        try {
            decoded = verifyToken(refreshToken, refreshSecret, options);
        } catch (error) {
            return res.status(401).json({ error: 'Invalid refresh token' });
        }

        // Drop the old token's timing claims so jwt.sign issues a fresh
        // iat/exp pair instead of carrying the expired ones over.
        const { iat, exp, nbf, ...payload } = decoded;
        const accessToken = jwt.sign(payload, jwtSecret, {
            algorithm: DEFAULT_ALGORITHM,
            expiresIn: options.accessTokenExpiresIn || DEFAULT_ACCESS_TOKEN_TTL,
        });

        return res.status(200).json({ accessToken });
    };
};

module.exports = jwtStrategy;
module.exports.verifyToken = verifyToken;
module.exports.readToken = readToken;
module.exports.refreshTokenHandler = refreshTokenHandler;
