import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { AdminSettingItem } from '../../types/admin';
import { ApiClientError, apiGet, apiPatch } from '../../lib/apiClient';
import { TextInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

interface SettingsResponse {
  settings: Record<string, string>;
  items: AdminSettingItem[];
}

export function AdminSettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<AdminSettingItem[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<SettingsResponse>('/api/v1/admin/settings');
      setSettings(data.items);
      setValues({ ...data.settings });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load institutional settings.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, string | number> = {};
      for (const [k, v] of Object.entries(values)) {
        if (k === 'pass_validity_grace_minutes' || k === 'max_upload_bytes') {
          payload[k] = Number(v);
        } else {
          payload[k] = v;
        }
      }
      const data = await apiPatch<SettingsResponse>(
        '/api/v1/admin/settings',
        payload,
      );
      setSettings(data.items);
      setValues({ ...data.settings });
      showToast('System settings updated.', 'success');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to save system settings.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            System Settings
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Configure institutional timezone, college hours, QR pass validity
            grace window, and upload limits.
          </p>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {loading ? (
          <div className="h-48 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ) : (
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6"
          >
            {settings.map((item) => (
              <TextInput
                key={item.key}
                label={item.key}
                value={values[item.key] ?? ''}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [item.key]: e.target.value }))
                }
                hint={item.description ?? undefined}
                className="font-mono"
              />
            ))}

            <button
              type="submit"
              disabled={saving || settings.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </form>
        )}
      </div>
    </StaffPortalLayout>
  );
}
