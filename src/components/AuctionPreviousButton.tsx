import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { League } from '../types';
import { supabase } from '../lib/supabase';

interface AuctionPreviousButtonProps {
  activeLeague: League | null;
  user: SupabaseUser | null;
}

export const AuctionPreviousButton: React.FC<AuctionPreviousButtonProps> = ({ activeLeague, user }) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [hostChecked, setHostChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const verifyHost = async () => {
      if (!activeLeague?.id || !user?.id) {
        if (!cancelled) {
          setIsHost(false);
          setHostChecked(true);
        }
        return;
      }

      const localCommissionerId =
        (activeLeague as any).commissionerId || (activeLeague as any).commissioner_id;

      if (localCommissionerId === user.id) {
        if (!cancelled) {
          setIsHost(true);
          setHostChecked(true);
        }
        return;
      }

      const { data, error } = await supabase
        .from('leagues')
        .select('commissioner_id')
        .eq('id', activeLeague.id)
        .single();

      if (!cancelled) {
        setIsHost(!error && data?.commissioner_id === user.id);
        setHostChecked(true);
      }
    };

    setHostChecked(false);
    verifyHost();

    return () => {
      cancelled = true;
    };
  }, [activeLeague, user?.id]);

  if (!activeLeague || !hostChecked || !isHost) return null;

  const handlePrevious = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.rpc('restore_previous_unsold_player', {
        p_league_id: activeLeague.id,
      });

      if (error) {
        setMessage(error.message);
      } else if (!data?.success) {
        setMessage(data?.error || 'No previous unsold player is available.');
      } else {
        setMessage('Previous unsold player restored.');
      }
    } catch (err: any) {
      setMessage(err?.message || 'Failed to restore previous unsold player.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex max-w-[calc(100vw-2.5rem)] flex-col items-end gap-2">
      {message && (
        <div className="max-w-sm border border-[var(--border-strong)] bg-[var(--primary-bg)] px-3 py-2 text-xs text-[var(--text-secondary)] shadow-xl">
          {message}
        </div>
      )}
      <button
        type="button"
        onClick={handlePrevious}
        disabled={loading}
        className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--accent)] bg-[var(--primary-bg)] px-5 py-2.5 text-xs font-bold text-[var(--text-primary)] shadow-2xl transition hover:bg-[var(--secondary-surface)] disabled:cursor-not-allowed disabled:opacity-50"
        aria-label="Restore previous unsold player"
      >
        <RotateCcw className="h-4 w-4" />
        {loading ? 'Restoring...' : 'Previous'}
      </button>
    </div>
  );
};
