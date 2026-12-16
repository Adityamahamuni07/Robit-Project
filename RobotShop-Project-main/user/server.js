const instana = require('@instana/collector');
// init tracing
// MUST be done before loading anything else!
instana({
    tracing: {
        enabled: true
    }
});

const mongoClient = require('mongodb').MongoClient;
const mongoObjectID = require('mongodb').ObjectID;
const redis = require('redis');
const crypto = require('crypto');
const bodyParser = require('body-parser');
const express = require('express');
const pino = require('pino');
const expPino = require('express-pino-logger');

// MongoDB
var db;
var usersCollection;
var ordersCollection;
var mongoConnected = false;

// Login session configuration
const SESSION_TTL_SECONDS = 24 * 60 * 60;
const SESSION_COOKIE_NAME = 'robotshop_session';

const logger = pino({
    level: 'info',
    prettyPrint: false,
    useLevelLabels: true
});
const expLogger = expPino({
    logger: logger

});

const app = express();

app.use(expLogger);

app.use((req, res, next) => {
    res.set('Timing-Allow-Origin', '*');
    res.set('Access-Control-Allow-Origin', '*');
    next();
});

app.use((req, res, next) => {
    let dcs = [
        "asia-northeast2",
        "asia-south1",
        "europe-west3",
        "us-east1",
        "us-west1"
    ];
    let span = instana.currentSpan();
    span.annotate('custom.sdk.tags.datacenter', dcs[Math.floor(Math.random() * dcs.length)]);

    next();
});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.get('/health', (req, res) => {
    var stat = {
        app: 'OK',
        mongo: mongoConnected
    };
    res.json(stat);
});

// use REDIS INCR to track anonymous users
app.get('/uniqueid', (req, res) => {
    // get number from Redis
    redisClient.incr('anonymous-counter', (err, r) => {
        if(!err) {
            res.json({
                uuid: 'anonymous-' + r
            });
        } else {
            req.log.error('ERROR', err);
            res.status(500).send(err);
        }
    });
});

// check user exists
app.get('/check/:id', (req, res) => {
    if(mongoConnected) {
        usersCollection.findOne({name: req.params.id}).then((user) => {
            if(user) {
                res.send('OK');
            } else {
                res.status(404).send('user not found');
            }
        }).catch((e) => {
            req.log.error(e);
            res.send(500).send(e);
        });
    } else {
        req.log.error('database not available');
        res.status(500).send('database not available');
    }
});

// return all users for debugging only
app.get('/users', (req, res) => {
    if(mongoConnected) {
        usersCollection.find().toArray().then((users) => {
            res.json(users);
        }).catch((e) => {
            req.log.error('ERROR', e);
            res.status(500).send(e);
        });
    } else {
        req.log.error('database not available');
        res.status(500).send('database not available');
    }
});

app.post('/login', (req, res) => {
    if(req.body.name === undefined || req.body.password === undefined) {
        req.log.warn('credentials not complete');
        return res.status(400).send('name or password not supplied');
    } else if(mongoConnected) {
        usersCollection.findOne({
            name: req.body.name,
        }).then((user) => {
            if(user) {
                if(user.password == req.body.password) {
                    createSession(user, res, (err, sessionUser) => {
                        if(err) {
                            req.log.error('session creation failed', err);
                            return res.status(500).send('could not create login session');
                        }
                        return res.json(sessionUser);
                    });
                } else {
                    res.status(404).send('incorrect password');
                }
            } else {
                res.status(404).send('name not found');
            }
        }).catch((e) => {
            req.log.error('login error', e);
            res.status(500).send('login failed');
        });
    } else {
        req.log.error('database not available');
        res.status(500).send('database not available');
    }
});

// TODO - validate email address format
app.post('/register', (req, res) => {
    if(req.body.name === undefined ||
       req.body.password === undefined ||
       req.body.email === undefined) {
        req.log.warn('insufficient registration data');
        return res.status(400).send('insufficient data');
    }

    if(!mongoConnected) {
        req.log.error('database not available');
        return res.status(500).send('database not available');
    }

    usersCollection.findOne({name: req.body.name}).then((user) => {
        if(user) {
            req.log.warn('user already exists');
            return res.status(400).send('name already exists');
        }

        const newUser = {
            name: req.body.name,
            password: req.body.password,
            email: req.body.email
        };

        usersCollection.insertOne(newUser).then(() => {
            createSession(newUser, res, (err, sessionUser) => {
                if(err) {
                    req.log.error('registration session creation failed', err);
                    return res.status(500).send('account created but login session failed');
                }

                return res.json(sessionUser);
            });
        }).catch((e) => {
            req.log.error('registration insert failed', e);
            return res.status(500).send('registration failed');
        });
    }).catch((e) => {
        req.log.error('registration lookup failed', e);
        return res.status(500).send('registration failed');
    });
});

app.post('/order/:id', (req, res) => {
    req.log.info('order', req.body);
    // only for registered users
    if(mongoConnected) {
        usersCollection.findOne({
            name: req.params.id
        }).then((user) => {
            if(user) {
                // found user record
                // get orders
                ordersCollection.findOne({
                    name: req.params.id
                }).then((history) => {
                    if(history) {
                        var list = history.history;
                        list.push(req.body);
                        ordersCollection.updateOne(
                            { name: req.params.id },
                            { $set: { history: list }}
                        ).then((r) => {
                            res.send('OK');
                        }).catch((e) => {
                            req.log.error(e);
                            res.status(500).send(e);
                        });
                    } else {
                        // no history
                        ordersCollection.insertOne({
                            name: req.params.id,
                            history: [ req.body ]
                        }).then((r) => {
                            res.send('OK');
                        }).catch((e) => {
                            req.log.error(e);
                            res.status(500).send(e);
                        });
                    }
                }).catch((e) => {
                    req.log.error(e);
                    res.status(500).send(e);
                });
            } else {
                res.status(404).send('name not found');
            }
        }).catch((e) => {
            req.log.error(e);
            res.status(500).send(e);
        });
    } else {
        req.log.error('database not available');
        res.status(500).send('database not available');
    }
});

app.get('/history/:id', (req, res) => {
    if(mongoConnected) {
        ordersCollection.findOne({
            name: req.params.id
        }).then((history) => {
            if(history) {
                res.json(history);
            } else {
                res.status(404).send('history not found');
            }
        }).catch((e) => {
            req.log.error(e);
            res.status(500).send(e);
        });
    } else {
        req.log.error('database not available');
        res.status(500).send('database not available');
    }
});

// connect to Redis
var redisClient = redis.createClient({
    host: process.env.REDIS_HOST || 'redis'
});

redisClient.on('error', (e) => {
    logger.error('Redis ERROR', e);
});
redisClient.on('ready', (r) => {
    logger.info('Redis READY', r);
});

// Generate a Redis key from the session token.
// Only the hash is stored as the Redis key.
function sessionKey(token) {
    return 'robotshop-session:' +
        crypto.createHash('sha256').update(token).digest('hex');
}

// Create a new login session.
function createSession(user, res, callback) {
    const token = crypto.randomBytes(32).toString('hex');

    const sessionUser = {
        name: user.name,
        email: user.email
    };

    redisClient.setex(
        sessionKey(token),
        SESSION_TTL_SECONDS,
        JSON.stringify(sessionUser),
        (err) => {
            if (err) {
                return callback(err);
            }

            res.setHeader('Set-Cookie',
                SESSION_COOKIE_NAME + '=' + encodeURIComponent(token) +
                '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
                SESSION_TTL_SECONDS
            );

            callback(null, sessionUser);
        }
    );
}

// Read the login session from the browser cookie.
function getSession(req, callback) {
    const cookies = (req.headers.cookie || '').split(';');
    let token = null;

    cookies.forEach((cookie) => {
        const parts = cookie.trim().split('=');
        if (parts.shift() === SESSION_COOKIE_NAME) {
            token = decodeURIComponent(parts.join('='));
        }
    });

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        return callback(null, null);
    }

    redisClient.get(sessionKey(token), (err, value) => {
        if (err) {
            return callback(err);
        }

        if (!value) {
            return callback(null, null);
        }

        try {
            callback(null, JSON.parse(value));
        } catch (e) {
            callback(e);
        }
    });
}

// Delete the login session and expire the browser cookie.
function destroySession(req, res, callback) {
    const cookies = (req.headers.cookie || '').split(';');
    let token = null;

    cookies.forEach((cookie) => {
        const parts = cookie.trim().split('=');
        if (parts.shift() === SESSION_COOKIE_NAME) {
            token = decodeURIComponent(parts.join('='));
        }
    });

    const finish = (err) => {
        res.setHeader('Set-Cookie',
            SESSION_COOKIE_NAME +
            '=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
        );
        callback(err);
    };

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        return finish(null);
    }

    redisClient.del(sessionKey(token), finish);
};


// Restore the logged-in user from the browser session cookie.
app.get('/session', (req, res) => {
    getSession(req, (err, sessionUser) => {
        if(err) {
            req.log.error('session lookup failed', err);
            return res.status(500).send('could not verify session');
        }

        if(!sessionUser) {
            return res.status(401).send('not logged in');
        }

        return res.json({ user: sessionUser });
    });
});

// Logout and destroy the Redis session.
app.post('/logout', (req, res) => {
    destroySession(req, res, (err) => {
        if(err) {
            req.log.error('session deletion failed', err);
            return res.status(500).send('could not log out');
        }

        return res.json({ message: 'Logged out' });
    });
});

// set up Mongo
function mongoConnect() {
    return new Promise((resolve, reject) => {
        var mongoURL = process.env.MONGO_URL || 'mongodb://mongodb:27017/users';
        mongoClient.connect(mongoURL, (error, client) => {
            if(error) {
                reject(error);
            } else {
                db = client.db('users');
                usersCollection = db.collection('users');
                ordersCollection = db.collection('orders');
                resolve('connected');
            }
        });
    });
}

function mongoLoop() {
    mongoConnect().then((r) => {
        mongoConnected = true;
        logger.info('MongoDB connected');
    }).catch((e) => {
        logger.error('ERROR', e);
        setTimeout(mongoLoop, 2000);
    });
}

mongoLoop();

// fire it up!
const port = process.env.USER_SERVER_PORT || '8080';
app.listen(port, () => {
    logger.info('Started on port', port);
});

