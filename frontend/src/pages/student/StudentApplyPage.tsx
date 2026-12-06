import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileUp, Send, Trash2, User } from 'lucide-react';
import type {
  OutpassType,
  ResolvedHodSummary,
  StudentProfile,
} from '../../types/domain';
import type { StudentApplicationItem } from '../../types/student';
import { ApiClientError, apiGet, apiPost } from '../../lib/apiClient';
import {
  DateTimeInput,
  ReadOnlyResolvedField,
  Textarea,
  TextInput,
} from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';
import { useToast } from '../../components/ToastProvider';

interface ProfileResponse {
  profile: StudentProfile;
  resolved_hod: ResolvedHodSummary | null;
}

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function StudentApplyPage() {
  const attachmentInputId = useId();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const inFlightRef = useRef(false);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [resolvedHod, setResolvedHod] = useState<ResolvedHodSummary | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);

  const [outpassType, setOutpassType] = useState<OutpassType>('TEMPORARY');
  const [departureAt, setDepartureAt] = useState('');
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setLoadError(null);
    try {
      const res = await apiGet<ProfileResponse>('/api/v1/student/profile');
      setProfile(res.profile);
      setResolvedHod(res.resolved_hod);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load your profile.',
      );
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const missingPhoto = Boolean(profile && !profile.profile_photo_url);
  const missingHod = Boolean(profile && !resolvedHod);
  const blocked = missingPhoto || missingHod;

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    setAttachmentError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_ATTACHMENT_TYPES.has(file.type)) {
      setAttachmentError('Only PDF, JPG, or PNG attachments are allowed.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentError('Attachment must be 5 MB or smaller.');
      return;
    }
    setAttachment(file);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlightRef.current || blocked) return;

    setFormError(null);
    if (!departureAt || !expectedReturnAt) {
      setFormError('Specify both departure and expected return date/time.');
      return;
    }
    const depDate = new Date(departureAt);
    const retDate = new Date(expectedReturnAt);
    if (Number.isNaN(depDate.getTime()) || Number.isNaN(retDate.getTime())) {
      setFormError('Enter valid departure and expected return timestamps.');
      return;
    }
    if (retDate <= depDate) {
      setFormError('Expected return must be strictly after departure time.');
      return;
    }
    if (reason.trim().length < 5) {
      setFormError('Reason must be at least 5 characters.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);

    try {
      let response: { application: StudentApplicationItem };
      if (attachment) {
        const formData = new FormData();
        formData.append('outpass_type', outpassType);
        formData.append('departure_at', depDate.toISOString());
        formData.append('expected_return_at', retDate.toISOString());
        if (destination.trim()) {
          formData.append('destination', destination.trim());
        }
        formData.append('reason', reason.trim());
        formData.append('attachment', attachment);
        response = await apiPost<{ application: StudentApplicationItem }>(
          '/api/v1/student/applications',
          formData,
        );
      } else {
        response = await apiPost<{ application: StudentApplicationItem }>(
          '/api/v1/student/applications',
          {
            outpass_type: outpassType,
            departure_at: depDate.toISOString(),
            expected_return_at: retDate.toISOString(),
            destination: destination.trim() || null,
            reason: reason.trim(),
          },
        );
      }

      showToast(
        `Outpass ${response.application.reference_number} submitted!`,
        'success',
      );
      navigate(`/student/applications/${response.application.id}`);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit outpass application.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <StudentPortalLayout>
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Apply for Outpass
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Your profile snapshot and branch HOD are attached automatically.
          </p>
        </div>

        {loadError && <InlineAlert variant="error">{loadError}</InlineAlert>}

        {loadingProfile ? (
          <div className="h-48 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ) : (
          profile && (
            <>
              {missingPhoto && (
                <InlineAlert
                  variant="error"
                  title="Profile photo required before applying"
                >
                  Upload your profile photo in My Profile before submitting an
                  outpass.{' '}
                  <Link
                    to="/student/profile"
                    className="font-semibold underline"
                  >
                    Go to My Profile &rarr;
                  </Link>
                </InlineAlert>
              )}

              {missingHod && (
                <InlineAlert
                  variant="warning"
                  title="Branch HOD assignment pending"
                >
                  Your branch ({profile.branch.code}) currently has no active
                  HOD assigned. Applications cannot be routed until Admin
                  assigns a branch HOD.
                </InlineAlert>
              )}

              {/* Read-Only Student Snapshot & Auto-Resolved HOD Card */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="flex items-center gap-4">
                  {profile.profile_photo_url && !photoError ? (
                    <img
                      src={profile.profile_photo_url}
                      alt={profile.full_name}
                      onError={() => setPhotoError(true)}
                      className="h-14 w-14 shrink-0 rounded-xl border border-[#E2E8F0] object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                      <User className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-[#0F172A]">
                      {profile.full_name}
                    </p>
                    <p className="text-xs text-[#475569]">
                      Father: {profile.father_name} &bull; {profile.branch.code}{' '}
                      &bull; {profile.academic_year}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {profile.roll_number
                        ? `Roll: ${profile.roll_number}`
                        : 'No roll number'}{' '}
                      &bull;{' '}
                      {profile.mobile_number
                        ? `Mobile: ${profile.mobile_number}`
                        : 'No mobile number'}
                    </p>
                  </div>
                </div>

                <ReadOnlyResolvedField
                  label="Assigned Approving HOD"
                  value={resolvedHod?.full_name ?? null}
                  emptyText="Pending HOD assignment"
                  helperText="Auto-resolved from your branch; cannot be changed manually."
                />
              </section>

              {/* Outpass Application Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
              >
                {formError && (
                  <InlineAlert variant="error">{formError}</InlineAlert>
                )}

                <div className="space-y-2">
                  <span className="block text-sm font-medium text-[#0F172A]">
                    Outpass Type <span className="text-[#DC2626]">*</span>
                  </span>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      {
                        value: 'TEMPORARY' as const,
                        title: 'Temporary Outpass',
                        desc: 'Same-day exit returning during regular college hours.',
                      },
                      {
                        value: 'FULL_DAY' as const,
                        title: 'Full-Day Outpass',
                        desc: 'Will not return during college hours (allows overnight/multi-day return).',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors ${
                          outpassType === opt.value
                            ? 'border-[#1E3A8A] bg-[#EFF6FF]'
                            : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="outpass_type"
                          value={opt.value}
                          checked={outpassType === opt.value}
                          onChange={() => setOutpassType(opt.value)}
                          className="mt-1 h-4 w-4 text-[#1E3A8A]"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#0F172A]">
                            {opt.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#475569]">
                            {opt.desc}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <DateTimeInput
                    label="Departure Date & Time"
                    required
                    value={departureAt}
                    onChange={(e) => setDepartureAt(e.target.value)}
                  />
                  <DateTimeInput
                    label="Expected Return Date & Time"
                    required
                    value={expectedReturnAt}
                    onChange={(e) => setExpectedReturnAt(e.target.value)}
                  />
                </div>

                <TextInput
                  label="Destination"
                  optionalTag
                  placeholder="e.g. City Hospital, Bus Stand"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                />

                <Textarea
                  label="Reason for Outpass"
                  required
                  maxLength={1000}
                  placeholder="Explain the purpose of your outpass..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />

                {/* Optional Handwritten Attachment */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={attachmentInputId}
                      className="text-sm font-medium text-[#0F172A]"
                    >
                      Handwritten Letter / Supporting Document
                    </label>
                    <span className="text-xs font-medium text-[#64748B]">
                      Optional
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3">
                    <FileUp
                      className="h-5 w-5 shrink-0 text-[#475569]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        id={attachmentInputId}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        onChange={handleAttachmentChange}
                        className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-md file:border-0 file:bg-[#1E3A8A] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0F2942]"
                      />
                      <p className="text-xs text-[#64748B]">
                        PDF, JPG, or PNG up to 5 MB.
                      </p>
                    </div>
                    {attachment && (
                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        aria-label="Remove attachment"
                        className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#DC2626] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {attachmentError && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[#DC2626]"
                    >
                      {attachmentError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || blocked}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Submitting Outpass...'
                      : 'Submit Outpass Application'}
                  </span>
                </button>
              </form>
            </>
          )
        )}
      </div>
    </StudentPortalLayout>
  );
}
