const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const requireRole = authenticate.requireRole;
const {
    getMyAccount,
    getRecentActivity,
    previewTransfer,
    sendTransfer
} = require("../controllers/bankingController");

const router = express.Router();

router.use(authenticate, requireRole("user"));
router.get("/my-account", getMyAccount);
router.get("/recent-activity", getRecentActivity);
router.post("/transfer-preview", previewTransfer);
router.post("/transfers", sendTransfer);

module.exports = router;
