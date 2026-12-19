import { useEffect, useState } from 'react'
import { employeeRequest, formatDate } from './employeeApi'

type EmployeeProfile = {
  userId: string
  employeeId: string
  name: string
  email: string
  phoneNumber: string | null
  userStatus: string
  createdAt: string | null
  employeeCode: string | null
  designation: string | null
  hireDate: string | null
  branchName: string | null
  branchCode: string | null
}

export default function EmployeeProfilePage() {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    employeeRequest<{ profile: EmployeeProfile }>('profile', { signal: controller.signal })
      .then((response) => setProfile(response.profile))
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load your profile.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <section>
      <div className="employee-page-heading"><div><p className="employee-eyebrow">EMPLOYEE ACCOUNT</p><h1>My profile</h1><p>Your employee account information.</p></div></div>
      {error && <div className="employee-alert" role="alert">{error}</div>}
      <section className="employee-panel employee-profile-panel">
        {loading ? <p className="employee-empty employee-padding">Loading profile…</p> : profile ? (
          <>
            <div className="employee-profile-hero">
              <span className="employee-profile-avatar">{profile.name.slice(0, 1).toUpperCase()}</span>
              <div><h2>{profile.name}</h2><p>{profile.designation || 'Employee'} · {profile.employeeCode || 'No employee code'}</p></div>
              <span className={`employee-status status-${profile.userStatus.toLowerCase()}`}>{profile.userStatus}</span>
            </div>
            <dl className="employee-detail-fields employee-profile-fields">
              <div><dt>Employee ID</dt><dd>{profile.employeeId}</dd></div>
              <div><dt>User ID</dt><dd>{profile.userId}</dd></div>
              <div><dt>Email address</dt><dd>{profile.email}</dd></div>
              <div><dt>Phone number</dt><dd>{profile.phoneNumber || 'Not recorded'}</dd></div>
              <div><dt>Designation</dt><dd>{profile.designation || 'Not recorded'}</dd></div>
              <div><dt>Employee code</dt><dd>{profile.employeeCode || 'Not recorded'}</dd></div>
              <div><dt>Branch</dt><dd>{profile.branchName || 'Not assigned'}{profile.branchCode ? ` (${profile.branchCode})` : ''}</dd></div>
              <div><dt>Hire date</dt><dd>{formatDate(profile.hireDate)}</dd></div>
              <div><dt>Account created</dt><dd>{formatDate(profile.createdAt)}</dd></div>
            </dl>
          </>
        ) : !error ? <p className="employee-empty employee-padding">Employee profile was not found.</p> : null}
      </section>
    </section>
  )
}
