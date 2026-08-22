const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const supertest = require('supertest');
const session = require('express-session');
const sessionStrategy = require('../src/strategies/session');

function buildApp(options = {}) {
    const app = express();
    app.use(express.json());
    app.use(session({
        secret: 'test_session_secret',
        resave: false,
        saveUninitialized: false,
    }));

    // The previous test posted to /login without ever defining it, so no session
    // user was set and the valid-session case could never pass.
    app.post('/login', (req, res) => {
        req.session[options.userKey || 'user'] = { username: req.body.username };
        res.json({ ok: true });
    });

    app.use('/protected', sessionStrategy('test_session_secret', options));
    app.get('/protected', (req, res) => {
        res.json({ message: 'Session Authentication Successful', user: req.user });
    });
    return app;
}

describe('Session Authentication Strategy', () => {
    it('returns 401 when there is no session user', async () => {
        const response = await supertest(buildApp()).get('/protected');
        assert.strictEqual(response.status, 401);
    });

    it('accepts a request once a session user is set', async () => {
        const agent = supertest.agent(buildApp());
        await agent.get('/protected').expect(401);
        await agent.post('/login').send({ username: 'test_user' }).expect(200);

        const response = await agent.get('/protected');
        assert.strictEqual(response.status, 200);
        assert.strictEqual(response.body.user.username, 'test_user');
    });

    it('exposes the session user on req.user', async () => {
        const agent = supertest.agent(buildApp());
        await agent.post('/login').send({ username: 'someone' });
        const response = await agent.get('/protected');
        assert.strictEqual(response.body.user.username, 'someone');
    });

    it('reads a custom session key when one is configured', async () => {
        const agent = supertest.agent(buildApp({ userKey: 'account' }));
        await agent.post('/login').send({ username: 'custom' });
        const response = await agent.get('/protected');
        assert.strictEqual(response.status, 200);
        assert.strictEqual(response.body.user.username, 'custom');
    });

    // Without the guard this threw on reading .user off undefined, which
    // surfaces as a 500 rather than an auth failure.
    it('does not crash when express-session is not mounted', async () => {
        const bare = express();
        bare.use('/protected', sessionStrategy('secret'));
        bare.get('/protected', (req, res) => res.json({ ok: true }));
        const response = await supertest(bare).get('/protected');
        assert.strictEqual(response.status, 401);
    });
});
