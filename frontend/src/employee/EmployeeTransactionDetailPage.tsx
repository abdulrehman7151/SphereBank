import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { employeeRequest, formatDate, formatMoney } from './employeeApi'
import type { EmployeeTransaction } from './employeeApi'

type TransactionEntry = {
  entryId: string
  entryType: string
  amount: string | null
  balanceAfter: string | null
  accountId: string
  accountNumber: string
  currency: string | null
  accountStatus: string
  userId: string
  accountHolder: string
  accountHolderEmail: string
}
type TransactionDetails = EmployeeTransaction & {
  description: string | null
  channel: string | null
  failureReason: string | null
  statusHistory: { status: string; createdAt: string }[]
  statusHistoryAvailable: boolean
}
type TransactionResponse = { transaction: TransactionDetails; entries: TransactionEntry[] }

function StatusBadge({ status }: { status: string | null }) {
  const value = status || 'UNKNOWN'
  return <span className={`employee-status status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{value}</span>
}

export default function EmployeeTransactionDetailPage() {
  const { transactionId = '' } = useParams()
  const [data, setData] = useState<TransactionResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    employeeRequest<TransactionResponse>(`transactions/${encodeURIComponent(transactionId)}`, { signal: controller.signal })
      .then((response) => {
        setData(response)
        setError('')
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load transaction.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [transactionId])

  if (loading || (!error && data?.transaction.transactionId !== transactionId)) return <section><p className="employee-eyebrow">TRANSACTION INSPECTION</p><h1 className="employee-detail-title">Loading transaction…</h1></section>
  if (error || !data || data.transaction.transactionId !== transactionId) return <section><Link className="employee-back-link" to="/employee/transactions">← Transactions</Link><div className="employee-alert" role="alert">{error || 'Transaction not found.'}</div></section>

  const transaction = data.transaction
  const senderEntry = data.entries.find((entry) => entry.entryType.toUpperCase() === 'DEBIT')
  const receiverEntry = data.entries.find((entry) => entry.entryType.toUpperCase() === 'CREDIT')

  return (
    <section>
      <Link className="employee-back-link" to="/employee/transactions">← Transactions</Link>
      <div className="employee-page-heading employee-detail-heading">
        <div><p className="employee-eyebrow">TRANSACTION INSPECTION · ID {transaction.transactionId}</p><h1>{transaction.transactionType || 'Transaction'}</h1><p>{transaction.referenceNumber || 'No reference number recorded'}</p></div>
        <StatusBadge status={transaction.status} />
      </div>
      <div className="employee-transaction-summary">
        <span>Transaction amount</span>
        <strong>{formatMoney(transaction.amount, transaction.currency || 'PKR')}</strong>
        <small>{formatDate(transaction.createdAt)}</small>
      </div>
      <div className="employee-detail-grid">
        <section className="employee-panel employee-profile-card">
          <div className="employee-panel-heading"><div><h2>Transaction information</h2><p>Recorded transaction fields</p></div></div>
          <dl className="employee-detail-fields">
            <div><dt>Transaction ID</dt><dd>{transaction.transactionId}</dd></div>
            <div><dt>Reference number</dt><dd>{transaction.referenceNumber || 'Not recorded'}</dd></div>
            <div><dt>Type</dt><dd>{transaction.transactionType || 'Not recorded'}</dd></div>
            <div><dt>Amount</dt><dd>{formatMoney(transaction.amount, transaction.currency || 'PKR')}</dd></div>
            <div><dt>Currency</dt><dd>{transaction.currency || 'Not recorded'}</dd></div>
            <div><dt>Status</dt><dd><StatusBadge status={transaction.status} /></dd></div>
            <div><dt>Date and time</dt><dd>{formatDate(transaction.createdAt)}</dd></div>
            <div><dt>Initiated by</dt><dd>{transaction.initiatedByUserId ? <Link to={`/employee/users/${transaction.initiatedByUserId}`}>User {transaction.initiatedByUserId}</Link> : 'Not recorded'}</dd></div>
            <div><dt>Description</dt><dd>{transaction.description || 'Not stored in database'}</dd></div>
            <div><dt>Channel</dt><dd>{transaction.channel || 'Not stored in database'}</dd></div>
            <div><dt>Failure reason</dt><dd>{transaction.failureReason || 'Not stored in database'}</dd></div>
          </dl>
        </section>
        <section className="employee-panel employee-profile-card">
          <div className="employee-panel-heading"><div><h2>Transaction parties</h2><p>Source and destination from ledger entries</p></div></div>
          <div className="employee-party-list">
            <Party title="Sender / source" entry={senderEntry} empty={transaction.senderName} />
            <div className="employee-party-divider">↓</div>
            <Party title="Receiver / destination" entry={receiverEntry} empty={transaction.receiverName} />
          </div>
          <div className="employee-history-note">
            <strong>Status history</strong>
            <p>{transaction.statusHistoryAvailable ? 'Status history available.' : 'Status-change history is not stored in the current database schema.'}</p>
            {transaction.statusHistory.map((item, index) => <small key={`${item.status}-${index}`}>{item.status} · {formatDate(item.createdAt)}</small>)}
          </div>
        </section>
      </div>
      <section className="employee-panel employee-history-panel">
        <div className="employee-panel-heading"><div><h2>Ledger entries</h2><p>All account entries recorded for this transaction</p></div></div>
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Entry</th><th>Account holder</th><th>Account</th><th>Amount</th><th>Balance after</th><th>Account status</th></tr></thead>
            <tbody>
              {data.entries.map((entry) => (
                <tr key={entry.entryId}>
                  <td><StatusBadge status={entry.entryType} /></td>
                  <td><Link to={`/employee/users/${entry.userId}`}>{entry.accountHolder}</Link><small>{entry.accountHolderEmail}</small></td>
                  <td><Link to={`/employee/accounts/${entry.accountId}`}>{entry.accountNumber}</Link></td>
                  <td>{formatMoney(entry.amount, entry.currency || transaction.currency || 'PKR')}</td>
                  <td>{formatMoney(entry.balanceAfter, entry.currency || transaction.currency || 'PKR')}</td>
                  <td><StatusBadge status={entry.accountStatus} /></td>
                </tr>
              ))}
              {!data.entries.length && <tr><td className="employee-empty" colSpan={6}>No ledger entries are associated with this transaction.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}

function Party({ title, entry, empty }: { title: string; entry: TransactionEntry | undefined; empty: string | null }) {
  if (!entry) {
    return <div className="employee-party"><small>{title}</small><strong>{empty || 'Not recorded'}</strong><span>Ledger counterparty not recorded</span></div>
  }
  return (
    <div className="employee-party">
      <small>{title}</small>
      <strong><Link to={`/employee/users/${entry.userId}`}>{entry.accountHolder}</Link></strong>
      <span>{entry.accountHolderEmail}</span>
      <span>Account <Link to={`/employee/accounts/${entry.accountId}`}>{entry.accountNumber}</Link></span>
    </div>
  )
}
