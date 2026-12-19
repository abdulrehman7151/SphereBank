const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const requireRole = authenticate.requireRole;
const {
    getMyLoan,
    applyForLoan,
    payLoan
} = require("../controllers/loanController");
const {
    getMyAccount,
    getRecentActivity,
    getTransactionHistory,
    getBeneficiaries,
    addBeneficiary,
    previewTransfer,
    sendTransfer
} = require("../controllers/bankingController");

const router = express.Router();

router.use(authenticate, requireRole("user"));
router.get("/my-account", getMyAccount);
router.get("/recent-activity", getRecentActivity);
router.get("/history", getTransactionHistory);
router.get("/loans/me", getMyLoan);
router.post("/loans", applyForLoan);
router.post("/loans/pay", payLoan);
router.get("/beneficiaries", getBeneficiaries);
router.post("/beneficiaries", addBeneficiary);
router.post("/transfer-preview", previewTransfer);
router.post("/transfers", sendTransfer);

module.exports = router;
