import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ImagePlus, Save, Upload, User } from 'lucide-react';
import type {
  BranchWithResolvedHod,
  ResolvedHodSummary,
  StudentProfile,
} from '../../types/domain';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { ApiClientError, apiGet, apiPatch, apiPost } from '../../lib/apiClient';
import {
  ReadOnlyResolvedField,
  SelectInput,
  TextInput,
} from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';
import { useToast } from '../../components/ToastProvider';

interface ProfileResponse {
  profile: StudentProfile;
  resolved_hod: ResolvedHodSummary | null;
}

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

export function StudentProfilePage() {
  const photoInputId = useId();
  const { refresh } = useStudentAuth();
  const { showToast } = useToast();

  const [branches, setBranches] = useState<BranchWithResolvedHod[]>([]);
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [branchId, setBranchId] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, branchesRes] = await Promise.all([
        apiGet<ProfileResponse>('/api/v1/student/profile'),
        apiGet<BranchesResponse>('/api/v1/student/branches'),
      ]);
      const p = profileRes.profile;
      setBranches(branchesRes.branches ?? []);
      setFullName(p.full_name);
      setFatherName(p.father_name);
      setRollNumber(p.roll_number ?? '');
      setBranchId(p.branch.id);
      setAcademicYear(p.academic_year);
      setMobileNumber(p.mobile_number ?? '');
      setPhotoUrl(p.profile_photo_url);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load student profile.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === branchId) ?? null,
    [branches, branchId],
  );

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (fullName.trim().length < 2 || fatherName.trim().length < 2) {
      setError('Full name and father name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await apiPatch<ProfileResponse>(
        '/api/v1/student/profile',
        {
          full_name: fullName.trim(),
          father_name: fatherName.trim(),
          roll_number: rollNumber.trim() || null,
          branch_id: branchId,
          academic_year: academicYear,
          mobile_number: mobileNumber.trim() || null,
        },
      );
      setPhotoUrl(updated.profile.profile_photo_url);
      await refresh();
      showToast('Profile details updated.', 'success');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to save profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  }

  function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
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
    if (localPreview) URL.revokeObjectURL(localPreview);
    setSelectedFile(file);
    setLocalPreview(URL.createObjectURL(file));
  }

  async function handleUploadPhoto() {
    if (!selectedFile) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('photo', selectedFile);
      const res = await apiPost<{ profile_photo_url: string }>(
        '/api/v1/student/profile/photo',
        formData,
      );
      setPhotoUrl(res.profile_photo_url);
      setPhotoVersion((v) => v + 1);
      setSelectedFile(null);
      if (localPreview) {
        URL.revokeObjectURL(localPreview);
        setLocalPreview(null);
      }
      await refresh();
      showToast('Profile photo updated cleanly.', 'success');
    } catch (err) {
      setPhotoError(
        err instanceof ApiClientError ? err.message : 'Photo upload failed.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  const displayedPhoto =
    localPreview ??
    (photoUrl ? `${photoUrl}?v=${photoVersion}` : null);

  return (
    <StudentPortalLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Keep your identity details and profile photo up to date. Already
            submitted outpasses keep their immutable submission snapshot.
          </p>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {loading ? (
          <div className="h-56 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ) : (
          <>
            {/* Profile Photo Uploader */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Profile Photo
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Required before submitting an outpass application. Updating
                    your photo never alters past application snapshots.
                  </p>
                </div>
              </div>

              {photoError && (
                <InlineAlert variant="error">{photoError}</InlineAlert>
              )}

              <div className="flex flex-wrap items-center gap-4">
                {displayedPhoto ? (
                  <img
                    src={displayedPhoto}
                    alt={fullName || 'Student profile'}
                    className="h-20 w-20 rounded-xl border border-[#E2E8F0] object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                    <User className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2">
                  <label htmlFor={photoInputId} className="sr-only">
                    Choose profile photo
                  </label>
                  <input
                    id={photoInputId}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileSelect}
                    className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-md file:border-0 file:bg-[#F1F5F9] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#0F172A] hover:file:bg-[#E2E8F0]"
                  />
                  <p className="text-xs text-[#64748B]">
                    Accepted formats: JPG, PNG, WEBP up to 5 MB.
                  </p>
                </div>

                {selectedFile && (
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => void handleUploadPhoto()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F2942] disabled:opacity-50"
                  >
                    {uploadingPhoto ? (
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingPhoto ? 'Uploading...' : 'Save New Photo'}
                    </span>
                  </button>
                )}
              </div>
            </section>

            {/* Profile Form */}
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  label="Full Name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <TextInput
                  label="Father's Name"
                  required
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectInput
                  label="Branch"
                  required
                  options={branches.map((b) => ({
                    value: b.id,
                    label: `${b.code} — ${b.name}${
                      b.is_selectable ? '' : ' (Pending HOD assignment)'
                    }`,
                  }))}
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                />
                <SelectInput
                  label="Academic Year"
                  required
                  options={ACADEMIC_YEAR_OPTIONS}
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                />
              </div>

              <ReadOnlyResolvedField
                label="Assigned Branch HOD"
                value={selectedBranch?.resolved_hod?.full_name ?? null}
                emptyText="Pending HOD assignment"
                helperText="HOD is resolved automatically from your branch mapping."
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  label="Roll Number"
                  optionalTag
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                />
                <TextInput
                  label="Mobile Number"
                  optionalTag
                  type="tel"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>
                  {savingProfile ? 'Saving Profile...' : 'Save Profile'}
                </span>
              </button>
            </form>
          </>
        )}
      </div>
    </StudentPortalLayout>
  );
}
