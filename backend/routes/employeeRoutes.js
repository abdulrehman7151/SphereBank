const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const requireRole = authenticate.requireRole;
const employeeController = require("../controllers/employeeController");

const router = express.Router();

router.use(authenticate, requireRole("employee"));
router.get("/dashboard", employeeController.getDashboard);
router.get("/search", employeeController.globalSearch);
router.get("/profile", employeeController.getProfile);
router.get("/users", employeeController.getUsers);
router.get("/users/:userId/transactions", employeeController.getUserTransactions);
router.get("/users/:userId", employeeController.getUserDetails);
router.get("/accounts", employeeController.getAccounts);
router.get("/accounts/:accountId/transactions", employeeController.getAccountTransactions);
router.get("/accounts/:accountId", employeeController.getAccountDetails);
router.get("/transactions", employeeController.getTransactions);
router.get("/transactions/:transactionId", employeeController.getTransactionDetails);

module.exports = router;
