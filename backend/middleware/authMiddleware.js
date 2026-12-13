const jwt = require("jsonwebtoken");

function authenticate(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Authentication token required" });
    }

    try {
        req.user = jwt.verify(
            authorization.slice(7),
            process.env.JWT_SECRET
        );
        return next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}

module.exports = authenticate;
