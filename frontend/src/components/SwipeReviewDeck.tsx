import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import gsap from 'gsap';
import { Draggable } from 'gsap/Draggable';
import {
  CheckCircle2,
  Download,
  Inbox,
  User,
  XCircle,
} from 'lucide-react';
import type { HodApplicationItem } from '../types/hod';
import {
  HodApproveConfirmDialog,
  HodRejectConfirmDialog,
} from './hod/HodDecisionDialogs';
import { StatusBadge } from './StatusBadge';

gsap.registerPlugin(Draggable);

const SWIPE_THRESHOLD = 110;

export interface SwipeReviewDeckProps {
  items: HodApplicationItem[];
  onApprove: (applicationId: string, remarks?: string) => Promise<void>;
  onReject: (applicationId: string, rejectionReason: string) => Promise<void>;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function SwipeReviewDeck({
  items,
  onApprove,
  onReject,
}: SwipeReviewDeckProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const approveBadgeRef = useRef<HTMLDivElement | null>(null);
  const rejectBadgeRef = useRef<HTMLDivElement | null>(null);
  const draggableRef = useRef<Draggable[] | null>(null);

  const [pendingAction, setPendingAction] = useState<'APPROVE' | 'REJECT' | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [photoErrorId, setPhotoErrorId] = useState<string | null>(null);

  const currentCard = items[0] ?? null;
  const nextCard = items[1] ?? null;

  const resetCardPosition = useCallback((immediate = false) => {
    const card = cardRef.current;
    if (!card) return;
    const duration = immediate || prefersReducedMotion() ? 0 : 0.28;
    gsap.to(card, {
      x: 0,
      y: 0,
      rotation: 0,
      opacity: 1,
      duration,
      ease: 'power2.out',
    });
    if (approveBadgeRef.current) {
      gsap.to(approveBadgeRef.current, { opacity: 0, duration });
    }
    if (rejectBadgeRef.current) {
      gsap.to(rejectBadgeRef.current, { opacity: 0, duration });
    }
  }, []);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || !currentCard) return;

    const reduced = prefersReducedMotion();
    gsap.fromTo(
      card,
      { x: 0, y: reduced ? 0 : 12, rotation: 0, opacity: reduced ? 1 : 0.85 },
      {
        x: 0,
        y: 0,
        rotation: 0,
        opacity: 1,
        duration: reduced ? 0 : 0.24,
        ease: 'power2.out',
      },
    );
    if (approveBadgeRef.current) gsap.set(approveBadgeRef.current, { opacity: 0 });
    if (rejectBadgeRef.current) gsap.set(rejectBadgeRef.current, { opacity: 0 });

    if (draggableRef.current) {
      draggableRef.current.forEach((d) => d.kill());
    }

    draggableRef.current = Draggable.create(card, {
      type: 'x',
      dragResistance: 0.12,
      onDrag() {
        const x = this.x;
        if (!reduced) {
          gsap.set(card, { rotation: x * 0.04 });
        }
        const approveAlpha = Math.max(0, Math.min(1, x / SWIPE_THRESHOLD));
        const rejectAlpha = Math.max(0, Math.min(1, -x / SWIPE_THRESHOLD));
        if (approveBadgeRef.current) {
          gsap.set(approveBadgeRef.current, { opacity: approveAlpha });
        }
        if (rejectBadgeRef.current) {
          gsap.set(rejectBadgeRef.current, { opacity: rejectAlpha });
        }
      },
      onDragEnd() {
        const x = this.x;
        if (x >= SWIPE_THRESHOLD) {
          setPendingAction('APPROVE');
          return;
        }
        if (x <= -SWIPE_THRESHOLD) {
          setPendingAction('REJECT');
          return;
        }
        resetCardPosition(false);
      },
    });

    return () => {
      if (draggableRef.current) {
        draggableRef.current.forEach((d) => d.kill());
        draggableRef.current = null;
      }
    };
  }, [currentCard?.id, resetCardPosition]);

  useEffect(() => {
    if (draggableRef.current) {
      draggableRef.current.forEach((d) => {
        if (pendingAction || submitting) d.disable();
        else d.enable();
      });
    }
  }, [pendingAction, submitting]);

  async function commitDecision(
    direction: 'APPROVE' | 'REJECT',
    text?: string,
  ) {
    if (!currentCard || submitting) return;
    setSubmitting(true);
    try {
      if (direction === 'APPROVE') {
        await onApprove(currentCard.id, text);
      } else {
        await onReject(currentCard.id, text ?? '');
      }

      const card = cardRef.current;
      const reduced = prefersReducedMotion();
      if (card && !reduced) {
        await new Promise<void>((resolve) => {
          gsap.to(card, {
            x: direction === 'APPROVE' ? 420 : -420,
            opacity: 0,
            duration: 0.22,
            ease: 'power2.in',
            onComplete: resolve,
          });
        });
      }
      setPendingAction(null);
    } catch {
      // Smoothly restore card on API error (409 / network)
      setPendingAction(null);
      resetCardPosition(false);
    } finally {
      setSubmitting(false);
    }
  }

  function handleCancelDialog() {
    if (submitting) return;
    setPendingAction(null);
    resetCardPosition(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!currentCard || pendingAction || submitting) return;
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'a') {
      event.preventDefault();
      setPendingAction('APPROVE');
    } else if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'r') {
      event.preventDefault();
      setPendingAction('REJECT');
    }
  }

  if (!currentCard) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
          <Inbox className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-base font-semibold text-[#0F172A]">
          All Pending Requests Reviewed
        </h2>
        <p className="mt-1 max-w-sm text-sm text-[#64748B]">
          There are no remaining pending outpass applications for your branch.
        </p>
      </div>
    );
  }

  const showPhoto =
    Boolean(currentCard.snapshot_profile_photo_url) &&
    photoErrorId !== currentCard.id;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="HOD swipe review deck. Press Right Arrow or A to approve, Left Arrow or R to reject."
      className="mx-auto max-w-lg space-y-5 focus:outline-none"
    >
      <div className="flex items-center justify-between text-xs text-[#475569]">
        <span>
          <strong>{items.length}</strong> pending application
          {items.length === 1 ? '' : 's'} in queue
        </span>
        <span className="hidden sm:inline">
          Drag card or use buttons / Arrow keys
        </span>
      </div>

      {/* Card Stack Container */}
      <div className="relative select-none">
        {nextCard && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-2 bottom-0 -z-10 translate-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        )}

        <div
          ref={cardRef}
          className="relative cursor-grab overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm active:cursor-grabbing sm:p-6"
        >
          {/* Green APPROVE Drag Overlay */}
          <div
            ref={approveBadgeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-start justify-start bg-[#16A34A]/15 p-5 opacity-0"
          >
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#166534] bg-[#DCFCE7] px-3 py-1 text-sm font-bold text-[#166534]">
              <CheckCircle2 className="h-4 w-4" />
              APPROVE
            </span>
          </div>

          {/* Red REJECT Drag Overlay */}
          <div
            ref={rejectBadgeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-start justify-end bg-[#DC2626]/15 p-5 opacity-0"
          >
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#991B1B] bg-[#FEE2E2] px-3 py-1 text-sm font-bold text-[#991B1B]">
              <XCircle className="h-4 w-4" />
              REJECT
            </span>
          </div>

          {/* Snapshot Student Header */}
          <div className="flex items-start gap-4">
            {showPhoto && currentCard.snapshot_profile_photo_url ? (
              <img
                src={currentCard.snapshot_profile_photo_url}
                alt={currentCard.snapshot_student_name}
                onError={() => setPhotoErrorId(currentCard.id)}
                className="h-20 w-20 shrink-0 rounded-xl border border-[#E2E8F0] object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                <User className="h-8 w-8" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#0F2942]">
                  {currentCard.reference_number}
                </span>
                <StatusBadge status={currentCard.status} />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A]">
                {currentCard.snapshot_student_name}
              </h3>
              <p className="text-xs text-[#475569]">
                Father: {currentCard.snapshot_father_name}
              </p>
              <p className="text-xs text-[#475569]">
                {currentCard.branch.code} &bull;{' '}
                {currentCard.snapshot_academic_year}
                {currentCard.snapshot_roll_number
                  ? ` • Roll: ${currentCard.snapshot_roll_number}`
                  : ''}
              </p>
            </div>
          </div>

          {/* Outpass Request Details */}
          <dl className="mt-4 grid gap-3 border-t border-[#E2E8F0] pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#64748B]">Outpass Type</dt>
              <dd className="font-mono text-xs font-semibold text-[#1E3A8A]">
                {currentCard.outpass_type}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Destination</dt>
              <dd className="text-xs font-medium text-[#0F172A]">
                {currentCard.destination ?? 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Departure</dt>
              <dd className="font-mono text-xs text-[#0F172A]">
                {new Date(currentCard.departure_at).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Expected Return</dt>
              <dd className="font-mono text-xs text-[#0F172A]">
                {new Date(currentCard.expected_return_at).toLocaleString()}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#64748B]">Reason</dt>
              <dd className="mt-0.5 rounded-lg bg-[#F8FAFC] p-3 text-sm text-[#0F172A]">
                {currentCard.reason}
              </dd>
            </div>
          </dl>

          {currentCard.attachments.length > 0 && (
            <div className="mt-4 space-y-1.5 border-t border-[#E2E8F0] pt-3">
              <p className="text-xs font-semibold text-[#475569]">
                Attached Supporting Document(s)
              </p>
              {currentCard.attachments.map((att) => (
                <a
                  key={att.id}
                  href={
                    att.download_url ??
                    `/api/v1/hod/applications/${currentCard.id}/attachments/${att.id}`
                  }
                  onPointerDown={(e) => e.stopPropagation()}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#1E3A8A] hover:bg-[#EFF6FF]"
                >
                  <span className="truncate">{att.original_filename}</span>
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Accessible Action Buttons (Full Button Parity) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={() => setPendingAction('REJECT')}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
        >
          <XCircle className="h-4 w-4" aria-hidden="true" />
          Reject (Left)
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => setPendingAction('APPROVE')}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Approve (Right)
        </button>
      </div>

      <HodApproveConfirmDialog
        open={pendingAction === 'APPROVE'}
        studentName={currentCard.snapshot_student_name}
        referenceNumber={currentCard.reference_number}
        busy={submitting}
        onConfirm={(remarks) => void commitDecision('APPROVE', remarks)}
        onCancel={handleCancelDialog}
      />

      <HodRejectConfirmDialog
        open={pendingAction === 'REJECT'}
        studentName={currentCard.snapshot_student_name}
        referenceNumber={currentCard.reference_number}
        busy={submitting}
        onConfirm={(reason) => void commitDecision('REJECT', reason)}
        onCancel={handleCancelDialog}
      />
    </div>
  );
}
