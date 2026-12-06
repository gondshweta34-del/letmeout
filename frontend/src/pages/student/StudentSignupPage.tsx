import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ImagePlus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  BranchWithResolvedHod,
  StudentAuthPayload,
} from '../../types/domain';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { ApiClientError, apiGet, apiPost } from '../../lib/apiClient';
import {
  PasswordInput,
  ReadOnlyResolvedField,
  SelectInput,
  TextInput,
} from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { AuthSplitShell } from '../../components/layouts/AuthSplitShell';
import { useToast } from '../../components/ToastProvider';

interface BranchesResponse {
  branches: BranchWithResolvedHod[];
}

const ACADEMIC_YEAR_OPTIONS = [
  { value: '1st Year', label: '1st Year' },
  { value: '2nd Year', label: '2nd Year' },
  { value: '3rd Year', label: '3rd Year' },
  { value: '4th Year', label: '4th Year' },
];

const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function StudentSignupPage() {
  const photoInputId = useId();
  const navigate = useNavigate();
  const { setSessionFromSignup } = useStudentAuth();
  const { showToast } = useToast();
  const inFlightRef = useRef(false);

  const [branches, setBranches] = useState<BranchWithResolvedHod[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchesError, setBranchesError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [email, setEmail] = useState('');
  const [branchId, setBranchId] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [receipt, setReceipt] = useState<StudentAuthPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  async function loadBranches() {
    setBranchesLoading(true);
    setBranchesError(null);
    try {
      const data = await apiGet<BranchesResponse>('/api/v1/student/branches');
      setBranches(data.branches ?? []);
    } catch (err) {
      setBranchesError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load active branches from server.',
      );
    } finally {
      setBranchesLoading(false);
    }
  }

  useEffect(() => {
    void loadBranches();
  }, []);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === branchId) ?? null,
    [branches, branchId],
  );

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: `${b.code} — ${b.name}${
          b.is_selectable ? '' : ' (Pending HOD assignment)'
        }`,
      })),
    [branches],
  );

  const hasPendingHodWarning =
    selectedBranch !== null && !selectedBranch.is_selectable;

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    setPhotoError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
      setPhotoError('Only JPG, PNG, or WEBP images are allowed.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Profile photo must be 5 MB or smaller.');
      return;
    }

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  }

  function clearPhoto() {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlightRef.current) return;

    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (fatherName.trim().length < 2) {
      setFormError("Father's name must be at least 2 characters.");
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (!selectedBranch) {
      setFormError('Select your academic branch.');
      return;
    }
    if (!selectedBranch.is_selectable || !selectedBranch.resolved_hod) {
      setFormError(
        'Selected branch is pending HOD assignment. Please contact Admin or choose an assigned branch.',
      );
      return;
    }
    if (!academicYear) {
      setFormError('Select your academic year.');
      return;
    }
    if (password.length < 10) {
      setFormError('Password must be at least 10 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Password and Confirm Password do not match.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);

    try {
      let response: StudentAuthPayload;
      if (photoFile) {
        const formData = new FormData();
        formData.append('full_name', fullName.trim());
        formData.append('father_name', fatherName.trim());
        formData.append('email', email.trim().toLowerCase());
        formData.append('branch_id', branchId);
        formData.append('academic_year', academicYear);
        if (rollNumber.trim()) formData.append('roll_number', rollNumber.trim());
        if (mobileNumber.trim()) {
          formData.append('mobile_number', mobileNumber.trim());
        }
        formData.append('password', password);
        formData.append('profile_photo', photoFile);
        response = await apiPost<StudentAuthPayload>(
          '/api/v1/student/auth/signup',
          formData,
        );
      } else {
        response = await apiPost<StudentAuthPayload>(
          '/api/v1/student/auth/signup',
          {
            full_name: fullName.trim(),
            father_name: fatherName.trim(),
            email: email.trim().toLowerCase(),
            branch_id: branchId,
            academic_year: academicYear,
            roll_number: rollNumber.trim() || null,
            mobile_number: mobileNumber.trim() || null,
            password,
          },
        );
      }

      setSessionFromSignup(response);
      setReceipt(response);
      showToast('Student account created! Save your Login ID.', 'success');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 429) {
          setFormError(
            'Too many registration attempts. Please wait a few minutes and try again.',
          );
        } else if (err.status === 415) {
          setFormError(
            err.message ||
              'Uploaded photo format was rejected. Use a valid JPG, PNG, or WEBP image.',
          );
        } else if (err.status === 409) {
          setFormError(err.message);
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Unable to complete registration right now.');
      }
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleCopyId() {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.student.login_code);
      setCopied(true);
      showToast('Student Login ID copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      showToast('Copy failed — please record your ID manually.', 'error');
    }
  }

  function handleDownloadReceipt() {
    if (!receipt) return;
    const content = [
      'CAMPUS OUTPASS SYSTEM - STUDENT LOGIN RECEIPT',
      '=============================================',
      `Student Login ID : ${receipt.student.login_code}`,
      `Full Name        : ${receipt.profile.full_name}`,
      `Email            : ${receipt.student.email}`,
      `Branch           : ${receipt.profile.branch.code} - ${receipt.profile.branch.name}`,
      `Academic Year    : ${receipt.profile.academic_year}`,
      '',
      'Use your Student Login ID and password to sign in.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${receipt.student.login_code}-receipt.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (receipt) {
    return (
      <AuthSplitShell
        mode="signup"
        title="Save Your Student Login ID"
        subtitle="Your account is active. Keep your generated Student Login ID safe—you will use it every time you sign in."
        highlights={[
          'Your Student Login ID is unique and system-generated.',
          'No email OTP was needed to activate your account.',
          'Upload your profile photo anytime in My Profile before applying.',
        ]}
      >
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                Account Created Successfully
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Save your generated Student Login ID below. Use this ID with
                your password for all future logins.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
              Your Student Login ID
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-2xl font-bold tracking-wide text-[#0F2942]">
                {receipt.student.login_code}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F2942]"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied!' : 'Copy ID'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Receipt</span>
                </button>
              </div>
            </div>
            <p className="sr-only" aria-live="polite">
              {copied
                ? `Copied ${receipt.student.login_code} to clipboard.`
                : ''}
            </p>
          </div>

          <dl className="grid gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#64748B]">Full Name</dt>
              <dd className="font-medium text-[#0F172A]">
                {receipt.profile.full_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Registered Email</dt>
              <dd className="font-medium text-[#0F172A]">
                {receipt.student.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Branch</dt>
              <dd className="font-medium text-[#0F172A]">
                {receipt.profile.branch.code} — {receipt.profile.branch.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Academic Year</dt>
              <dd className="font-medium text-[#0F172A]">
                {receipt.profile.academic_year}
              </dd>
            </div>
          </dl>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#1E3A8A] focus:ring-[#1D4ED8]"
            />
            <span>
              I have copied or downloaded my Student Login ID (
              <span className="font-mono font-semibold">
                {receipt.student.login_code}
              </span>
              ) for future sign-ins.
            </span>
          </label>

          <button
            type="button"
            disabled={!savedConfirmed}
            onClick={() => navigate('/student/dashboard')}
            className="min-h-[44px] w-full rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue to Student Dashboard
          </button>
        </div>
      </AuthSplitShell>
    );
  }

  return (
    <AuthSplitShell
      mode="signup"
      title="Create Student Account"
      subtitle="Register once to receive your unique Student Login ID. Your branch automatically resolves your assigned HOD."
      highlights={[
        'Instant account activation — no email OTP verification needed.',
        'Backend generates a unique Student Login ID on completion.',
        'Profile photo is optional now, and required before submitting an outpass.',
      ]}
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">
            Student Registration
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Fields marked <span className="font-semibold text-[#DC2626]">*</span>{' '}
            are required.
          </p>
        </div>

        {branchesError && (
          <InlineAlert variant="warning" title="Branches unavailable">
            <div className="flex items-center justify-between gap-2">
              <span>{branchesError}</span>
              <button
                type="button"
                onClick={() => void loadBranches()}
                className="rounded border border-[#FDE68A] bg-white px-2.5 py-1 text-xs font-semibold text-[#92400E]"
              >
                Retry
              </button>
            </div>
          </InlineAlert>
        )}

        {!branchesLoading && !branchesError && branches.length === 0 && (
          <InlineAlert variant="warning" title="No active branches configured">
            No academic branches are currently available for registration.
            Please ask your Campus Admin to configure branches and HOD mappings.
          </InlineAlert>
        )}

        {formError && <InlineAlert variant="error">{formError}</InlineAlert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Full Name"
              required
              placeholder="Riya Verma"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
            <TextInput
              label="Father's Name"
              required
              placeholder="Rajesh Verma"
              value={fatherName}
              onChange={(e) => setFatherName(e.target.value)}
            />
          </div>

          <TextInput
            label="Email Address"
            type="email"
            required
            placeholder="riya.verma@college.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            hint="Used for account uniqueness (no email OTP required at signup)."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectInput
              label="Branch"
              required
              placeholder={
                branchesLoading ? 'Loading branches...' : 'Select branch'
              }
              disabled={branchesLoading || branches.length === 0}
              options={branchOptions}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            />
            <SelectInput
              label="Academic Year"
              required
              placeholder="Select year"
              options={ACADEMIC_YEAR_OPTIONS}
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            />
          </div>

          <ReadOnlyResolvedField
            label="Assigned Branch HOD"
            value={selectedBranch?.resolved_hod?.full_name ?? null}
            emptyText={
              hasPendingHodWarning
                ? 'Pending HOD assignment'
                : 'Select a branch to auto-display assigned HOD'
            }
            helperText="HOD is resolved automatically from your branch mapping."
          />

          {hasPendingHodWarning && (
            <InlineAlert variant="warning" title="Pending HOD assignment">
              This branch does not have an active HOD assigned yet. Registration
              requires a branch with an active HOD.
            </InlineAlert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Roll Number"
              optionalTag
              placeholder="e.g. 23CSE042"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
            />
            <TextInput
              label="Mobile Number"
              type="tel"
              optionalTag
              placeholder="10-digit mobile"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              autoComplete="tel"
            />
          </div>

          {/* Optional Profile Photo */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={photoInputId}
                className="text-sm font-medium text-[#0F172A]"
              >
                Profile Photo
              </label>
              <span className="text-xs font-medium text-[#64748B]">
                Optional at signup
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Selected profile preview"
                  className="h-14 w-14 rounded-lg border border-[#E2E8F0] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-[#E2E8F0] text-[#475569]">
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <input
                  id={photoInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-md file:border-0 file:bg-[#1E3A8A] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0F2942]"
                />
                <p className="text-xs text-[#64748B]">
                  JPG, PNG, or WEBP up to 5 MB. Required before applying for an
                  outpass.
                </p>
              </div>

              {photoFile && (
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label="Remove profile photo"
                  className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {photoError && (
              <p role="alert" className="text-xs font-medium text-[#DC2626]">
                {photoError}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordInput
              label="Password"
              required
              showStrengthMeter
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              hint="Minimum 10 characters."
            />
            <PasswordInput
              label="Confirm Password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              branchesLoading ||
              branches.length === 0 ||
              hasPendingHodWarning
            }
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2942] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {submitting ? 'Creating Account...' : 'Create Student Account'}
            </span>
          </button>
        </form>
      </div>
    </AuthSplitShell>
  );
}
