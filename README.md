<div align="center">

# express-auth-magic

**JWT and session authentication for Express, with the security defaults already set.**

[![npm version](https://img.shields.io/npm/v/express-auth-magic?style=flat-square&color=cb3837&logo=npm&logoColor=white)](https://www.npmjs.com/package/express-auth-magic)
[![downloads](https://img.shields.io/npm/dm/express-auth-magic?style=flat-square&color=cb3837&label=downloads%2Fmonth)](https://www.npmjs.com/package/express-auth-magic)
[![install size](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackagephobia.com%2Fv2%2Fapi.json%3Fp%3Dexpress-auth-magic&query=%24.install.pretty&label=install%20size&style=flat-square&color=blue)](https://packagephobia.com/result?p=express-auth-magic)
[![license](https://img.shields.io/npm/l/express-auth-magic?style=flat-square&color=blue)](LICENSE)
[![node](https://img.shields.io/node/v/express-auth-magic?style=flat-square&color=339933&logo=node.js&logoColor=white)](https://nodejs.org)
[![CI](https://img.shields.io/github/actions/workflow/status/Tisankan-dev/express-auth-magic/ci.yml?branch=main&style=flat-square&logo=github&label=ci)](https://github.com/Tisankan-dev/express-auth-magic/actions)
[![last commit](https://img.shields.io/github/last-commit/Tisankan-dev/express-auth-magic?style=flat-square&logo=github&color=orange)](https://github.com/Tisankan-dev/express-auth-magic/commits/main)
[![issues](https://img.shields.io/github/issues/Tisankan-dev/express-auth-magic?style=flat-square&logo=github)](https://github.com/Tisankan-dev/express-auth-magic/issues)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square&logo=github)](CONTRIBUTING.md)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support%20this%20work-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/tisankanj)

</div>

---

## What this is

Two Express middlewares, JWT and session, with the parts people usually get
wrong already handled:

- **The JWT algorithm is pinned.** `jsonwebtoken` verifies with whatever
  algorithm the token's own header declares unless you pass an allowlist. That
  is the `alg: none` and algorithm-confusion class of bug, and it is the single
  most common way a hand-rolled JWT setup gets broken into. Every verify in this
  package goes through one helper that pins it.
- **Tokens are read from the header first, then the cookie.** JSON APIs send
  `Authorization: Bearer`, browsers keeping a httpOnly cookie send a cookie.
  Both work without configuration.
- **Missing middleware fails cleanly.** Forgetting `cookie-parser` or
  `express-session` gives you a 401, not a crash on reading a property of
  `undefined`.

## What this is not

**There is no OAuth in this package.** Versions of this README before 2.0.1
claimed OAuth support and that was wrong: the source has only the JWT and
session strategies documented below. If you need OAuth, use
[Passport](https://www.passportjs.org) or [openid-client](https://github.com/panva/node-openid-client).

It is also not a user store, a password hasher, or a permissions system. It
answers "is this request authenticated", and nothing else.

## Install

```bash
npm install express-auth-magic
```

## Quick start

```js
const express = require('express');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const authMiddleware = require('express-auth-magic');

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: true, httpOnly: true, sameSite: 'lax' },
}));

// Mounts /api/jwt/* and /api/session/*
app.use('/api', authMiddleware({
  jwtSecret: process.env.JWT_SECRET,
  sessionSecret: process.env.SESSION_SECRET,
}));

app.get('/api/jwt/me', (req, res) => {
  res.json({ user: req.user });   // set by the middleware
});

app.listen(3000);
```

## Using a strategy directly

Most applications want one strategy on specific routes rather than both mounted
under a prefix.

### JWT

```js
const jwtStrategy = require('express-auth-magic/src/strategies/jwt');

app.use('/api/orders', jwtStrategy(process.env.JWT_SECRET));

app.get('/api/orders', (req, res) => {
  res.json({ userId: req.user.sub });
});
```

`req.user` is the decoded payload. A missing token gives `401 {"error":"Unauthorized"}`
and an invalid one gives `401 {"error":"Invalid token"}`.

### Session

```js
const sessionStrategy = require('express-auth-magic/src/strategies/session');

// Reads req.session.user by default
app.use('/dashboard', sessionStrategy());

// Or point it at a different key
app.use('/admin', sessionStrategy(null, { userKey: 'admin' }));
```

The session strategy does not create sessions. Your application mounts
`express-session` because it owns the store, the cookie settings and the
secret. This only checks whether a session user is present.

## Refresh tokens

```js
const { refreshTokenHandler } = require('express-auth-magic/src/strategies/jwt');

app.post('/api/auth/refresh', refreshTokenHandler(
  process.env.JWT_SECRET,
  process.env.REFRESH_SECRET,
  { accessTokenExpiresIn: '15m' },
));
```

Send `{ "refreshToken": "..." }` and get `{ "accessToken": "..." }` back.

The old token's `iat`, `exp` and `nbf` are dropped before signing, so the new
token gets a fresh lifetime instead of inheriting the expired one. That is a
bug worth knowing about, because carrying the claims over produces a token that
is expired the moment it is issued.

## API

| Export | Signature | Purpose |
| --- | --- | --- |
| `authMiddleware` | `({ jwtSecret, sessionSecret })` | Router mounting both strategies |
| `jwtStrategy` | `(jwtSecret, options?)` | Middleware requiring a valid JWT |
| `sessionStrategy` | `(sessionSecret?, options?)` | Middleware requiring a session user |
| `verifyToken` | `(token, secret, options?)` | Verify with the algorithm pinned |
| `readToken` | `(req)` | Bearer header, then cookie |
| `refreshTokenHandler` | `(jwtSecret, refreshSecret, options?)` | Refresh endpoint handler |

### Options

| Option | Default | Applies to |
| --- | --- | --- |
| `algorithms` | `['HS256']` | JWT verification |
| `accessTokenExpiresIn` | `'15m'` | Refresh handler |
| `userKey` | `'user'` | Session strategy |

## Upgrading from 1.x

**Algorithm pinning is a breaking change and it is the point of 2.0.0.** A token
signed with an algorithm you did not configure is now rejected. That is correct
behaviour, but it will reject tokens that previously passed. If you sign with
anything other than HS256, pass it explicitly:

```js
jwtStrategy(secret, { algorithms: ['RS256'] });
```

## Security

Report vulnerabilities privately to
[hello@tisankan.dev](mailto:hello@tisankan.dev), not as a public issue. See
[SECURITY.md](https://github.com/Tisankan-dev/.github/blob/main/SECURITY.md).

Set your secrets from the environment, never in source. Use
`cookie: { secure: true, httpOnly: true }` in production.

## Contributing

Issues and pull requests are welcome. Look for
[good first issue](https://github.com/Tisankan-dev/express-auth-magic/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

An OAuth strategy would be a genuinely useful contribution, and it would let
this package honestly claim what its keywords have been claiming.

## License

[MIT](LICENSE) &copy; Tisankan Jeyakumar

## Contact

- Web: [tisankan.dev](https://tisankan.dev)
- Email: [hello@tisankan.dev](mailto:hello@tisankan.dev)
- GitHub: [@rascal-sl](https://github.com/rascal-sl)
