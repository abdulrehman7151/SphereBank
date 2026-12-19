import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { bankingRequest } from '../bankingApi'
import './transferPages.css'

type PreviewResponse = { payment: unknown }
type Beneficiary = {
  beneficiaryId: string
  accountNumber: string
  name: string
  accountHolderName: string
}
type BeneficiariesResponse = { beneficiaries: Beneficiary[] }
type AddBeneficiaryResponse = { beneficiary: Beneficiary }

export default function TransferPage() {
  const navigate = useNavigate()
  const [accountNumber, setAccountNumber] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([])
  const [beneficiariesLoading, setBeneficiariesLoading] = useState(true)
  const [beneficiariesError, setBeneficiariesError] = useState('')
  const [addingBeneficiary, setAddingBeneficiary] = useState(false)
  const [newAccountNumber, setNewAccountNumber] = useState('')
  const [newName, setNewName] = useState('')
  const [savingBeneficiary, setSavingBeneficiary] = useState(false)
  const [newBeneficiaryError, setNewBeneficiaryError] = useState('')

  useEffect(() => {
    let active = true
    bankingRequest<BeneficiariesResponse>('beneficiaries')
      .then(({ beneficiaries: savedBeneficiaries }) => {
        if (!active) return
        setBeneficiaries(savedBeneficiaries)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setBeneficiariesError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load saved beneficiaries.',
          )
        }
      })
      .finally(() => {
        if (active) setBeneficiariesLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function addNewBeneficiary() {
    setNewBeneficiaryError('')
    setSavingBeneficiary(true)
    try {
      const { beneficiary } = await bankingRequest<AddBeneficiaryResponse>(
        'beneficiaries',
        {
          method: 'POST',
          body: JSON.stringify({
            accountNumber: newAccountNumber.trim(),
            name: newName.trim(),
          }),
        },
      )
      setBeneficiaries((current) => [
        beneficiary,
        ...current.filter((item) => item.accountNumber !== beneficiary.accountNumber),
      ])
      setAccountNumber(beneficiary.accountNumber)
      setAddingBeneficiary(false)
      setNewAccountNumber('')
      setNewName('')
    } catch (requestError) {
      setNewBeneficiaryError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save this beneficiary.',
      )
    } finally {
      setSavingBeneficiary(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setChecking(true)

    try {
      await bankingRequest<PreviewResponse>('transfer-preview', {
        method: 'POST',
        body: JSON.stringify({
          recipientAccountNumber: accountNumber.trim(),
          amount,
        }),
      })
      navigate('/confirm-payment', {
        state: {
          recipientAccountNumber: accountNumber.trim(),
          amount,
          reviewedAt: new Date().toISOString(),
          saveBeneficiary: false,
        },
      })
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to find that account.',
      )
    } finally {
      setChecking(false)
    }
  }

  return (
    <main className="payment-page">
      <header className="payment-header">
        <Link className="payment-brand" to="/dashboard">
          <span className="payment-brand-mark">B</span> BankSphere
        </Link>
        <Link className="payment-back-link" to="/dashboard">Back to dashboard</Link>
      </header>

      <section className="payment-content">
        <div className="payment-progress" aria-label="Payment step 1 of 2">
          <span className="current">1</span><i /><span>2</span>
          <small>Enter details</small><small>Confirm payment</small>
        </div>

        <div className="payment-card">
          <div className="payment-kicker">TRANSFER MONEY</div>
          <h1>Who are you sending money to?</h1>
          <p className="payment-lede">Choose a saved recipient or enter an account number below.</p>

          <section className="beneficiaries-section" aria-labelledby="beneficiaries-title">
            <div className="beneficiaries-heading">
              <h2 id="beneficiaries-title">Beneficiaries</h2>
              <button
                className="beneficiary-new-button"
                type="button"
                aria-expanded={addingBeneficiary}
                onClick={() => {
                  setAddingBeneficiary((current) => !current)
                  setNewBeneficiaryError('')
                }}
              >
                <span aria-hidden="true">{addingBeneficiary ? '−' : '+'}</span>
                {addingBeneficiary ? 'Close' : 'New'}
              </button>
            </div>

            {beneficiariesLoading && <p className="beneficiary-message" role="status">Loading beneficiaries…</p>}
            {beneficiariesError && <p className="beneficiary-message error" role="alert">{beneficiariesError}</p>}
            {!beneficiariesLoading && !beneficiariesError && beneficiaries.length === 0 && (
              <p className="beneficiary-message">No saved beneficiaries yet. Add an account number below.</p>
            )}
            {beneficiaries.length > 0 && (
              <div className="beneficiary-list">
                {beneficiaries.map((beneficiary) => (
                  <button
                    className={`beneficiary-option${accountNumber === beneficiary.accountNumber ? ' selected' : ''}`}
                    key={beneficiary.beneficiaryId}
                    type="button"
                    aria-pressed={accountNumber === beneficiary.accountNumber}
                    onClick={() => {
                      setAccountNumber((current) =>
                        current === beneficiary.accountNumber ? '' : beneficiary.accountNumber,
                      )
                      setError('')
                    }}
                  >
                    <span className="beneficiary-avatar" aria-hidden="true">
                      {beneficiary.name.trim().slice(0, 1).toUpperCase()}
                    </span>
                    <span className="beneficiary-option-info">
                      <strong>{beneficiary.name}</strong>
                      <small>{beneficiary.accountNumber}</small>
                    </span>
                    <span className="beneficiary-check" aria-hidden="true">
                      {accountNumber === beneficiary.accountNumber ? '✓' : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {addingBeneficiary && (
              <div className="beneficiary-add-panel" id="beneficiary-add-panel">
                <h3>Add a beneficiary</h3>
                <label>
                  Account number
                  <input
                    type="text"
                    value={newAccountNumber}
                    onChange={(event) => setNewAccountNumber(event.target.value)}
                    placeholder="Enter account number"
                    autoComplete="off"
                    maxLength={50}
                  />
                </label>
                <label>
                  Name
                  <input
                    type="text"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="Name to recognize this beneficiary"
                    maxLength={100}
                  />
                </label>
                {newBeneficiaryError && (
                  <p className="payment-error" role="alert">{newBeneficiaryError}</p>
                )}
                <button
                  className="beneficiary-save-button"
                  type="button"
                  disabled={
                    savingBeneficiary ||
                    newAccountNumber.trim().length < 6 ||
                    !newName.trim()
                  }
                  onClick={() => void addNewBeneficiary()}
                >
                  {savingBeneficiary ? 'Saving…' : 'Add beneficiary'}
                </button>
              </div>
            )}
          </section>

          <form className="payment-form" onSubmit={handleSubmit}>
            <label>
              Recipient account number
              <input
                type="text"
                name="accountNumber"
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
                placeholder="Enter account number"
                autoComplete="off"
                maxLength={50}
                required
              />
            </label>

            <label>
              Amount
              <div className="payment-amount-field">
                <span aria-hidden="true">PKR</span>
                <input
                  type="number"
                  name="amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  min="0.01"
                  max="999999999.99"
                  step="0.01"
                  placeholder="0.00"
                  aria-label="Amount in PKR"
                  required
                />
              </div>
            </label>

            {error && <p className="payment-error" role="alert">{error}</p>}

            <button className="payment-primary-button" type="submit" disabled={checking || !accountNumber.trim()}>
              {checking ? 'Checking account…' : 'Send'}
            </button>
          </form>

          <p className="payment-security-note">
            We&apos;ll verify the account before showing the payment confirmation.
          </p>
        </div>
      </section>
    </main>
  )
}
