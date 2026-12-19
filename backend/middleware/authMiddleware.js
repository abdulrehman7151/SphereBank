const jwt = require("jsonwebtoken");
const db = require("../config/db");

async function authenticate(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Authentication token required" });
    }

    try {
        const tokenUser = jwt.verify(
            authorization.slice(7),
            process.env.JWT_SECRET
        );
        if (!tokenUser.userId || typeof tokenUser.role !== "string") {
            return res.status(401).json({ message: "Invalid authentication token" });
        }

        const [users] = await db.query(
            "SELECT role, status FROM users WHERE user_id = ?",
            [tokenUser.userId]
        );
        const user = users[0];
        if (!user || String(user.status).toUpperCase() !== "ACTIVE") {
            return res.status(403).json({ message: "Account is not active" });
        }
        if (String(user.role).toLowerCase() !== tokenUser.role.toLowerCase()) {
            return res.status(403).json({ message: "Session role is no longer valid" });
        }

        req.user = { ...tokenUser, role: String(user.role).toLowerCase() };
        return next();
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
            return res.status(401).json({ message: "Invalid or expired token" });
        }
        console.error("Authentication failed:", error.message);
        if (!error.name) return res.status(500).json({ message: "Unable to authenticate this request" });
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}

function requireRole(...allowedRoles) {
    const roles = allowedRoles.map((role) => role.toLowerCase());
    return (req, res, next) => {
        if (!req.user || !roles.includes(String(req.user.role).toLowerCase())) {
            return res.status(403).json({ message: "Forbidden: insufficient role" });
        }
        return next();
    };
}

module.exports = authenticate;
module.exports.requireRole = requireRole;
