const operationsQueries = {
    getBranches: (executor) =>
        executor.query(
            `SELECT branch_id AS branchId, branch_code AS branchCode,
                    branch_name AS branchName
             FROM branches
             ORDER BY branch_name ASC`
        ),

    findEmployeeDuplicates: (executor, email, employeeCode) =>
        executor.query(
            `SELECT u.email, e.employee_code AS employeeCode
             FROM users u
             LEFT JOIN employees e ON e.user_id = u.user_id
             WHERE LOWER(u.email) = LOWER(?)
                OR LOWER(e.employee_code) = LOWER(?)`,
            [email, employeeCode]
        ),

    findBranch: (executor, branchId) =>
        executor.query(
            "SELECT branch_id AS branchId FROM branches WHERE branch_id = ?",
            [branchId]
        ),

    createEmployeeUser: (connection, employee) =>
        connection.query(
            `INSERT INTO users
             (name, first_name, last_name, father_name, email, phone_number,
              password_hash, gender, role, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'employee', 'ACTIVE')`,
            [
                employee.name,
                employee.firstName,
                employee.lastName,
                employee.fatherName,
                employee.email,
                employee.phoneNumber,
                employee.passwordHash,
                employee.gender
            ]
        ),

    createEmployeeRecord: (connection, employee) =>
        connection.query(
            `INSERT INTO employees
             (user_id, branch_id, employee_code, first_name, last_name,
              designation, hire_date)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                employee.userId,
                employee.branchId,
                employee.employeeCode,
                employee.firstName,
                employee.lastName,
                employee.designation,
                employee.hireDate
            ]
        ),

    getCustomers: (executor, filters) => {
        const orderBy = {
            name_asc: "LOWER(u.name) ASC",
            name_desc: "LOWER(u.name) DESC",
            account_asc: "LOWER(a.account_number) ASC",
            account_desc: "LOWER(a.account_number) DESC",
            balance_desc: "a.current_balance DESC",
            balance_asc: "a.current_balance ASC",
            newest: "u.created_at DESC",
            oldest: "u.created_at ASC"
        }[filters.sort];
        const search = `%${filters.search}%`;
        return executor.query(
            `SELECT u.user_id AS userId,
                    u.name,
                    u.email,
                    u.phone_number AS phoneNumber,
                    u.created_at AS createdAt,
                    a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status AS accountStatus
             FROM users u
             JOIN accounts a ON a.user_id = u.user_id
             WHERE LOWER(u.role) = ?
               AND UPPER(a.status) = ?
               AND (
                    LOWER(u.name) LIKE LOWER(?)
                    OR LOWER(a.account_number) LIKE LOWER(?)
               )
             ORDER BY ${orderBy}, u.user_id ASC`,
            ["user", filters.status, search, search]
        );
    },

    getEmployees: (executor) =>
        executor.query(
            `SELECT e.employee_id AS employeeId, e.user_id AS userId,
                    e.employee_code AS employeeCode, e.designation,
                    e.hire_date AS hireDate, b.branch_name AS branchName,
                    u.name, u.email, u.status
             FROM employees e
             JOIN users u ON u.user_id = e.user_id
             LEFT JOIN branches b ON b.branch_id = e.branch_id
             WHERE LOWER(u.role) = 'employee'
             ORDER BY e.employee_id DESC`
        ),

    setAccountStatus: (executor, accountId, status) =>
        executor.query(
            "UPDATE accounts SET status = ? WHERE account_id = ?",
            [status, accountId]
        ),

    setEmployeeStatus: (executor, employeeId, status) =>
        executor.query(
            `UPDATE users u
             JOIN employees e ON e.user_id = u.user_id
             SET u.status = ?
             WHERE e.employee_id = ? AND LOWER(u.role) = 'employee'`,
            [status, employeeId]
        )
};

module.exports = operationsQueries;
