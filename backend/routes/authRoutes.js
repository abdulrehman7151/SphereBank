const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const {
    signup,
    login,
    getCurrentUser
} = require("../controllers/authController");

const router = express.Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", authenticate, getCurrentUser);

module.exports = router;
