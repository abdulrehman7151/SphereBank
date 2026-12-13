
const mysql = require("mysql2/promise");
require("dotenv").config({
    path: require("path").resolve(__dirname, "../.env")
});

const connectionUrl = new URL(process.env.MYSQL_PUBLIC_URL);

const db = mysql.createPool({
    host: connectionUrl.hostname,
    port: Number(connectionUrl.port),
    user: decodeURIComponent(connectionUrl.username),
    password: decodeURIComponent(connectionUrl.password),
    database: connectionUrl.pathname.slice(1),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

console.log("Database host:", connectionUrl.hostname);
console.log("Database port:", connectionUrl.port);

module.exports = db;
