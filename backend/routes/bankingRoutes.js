const express = require("express");
const authenticate = require("../middleware/authMiddleware");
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

router.use(authenticate);
router.get("/my-account", getMyAccount);
router.get("/recent-activity", getRecentActivity);
router.get("/history", getTransactionHistory);
router.get("/beneficiaries", getBeneficiaries);
router.post("/beneficiaries", addBeneficiary);
router.post("/transfer-preview", previewTransfer);
router.post("/transfers", sendTransfer);

module.exports = router;
