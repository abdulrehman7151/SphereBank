import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { clearAuthSession } from '../authApi'
import {
  createEmployee,
  operationsRequest,
  updateEmployeeStatus,
  type EmployeeBranch,
  type EmployeeRecord,
} from './opsConsoleApi'
import UsersPanel from './UsersPanel'
import './operationsConsole.css'

type View = 'users' | 'overview'

export default function OperationsConsole() {
  const [view, setView] = useState<View>('users')
  const [employees, setEmployees] = useState<EmployeeRecord[]>([])
  const [branches, setBranches] = useState<EmployeeBranch[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [busyEmployee, setBusyEmployee] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (view !== 'overview') return
    let active = true
    Promise.all([
      operationsRequest<{ employees: EmployeeRecord[] }>('employees'),
      operationsRequest<{ branches: EmployeeBranch[] }>('branches'),
    ])
      .then(([employeeResult, branchResult]) => {
        if (!active) return
        setEmployees(employeeResult.employees)
        setBranches(branchResult.branches)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load employees.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [view])

  async function refreshEmployees() {
    const result = await operationsRequest<{ employees: EmployeeRecord[] }>('employees')
    setEmployees(result.employees)
  }

  async function handleAddEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      await createEmployee({
        name: String(formData.get('name') || ''),
        fatherName: String(formData.get('fatherName') || ''),
        email: String(formData.get('email') || ''),
        phoneNumber: String(formData.get('phoneNumber') || ''),
        password: String(formData.get('password') || ''),
        gender: String(formData.get('gender') || ''),
        employeeCode: String(formData.get('employeeCode') || ''),
        designation: String(formData.get('designation') || ''),
        branchId: String(formData.get('branchId') || ''),
        hireDate: String(formData.get('hireDate') || ''),
      })
      form.reset()
      setSuccess('Employee created successfully.')
      await refreshEmployees()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create employee.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleStatusChange(employee: EmployeeRecord) {
    const isTerminated = employee.status.toUpperCase() === 'TERMINATED'
    const status = isTerminated ? 'ACTIVE' : 'TERMINATED'
    setBusyEmployee(employee.employeeId)
    setError('')
    setSuccess('')
    try {
      await updateEmployeeStatus(employee.employeeId, status)
      setEmployees((current) =>
        current.map((item) =>
          item.employeeId === employee.employeeId
            ? { ...item, status }
            : item,
        ),
      )
      setSuccess(isTerminated ? 'Employee reinstated.' : 'Employee terminated.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update employee status.')
    } finally {
      setBusyEmployee('')
    }
  }

  function signOut() {
    clearAuthSession()
    window.location.replace('/')
  }

  return (
    <main className="ops-shell">
      <aside className="ops-sidebar">
        <div className="ops-brand">
          <span className="ops-brand-mark">B</span>
          <span>BankSphere<small>OPERATIONS CONSOLE</small></span>
        </div>
        <div className="ops-sidebar-title">MANAGEMENT</div>
        <nav className="ops-navigation" aria-label="Operations views">
          <button
            aria-current={view === 'users' ? 'page' : undefined}
            className={`ops-nav-link${view === 'users' ? ' selected' : ''}`}
            onClick={() => {
              setLoading(false)
              setView('users')
            }}
            type="button"
          >Users</button>
          <button
            aria-current={view === 'overview' ? 'page' : undefined}
            className={`ops-nav-link${view === 'overview' ? ' selected' : ''}`}
            onClick={() => {
              setLoading(true)
              setError('')
              setView('overview')
            }}
            type="button"
          >Employees</button>
        </nav>
        <div className="ops-sidebar-bottom">
          <p>Restricted workspace<br /><span>Administrator access only</span></p>
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </aside>

      <section className="ops-main">
        <header className="ops-topbar">
          <span>BankSphere <i>/</i> Operations</span>
          <span className="ops-access"><i /> Secure console</span>
        </header>
        <div className="ops-content">
          {view === 'users' ? (
            <UsersPanel />
          ) : (
            <section>
              <div className="ops-heading">
                <div>
                  <p className="ops-eyebrow">WORKFORCE</p>
                  <h1>Employees</h1>
                  <p>View existing employee records.</p>
                </div>
              </div>
              {error && <p className="ops-alert error" role="alert">{error}</p>}
              {success && <p className="ops-alert success" role="status">{success}</p>}
              <div className="ops-panel">
                <div className="ops-table-wrap">
                  <table className="ops-table">
                    <thead><tr><th>Employee</th><th>Code</th><th>Position</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {employees.map((employee) => (
                        <tr key={employee.employeeId}>
                          <td><div className="ops-person"><span>{employee.name.slice(0, 1).toUpperCase()}</span><div><strong>{employee.name}</strong><small>{employee.email}</small></div></div></td>
                          <td>{employee.employeeCode || '—'}</td>
                          <td>{employee.designation || '—'}</td>
                          <td>{employee.branchName || '—'}</td>
                          <td><span className={`ops-status ops-status-${employee.status.toLowerCase()}`}>{employee.status}</span></td>
                          <td>
                            <button
                              className={`ops-action${employee.status.toUpperCase() === 'TERMINATED' ? '' : ' danger'}`}
                              disabled={busyEmployee === employee.employeeId}
                              onClick={() => void handleStatusChange(employee)}
                              type="button"
                            >
                              {busyEmployee === employee.employeeId
                                ? 'Saving…'
                                : employee.status.toUpperCase() === 'TERMINATED'
                                  ? 'Reinstate'
                                  : 'Terminate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!loading && employees.length === 0 && <tr><td className="ops-empty" colSpan={6}>No employees found.</td></tr>}
                      {loading && <tr><td className="ops-empty" colSpan={6}>Loading employees…</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              <section className="ops-panel ops-add-employee">
                <div className="ops-add-heading">
                  <h2>Add Employee</h2>
                  <p>Create an employee account only. No customer or administrator account is created.</p>
                </div>
                <form className="ops-employee-form" onSubmit={(event) => void handleAddEmployee(event)}>
                  <label>Full name<input name="name" autoComplete="name" required /></label>
                  <label>Father&apos;s name<input name="fatherName" required /></label>
                  <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
                  <label>Phone number<input name="phoneNumber" type="tel" autoComplete="tel" required /></label>
                  <label>
                    Gender
                    <select name="gender" defaultValue="" required>
                      <option value="" disabled>Select gender</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="non_binary">Non-binary</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </label>
                  <label>Employee code<input name="employeeCode" required /></label>
                  <label>Designation<input name="designation" required /></label>
                  <label>
                    Branch
                    <select name="branchId" defaultValue="">
                      <option value="">No branch assigned</option>
                      {branches.map((branch) => (
                        <option key={branch.branchId} value={branch.branchId}>
                          {branch.branchName}{branch.branchCode ? ` (${branch.branchCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>Hire date<input name="hireDate" type="date" /></label>
                  <label>Temporary password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
                  <div className="ops-form-actions">
                    <button type="submit" className="ops-create-button" disabled={submitting}>
                      {submitting ? 'Creating employee…' : 'Create employee'}
                    </button>
                  </div>
                </form>
              </section>
            </section>
          )}
        </div>
      </section>
    </main>
  )
}
