const express = require("express");
const authenticate = require("../middleware/authMiddleware");
const requireRole = authenticate.requireRole;
const {
    getCustomers,
    getBranches,
    getEmployees,
    createEmployee,
    updateAccountStatus,
    updateEmployeeStatus
} = require("../controllers/operationsController");

const router = express.Router();
router.use(authenticate, requireRole("admin"));
router.get("/users", getCustomers);
router.get("/branches", getBranches);
router.get("/employees", getEmployees);
router.post("/employees", createEmployee);
router.patch("/accounts/:accountId/status", updateAccountStatus);
router.patch("/employees/:employeeId/status", updateEmployeeStatus);

module.exports = router;
