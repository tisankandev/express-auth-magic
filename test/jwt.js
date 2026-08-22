const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const supertest = require('supertest');
const jwt = require('jsonwebtoken');
const jwtStrategy = require('../src/strategies/jwt');

const jwtSecret = 'test_jwt_secret';

// cookie-parser has to be mounted for the cookie path to work. The previous
// test app omitted it, so req.cookies was undefined and every valid token was
// rejected with a 401.
const app = express();
app.use(cookieParser());
app.use('/protected', jwtStrategy(jwtSecret));
app.get('/protected', (req, res) => {
    res.json({ message: 'JWT Authentication Successful', user: req.user });
});

describe('JWT Authentication Strategy', () => {
    it('returns 401 when no token is provided', async () => {
        const response = await supertest(app).get('/protected');
        assert.strictEqual(response.status, 401);
    });

    it('returns 401 for a token signed with the wrong secret', async () => {
        const token = jwt.sign({ sub: 'test_user' }, 'invalid_secret');
        const response = await supertest(app).get('/protected').set('Cookie', `jwt=${token}`);
        assert.strictEqual(response.status, 401);
    });

    it('accepts a valid token from a cookie', async () => {
        const token = jwt.sign({ sub: 'test_user' }, jwtSecret);
        const response = await supertest(app).get('/protected').set('Cookie', `jwt=${token}`);
        assert.strictEqual(response.status, 200);
        assert.strictEqual(response.body.user.sub, 'test_user');
    });

    it('accepts a valid token from an Authorization Bearer header', async () => {
        const token = jwt.sign({ sub: 'test_user' }, jwtSecret);
        const response = await supertest(app)
            .get('/protected')
            .set('Authorization', `Bearer ${token}`);
        assert.strictEqual(response.status, 200);
        assert.strictEqual(response.body.user.sub, 'test_user');
    });

    it('returns 401 for an expired token', async () => {
        const token = jwt.sign({ sub: 'test_user' }, jwtSecret, { expiresIn: '-1s' });
        const response = await supertest(app).get('/protected').set('Authorization', `Bearer ${token}`);
        assert.strictEqual(response.status, 401);
    });

    // A token whose header claims alg: none is the classic jwt forgery. It must
    // be rejected because the strategy pins the allowed algorithms.
    it('rejects a token that claims the none algorithm', async () => {
        const forged = jwt.sign({ sub: 'attacker' }, '', { algorithm: 'none' });
        const response = await supertest(app).get('/protected').set('Authorization', `Bearer ${forged}`);
        assert.strictEqual(response.status, 401);
    });

    it('does not crash when cookie-parser is not mounted', async () => {
        const bare = express();
        bare.use('/protected', jwtStrategy(jwtSecret));
        bare.get('/protected', (req, res) => res.json({ ok: true }));
        const response = await supertest(bare).get('/protected');
        assert.strictEqual(response.status, 401);
    });

    it('requires a secret', () => {
        assert.throws(() => jwtStrategy(), /jwtSecret/);
    });
});
