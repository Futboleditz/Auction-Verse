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
    <div className="mb-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={handlePrevious}
        disabled={loading}
        className="inline-flex min-h-[40px] items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent)]/45 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RotateCcw className="h-4 w-4" />
        {loading ? 'Restoring...' : 'Previous'}
      </button>
      {message && <span className="text-xs text-[var(--text-secondary)]">{message}</span>}
    </div>
  );
};
